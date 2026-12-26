#!/usr/bin/env node
//
// ownclip-mcp — a pipe.
//
// OwnClip implements MCP itself, over a token-authenticated loopback socket.
// This process moves bytes between the client's stdio and that socket and does
// nothing else: it declares no tools, validates no schemas, and knows nothing
// about what OwnClip can do. That is deliberate. Every tool definition lives in
// Swift beside the code that serves it, so the advertised contract and the real
// one cannot drift apart, and a client always sees exactly what the installed
// build can actually do.
//
// It has no runtime dependencies, which keeps `npx ownclip-mcp` fast to start
// and its supply chain empty.

import crypto from "node:crypto";
import net from "node:net";
import {
  HANDSHAKE_PATH,
  PROTOCOL_REVISION,
  launchApp,
  readHandshake,
  resolveAppPath,
  sleep,
  type Handshake,
} from "./app.js";

const CLIENT_NAME = process.env.OWNCLIP_MCP_CLIENT ?? "mcp";
/** Cold launch on a slow disk, plus first-run permission prompts. */
const LAUNCH_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 300;

// ─── State ───────────────────────────────────────────────────────────────────
//
// stdin is buffered from the first tick. Clients send their first request
// (`initialize`, or `server/discover` on MCP 2026-07-28) immediately, long before
// a cold app launch finishes, and dropping it would leave the session hung with
// no error to show.

let socket: net.Socket | null = null;
let authenticated = false;
const pendingStdin: Buffer[] = [];

process.stdin.on("data", (chunk: Buffer) => {
  if (authenticated && socket) socket.write(chunk);
  else pendingStdin.push(chunk);
});
process.stdin.on("end", () => {
  socket?.end();
});

// ─── Connect ─────────────────────────────────────────────────────────────────

function connect(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const candidate = net.createConnection({ host: "127.0.0.1", port });
    const onError = (error: Error) => {
      candidate.destroy();
      reject(error);
    };
    candidate.once("error", onError);
    candidate.once("connect", () => {
      candidate.off("error", onError);
      resolve(candidate);
    });
  });
}

/**
 * Checks the peer is OwnClip, then presents the pairing token.
 *
 * Two lines before any MCP traffic: `ownclip/hello` sends a random nonce and
 * OwnClip answers with HMAC-SHA256(token, nonce), which only the app that
 * wrote the handshake can compute. Only then is the token sent. Whatever else
 * listens on a port OwnClip let go (another macOS user after a crash) gets a
 * nonce and nothing more.
 *
 * A single `data` listener owns the socket for its whole lifetime — swapping
 * listeners between the auth phase and the pipe phase risks dropping whatever
 * arrives in the gap, and here that gap would swallow a tool result.
 */
function authenticate(candidate: net.Socket, token: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const nonce = crypto.randomBytes(32).toString("base64");
    const expected = crypto.createHmac("sha256", Buffer.from(token, "utf8")).update(nonce, "utf8").digest();
    let phase: "hello" | "auth" = "hello";
    let buffer = "";
    let settled = false;
    const notOwnClip = "The program on OwnClip's port is not OwnClip. Quit and reopen OwnClip, then start a new session.";
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      candidate.destroy();
      reject(new Error(message));
    };
    // Something that accepts and never answers must not hold the session:
    // give up, so establish() relaunches OwnClip and waits for a fresh handshake.
    const timer = setTimeout(() => fail("OwnClip didn't answer the pairing in time."), AUTH_TIMEOUT_MS);

    candidate.on("data", (chunk: Buffer) => {
      if (authenticated) {
        process.stdout.write(chunk);
        return;
      }
      buffer += chunk.toString("utf8");
      // A peer that hasn't proven itself gets a few KB, not our memory.
      if (buffer.length > MAX_HANDSHAKE_BYTES) return fail(notOwnClip);
      for (;;) {
        const newline = buffer.indexOf("\n");
        if (newline < 0 || settled) return;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);

        let reply: { id?: unknown; error?: { message?: string }; result?: { proof?: unknown; ok?: unknown } };
        try {
          reply = JSON.parse(line);
        } catch {
          return fail("OwnClip sent a malformed handshake reply.");
        }
        // `null`, a number or an array parses fine but isn't a reply.
        if (typeof reply !== "object" || reply === null || Array.isArray(reply)) {
          return fail(phase === "hello" ? notOwnClip : "OwnClip sent a malformed handshake reply.");
        }
        // Before the proof, nothing the peer says is OwnClip's: its error text
        // is never shown to the assistant and never decides what we do next.
        if (phase === "hello" && reply.error) return fail(notOwnClip);
        if (reply.error) return fail(reply.error.message ?? "pairing rejected");

        if (phase === "hello") {
          const proof = typeof reply.result?.proof === "string" ? Buffer.from(reply.result.proof, "base64") : Buffer.alloc(0);
          if (reply.id !== "ownclip-hello" || proof.length !== expected.length || !crypto.timingSafeEqual(proof, expected)) {
            return fail(notOwnClip);
          }
          phase = "auth";
          candidate.write(
            JSON.stringify({
              jsonrpc: "2.0",
              id: "ownclip-auth",
              method: "ownclip/auth",
              params: { token, client: CLIENT_NAME },
            }) + "\n",
          );
          continue;
        }

        if (reply.id !== "ownclip-auth" || reply.result?.ok !== true) return fail("OwnClip did not accept the pairing.");
        authenticated = true;
        settled = true;
        clearTimeout(timer);
        // Anything already in the same TCP segment as the ack is real MCP traffic.
        if (buffer) process.stdout.write(buffer);
        buffer = "";
        resolve();
        return;
      }
    });

    candidate.once("error", (error) => {
      if (!settled) { settled = true; clearTimeout(timer); reject(error); }
    });

    candidate.write(
      JSON.stringify({ jsonrpc: "2.0", id: "ownclip-hello", method: "ownclip/hello", params: { nonce } }) + "\n",
    );
  });
}

