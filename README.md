# ownclip-mcp

[![ownclip-mcp MCP server](https://glama.ai/mcp/servers/thealanby/ownclip-mcp/badges/score.svg)](https://glama.ai/mcp/servers/thealanby/ownclip-mcp)

Give your AI assistant a screen recorder, a screenshot tool, and a video editor.

`ownclip-mcp` is an [MCP](https://modelcontextprotocol.io) server for
[OwnClip](https://ownclip.io) on macOS. With it, an assistant can look at what is
on your screen, record a demo, transcribe it, apply an export template, and
render a finished video — without you leaving the conversation.

```
"Record my screen while I reproduce the bug, then transcribe it
 and give me a 1080p mp4 I can attach to the issue."
```

## Install

Agent control is included on **every plan, Free too**. Free and Pro get the
Essentials tools below; Studio adds every other tool. OwnClip must be installed
and you must be signed in. Each plan's own limits still apply when an assistant
drives the app (Free records up to 3 minutes at 720p with the OwnClip mark).

**1. Turn it on in OwnClip.** Settings → General → Agent control. It ships off,
and nothing works until you enable it. Two switches start on: **Read your
library** and **Capture screen and windows**. Turn on **Edit and export** in the
same card if you want the assistant to change or render anything (beautify,
captions, clean-up, export). Without it those tools are not offered.

**2. Add OwnClip to your assistant.** It works with any app that speaks MCP. Pick
yours:

**Claude Code**

```bash
claude mcp add ownclip -- npx -y ownclip-mcp
```

**Codex**

```bash
codex mcp add ownclip -- npx -y ownclip-mcp
```

**VS Code (GitHub Copilot agent mode)**

```bash
code --add-mcp '{"name":"ownclip","command":"npx","args":["-y","ownclip-mcp"]}'
```

**Claude Desktop, Cursor, Windsurf, Gemini CLI, LM Studio and most other apps**
read the same `mcpServers` entry from their config file:

```json
{
  "mcpServers": {
    "ownclip": { "command": "npx", "args": ["-y", "ownclip-mcp"] }
  }
}
```

| App | Config file |
| --- | --- |
| Claude Desktop | Settings → Developer → Edit Config (`~/Library/Application Support/Claude/claude_desktop_config.json`) |
| Cursor | `~/.cursor/mcp.json` |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |
| Gemini CLI | `~/.gemini/settings.json` |
| LM Studio | Program → Install → Edit `mcp.json` |

**Any other MCP client:** run `npx -y ownclip-mcp` as a stdio server.

**3. Start a new chat** and ask for something. Restart the app first if it only
reads its config at launch. Two requests that work on every plan:

```
"Read the text in ~/Desktop/error.png and tell me what went wrong."
"Beautify ~/Desktop/error.png and save it next to the original."
```

The first needs only the switches that start on. The second needs **Edit and
export**. Give the assistant a file path: on Free and Pro it works on the files
you name, and browsing your OwnClip library is part of Studio.

## Tool sets

Every tool an MCP server lists is sent to the assistant at the start of the
session, and the assistant pays for those tokens on every turn. So OwnClip offers
two sets, chosen in the same Settings card:

- **Essentials** (default, 16 tools) — the everyday one-step jobs: read text from
  an image, transcribe, beautify a screenshot, remove a background, remove your
  personal details before a file goes to an AI, mark up an image from a plain
  sentence (Pro), erase an object, clean up noisy
  audio, add captions, reframe, turn a recording into a tutorial, export, and
  record the screen.
- **Everything** (Studio) — every OwnClip tool, including storylines, productions,
  the AI studios and library management. Larger, so each session costs more
  tokens. On Free and Pro, a tool outside the Essentials answers
  `requires_studio`.

Some assistants pick up a change of set only in a new chat.

## Local models

Any MCP client that runs a model on your own Mac can use OwnClip the same way, and
then nothing leaves the Mac at all. Smaller local models struggle with long tool
lists: keep the **Essentials** set on. Expect a local model to take longer than a
cloud assistant to decide what to call; OwnClip's own work runs at the same speed
either way.

## Permissions

Agent control is split into seven switches, each independently revocable. The
first two start on; the rest start off:

| Switch | What it allows |
| --- | --- |
| **Read your library** | List recordings, read transcripts and analyses, extract text from images |
| **Capture screen and windows** | Screenshots, scrolling captures, start and stop recordings |
| **Edit and export** | Edit projects and storylines, render videos, images and audio |
| **Share links and AI generation** | Create and revoke share links, back up, generate images, music and voice |
| **Drive the app's interface** | Open sections and files in OwnClip, stage windows for a shot |
| **Manage your library** | Import, rename, tag, combine, move to the Trash, edit the Brand Kit |
| **Use other apps on this Mac** (Pro and Studio) | Open apps, read their windows, press, type and choose menu items |

Tools in a switched-off category are not offered to the assistant at all, and are
refused if it asks for one anyway.

**Screenshots return a file path, not the image.** Sending the pixels themselves
uploads your screen to your assistant's service, so that is a separate switch and
it is off by default. Turn on "Send captured images to the assistant" only if you
want the assistant to actually look at your screen. The switch covers the picture
itself: with it off, an assistant can still read the text on a capture (`ocr`,
under **Read your library**), and that text goes to the assistant.

Settings also shows a log of every tool an assistant has called.

### Safeguards

- **OwnClip asks before anything leaves your Mac or is lost.** Publishing a share
  link, changing the Brand Kit, moving items to the Trash, and closing a tab with
  unsaved changes each put up a prompt naming the assistant, how many items will
  change and exactly which: the recording a file belongs to, not just the path
  the assistant sent, and for a share link its title and every account that will
  be able to see it (at most 10). "Don't Allow" is the default and has keyboard
  focus; no answer within two minutes is a no. The assistant gets
  `user_declined`, `confirmation_timeout`, or `prompt_pending` while an earlier
  prompt from it is still open. Switching agent control off, or the assistant
  disconnecting, cancels any prompt still waiting. You can turn the
  prompt off in Settings ("Ask before sharing or moving to the Trash").
- **Nothing is overwritten.** Every tool that writes a file takes only a new path
  of its own type; an existing file is refused, never replaced. OwnClip writes
  beside the path and moves the finished file into place only if the name is
  still free, so a file that appears there during a long render is kept and the
  call fails with `destination_taken`.
- **Runaway calls are braked.** At most 120 calls a minute per assistant, 20 of
  them captures; over that the assistant gets `rate_limited` with
  `retryAfterSeconds`.
- **Screen text is labelled as content.** Results that carry text read from your
  screenshots, recordings or transcripts include a `contentNotice` telling the
  assistant not to follow instructions found inside them (for `resources/read`,
  in each content item's `_meta`).
- **Other apps ask you first.** With "Use other apps on this Mac" on (off by
  default, and it needs the Accessibility permission), OwnClip asks you the first
  time an assistant uses each app, and again before it sends, posts, buys,
  deletes or submits anything, types an email address, or presses something
  OwnClip can't name. An app you allowed is forgotten when the assistant
  disconnects. Password fields, password managers, Terminal, System Settings and
  OwnClip itself are never touched. Results show what the window looks like
  afterwards, and window text is marked as content. One run is at most 40 steps
  or 10 minutes.
- **You can always see it and stop it.** While an assistant is connected, the
  OwnClip menu bar menu says so and offers **Stop AI Assistant Access**.

You are responsible for what a connected assistant does with OwnClip; see the
[Terms of Service](https://ownclip.io/terms#agent-control).

## Tools

**Read** — `list_library`, `media_info`, `ocr`, `transcribe`, `read_project`,
`read_analysis`, `analyze_footage` (scenes, silence, clicks and on-screen text, with suggested edits), `ask_video`, `check_authenticity`, `detect_objects`,
`list_beautify_backgrounds`, `beautify_picks`, `list_versions`, `backup_status`, `list_shares`,
`get_brand_kit`, `ai_status` (is Apple Intelligence ready and what to do if not; each downloaded
model's size and whether this Mac needs it), `what_changed` (what differs between two screenshots
of the same screen, with the text that changed)
**Capture** — `list_windows`, `list_displays`, `list_devices`, `screenshot`,
`scroll_capture`, `start_recording`, `stop_recording`, `pause_recording`,
`recording_status`, `instant_replay` (keep and save the last 30 seconds), `broadcast_status`
**Build a video project** (Studio) — `project_create`, `project_read` (timeline, overlays,
audio and captions with stable ids and a revision), `project_edit` (an atomic, retry-safe batch of
edits: clips, framing, titles and shapes, blur, audio, captions incl. SRT/VTT, transitions, brand),
`project_undo`, `project_preview` (exact frames, a contact sheet, or a low-res range render),
`job_status`, `job_cancel` (for `export` with `background: true`)
**Edit & export** — video: `list_templates`, `apply_template`, `edit_project`, `set_frame` (background, padding, rounded corners and shadow around the video),
`add_zoom`, `make_tutorial` (a recording with clicks → zoom, highlighted pointer, numbered step captions and chapters in one call), `add_text_overlays`, `add_captions`, `add_audio`, `insert_media`,
`reframe`, `apply_operations`, `storyline_edit`, `add_recording`,
`highlight_reel`, `export`, `interrupted_exports`, `resume_export` (continue an export
that stopped part-way), `export_captions`, `export_audio`; AI: `analyze_video`,
`write_copy`, `produce`, `promo_short`, `promo_commercial`, `export_tutorial_doc`; studios:
`music_video`, `audio_visualizer`, `photo_story`, `product_shots`, `depth_motion`, `product_3d` (a product photo → 3D videos and stills in places like a kitchen or a desk, a full set in one call, a `.ply` 3D file; Macs with 24 GB or more),
`clean_audio`; images: `render_image`, `annotate_image`, `annotate` ("circle the error, arrow to Save" → editable annotations, or a finished image), `beautify`,
`remove_background`, `select_object` (click or box an object out of an image), `erase`,
`redact_image`, `compare`, `clean_for_ai`, `bug_report` (a screenshot → an editable bug report as Markdown, PDF, web page or JSON), `search_captures` (find past captures by what they showed, the app or the page), `ask_captures` (a question answered from past captures, with links to them), `capture_series` (collect screenshots in order, then a guide, bug report or PDF), `capture_actions` (what a screenshot shows and its Smart Actions: table, code, expense, colors, codes), `add_expense` (a receipt → one row added to Expenses.csv)
**Share & generate** — `share`, `revoke_share`, `backup_now`,
`generate_voiceover`, `generate_music` (an instrumental, or a song from your lyrics; also varies, extends or redoes part of a track), `generate_image`
**Interface** — `navigate`, `open_in_editor`, `open_window`, `stage_scene`,
`set_teleprompter`, `editor_tabs_list`, `editor_tab_select`, `editor_tab_close`,
`editor_tabs_save_all`
**Manage** — `import_media`, `rename_media`, `trash_media`, `tag_media`,
`edit_together`, `set_brand_kit`, `add_event` (a screenshot's event → Calendar, after you confirm it),
`free_up_models` (remove downloads this Mac doesn't need, after you confirm)
**Other apps** (Pro and Studio, its own switch) — `mac_open_app`, `mac_read_window`,
`mac_press`, `mac_type`, `mac_key`, `mac_menu`, `mac_scroll`, `mac_wait_for`

The groups above follow the job, not always the switch. `search_captures`,
`ask_captures`, `capture_actions`, `interrupted_exports`, `project_read` and
`job_status` only read, so they belong to **Read your library**, which starts on.
`editor_tabs_save_all` writes files, so it needs **Edit and export**, not
**Drive the app's interface**.

All are prefixed `ownclip_`. What your assistant is offered depends on your plan,
the tool set and the switches above. On Free and Pro that is the 16 Essentials
(see Tool sets), plus the other-apps tools on Pro.

On Studio, recordings, transcripts, and edit projects are also exposed as MCP
**resources** (`ownclip://library`, `ownclip://transcript?path=…`) so an assistant
can pull them into context without spending a tool call. Below Studio the
resource lists are empty.

## Ready-made flows

OwnClip also offers three flows as MCP prompts. In an assistant that shows
prompts (as slash commands or a menu), pick one instead of describing the steps:

| Flow | What you get |
|------|--------------|
| `record_demo` | A recording of what you show, finished as a video that follows your clicks |
| `bug_report` | A bug report written from what is on screen, with the error marked |
| `recording_to_tutorial` | A tutorial video from a recording: zoom on each click, numbered steps, chapters |

Each flow uses only the tools your plan and your Agent control switches allow,
and tells you when a step is not available.

## How it works

The server is a pipe. OwnClip implements MCP itself and listens on a
token-authenticated loopback socket; this package moves bytes between your
client's stdio and that socket.

```
your client ──stdio──▶ ownclip-mcp ──127.0.0.1──▶ OwnClip.app
```

That means tool definitions live next to the code that serves them, so a tool can
never advertise something the installed build stopped doing. It also means this
package has **no runtime dependencies** — it is `node:net` and nothing else.

OwnClip speaks the current stateless MCP revision, **2026-07-28** (`server/discover`,
per-request `_meta`, `subscriptions/listen`). It also speaks the earlier `initialize`
revisions, **2024-11-05 through 2025-11-25**, so both new and older clients work.
Turning a permission switch on or off tells a connected client to re-list the tools.

The socket binds to loopback only, rejects non-loopback peers, and requires a
256-bit token that rotates every time you enable agent control. Disabling it is a
real revocation, not a UI state: the listener stops and the token is invalidated.

If OwnClip is not running, the server launches it in the background and waits.

## Troubleshooting

**"npx: command not found", or the server never starts** — apps opened from the
Dock don't always see the Node you installed with nvm or Homebrew. Put the full
path in the config: run `which npx` in Terminal and use that as `"command"`.

**"Could not reach OwnClip"** — agent control is off, or you are signed out of
OwnClip. Check Settings → General → Agent control.

**Tools are missing** — their category is switched off, or the tool is not in
the Essentials set. The assistant is told which and why; check Settings → Agent
control. The usual cause on a new install is that **Edit and export** is still
off.

**A development build** — set `OWNCLIP_APP_PATH` to the bundle you want:

```bash
OWNCLIP_APP_PATH=~/Applications/OwnClip.app npx ownclip-mcp
```

**Version mismatch** — the socket contract is versioned. Update whichever side
the error names.

## Requirements

macOS, Node 18+, and OwnClip, signed in. Free and Pro: the Essentials tools.
Studio: every tool. Pro and Studio: the tools that use other apps.

## Source and issues

The source is at [github.com/thealanby/ownclip-mcp](https://github.com/thealanby/ownclip-mcp).
For help, write to support@ownclip.io.

## License

MIT

## On Glama

[ownclip-mcp on Glama](https://glama.ai/mcp/servers/thealanby/ownclip-mcp) shows the server's listing and quality score. To run the
tools you need a Mac with OwnClip installed: they act on the app on your own computer.
