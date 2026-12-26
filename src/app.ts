import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** `{port, token}` written by the app when agent control is enabled. */
export interface Handshake {
  port: number;
  token: string;
  version: number;
}

/**
 * Socket contract this shim speaks. The app writes its own revision into the
 * handshake; a mismatch is reported rather than tolerated, because a stale
 * `npx` cache talking a retired frame format fails in ways that look like the
 * app is broken.
 */
export const PROTOCOL_REVISION = 2;

export const HANDSHAKE_PATH = path.join(
  os.homedir(),
  "Library",
  "Application Support",
  "OwnClip",
  "automation.json",
);

export function readHandshake(): Handshake | null {
  try {
    const raw = fs.readFileSync(HANDSHAKE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<Handshake>;
    if (typeof parsed.port !== "number" || typeof parsed.token !== "string") return null;
    return { port: parsed.port, token: parsed.token, version: parsed.version ?? 0 };
  } catch {
    return null;
  }
}

/**
 * Where OwnClip.app lives.
 *
 * `/Applications` wins over `~/Applications` so a user who has both gets the
 * installed copy. `OWNCLIP_APP_PATH` overrides everything — that is the hook
 * for pointing at a development build, which lives in `~/Applications` and
 * would otherwise be shadowed by the release copy.
 */
export function resolveAppPath(): string | null {
  const override = process.env.OWNCLIP_APP_PATH;
  if (override) return fs.existsSync(override) ? override : null;

  const candidates = [
    "/Applications/OwnClip.app",
    path.join(os.homedir(), "Applications", "OwnClip.app"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

/**
 * Launch OwnClip without stealing focus.
 *
 * `-g` keeps the user in whatever they were doing — an agent reaching for a
 * tool should not yank the frontmost window away mid-sentence. `-j` keeps it
 * out of the way entirely when it wasn't already running.
 */
export function launchApp(appPath: string): void {
  const child = spawn("/usr/bin/open", ["-g", "-j", "-a", appPath], {
    stdio: "ignore",
    detached: true,
  });
  child.unref();
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));