/** Thrown only by checkRevision, from the user's own handshake file, never from a peer's text. */
class VersionMismatchError extends Error {}

const AUTH_TIMEOUT_MS = 5_000;
const MAX_HANDSHAKE_BYTES = 16 * 1024;

function checkRevision(handshake: Handshake): void {
  if (handshake.version === PROTOCOL_REVISION) return;
  const stale = handshake.version < PROTOCOL_REVISION ? "OwnClip" : "ownclip-mcp";
  throw new VersionMismatchError(
    `Version mismatch: OwnClip speaks revision ${handshake.version}, this server speaks ` +
      `${PROTOCOL_REVISION}. Update ${stale}.`,
  );
}

async function tryPair(handshake: Handshake): Promise<net.Socket> {
  checkRevision(handshake);
  const candidate = await connect(handshake.port);
  await authenticate(candidate, handshake.token);
  return candidate;
}

async function establish(): Promise<net.Socket> {
  // The app is usually already running with agent control on. Take the fast
  // path before considering a launch.
  const existing = readHandshake();
  if (existing) {
    try {
      return await tryPair(existing);
    } catch (error) {
      // A handshake that fails a revision check is a real problem, not a stale
      // port — relaunching will not fix it.
      if (error instanceof VersionMismatchError) throw error;
    }
  }

  const appPath = resolveAppPath();
  if (!appPath) {
    throw new Error(
      "OwnClip is not installed. Download it from https://ownclip.io, or set OWNCLIP_APP_PATH " +
        "if it lives somewhere unusual.",
    );
  }
  launchApp(appPath);

  const deadline = Date.now() + LAUNCH_TIMEOUT_MS;
  let lastError = "";
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    // Re-read every pass: the token rotates whenever the user re-enables agent
    // control, so a cached one goes stale mid-wait.
    const handshake = readHandshake();
    if (!handshake) continue;
    try {
      return await tryPair(handshake);
    } catch (error) {
      if (error instanceof VersionMismatchError) throw error;
      lastError = error instanceof Error ? error.message : String(error);
    }
  }

  throw new Error(
    `Could not reach OwnClip at ${appPath}.\n` +
      "Agent control is off by default and needs you to be signed in to OwnClip. Turn it on in " +
      "OwnClip → Settings → General → Agent control, then start a new session.\n" +
      `(No usable ${HANDSHAKE_PATH}${lastError ? `; last error: ${lastError}` : ""})`,
  );
}

// ─── Failure reporting ───────────────────────────────────────────────────────

/**
 * Answer whatever the client already asked so the failure surfaces in the
 * session rather than as a silent dead server. The first request (`initialize`,
 * or the `server/discover` probe of a 2026-07-28 client) is almost always the
 * only frame waiting, and erroring it is what makes the client show the reason.
 */
function reportStartupFailure(message: string): void {
  process.stderr.write(`ownclip-mcp: ${message}\n`);
  const text = Buffer.concat(pendingStdin).toString("utf8");
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const request = JSON.parse(line) as { id?: unknown };
      if (request.id === undefined || request.id === null) continue;
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: request.id,
          error: { code: -32001, message },
        }) + "\n",
      );
    } catch {
      // Unparseable input during startup is not worth a second error.
    }
  }
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  try {
    socket = await establish();
  } catch (error) {
    reportStartupFailure(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  socket.on("error", (error) => {
    process.stderr.write(`ownclip-mcp: connection lost: ${error.message}\n`);
    process.exit(1);
  });
  socket.on("close", () => {
    // The app quit or the user revoked agent control. Exiting tells the client
    // the server is gone instead of leaving it waiting on a dead pipe.
    process.exit(0);
  });

  for (const chunk of pendingStdin) socket.write(chunk);
  pendingStdin.length = 0;
}

void main();
