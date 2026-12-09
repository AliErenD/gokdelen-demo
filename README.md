# Gokdelen (demo)

Gokdelen is a local Windows web app for running and monitoring read-only Claude Code agents. It shows the work as a building: floors hold rooms, each room is linked to folders on disk, and each agent assigned to a room can read those folders and nothing else. The UI has a 3D office view, a 2D list view and a Control Center that shows every agent, queue and event on one screen as it happens.

Built with AI coding assistants. This public repository is a sanitized demo version with illustrative sample workspaces; personal folders and runtime data are excluded.

The interface text is in Turkish. The code comments and identifiers are mostly Turkish too. [docs/USER_GUIDE.md](docs/USER_GUIDE.md) maps the UI labels to English.

## What it is

- Node.js 24 and TypeScript. Node runs the `.ts` files directly (type stripping), so there is no build step and no transpiler.
- Zero npm runtime dependencies and zero dev dependencies. `package.json` has only scripts.
- No CDN and no network calls from the page. Three.js r170 and the 3D models are served from `varliklar/` on the same origin.
- Storage is `node:sqlite` (task history) plus JSON files (building layout, rules).
- Live updates use Server-Sent Events.
- Agents are Claude Code CLI subprocesses started with read-only tools. Each run gets a USD budget cap and a timeout.

It is a single-user tool. It is not meant to be exposed to a network.

## Screenshots

Taken on 9 December 2026 from this repository's code, "Yüksek" (high) quality, 1440x900, with a mock server and the demo agents. More in [docs/screenshots](docs/screenshots).

![Building by day](docs/screenshots/day-exterior.png)

| Sunset | Night |
|---|---|
| ![Sunset](docs/screenshots/sunset-exterior.png) | ![Night](docs/screenshots/night-exterior.png) |
| ![Room by day](docs/screenshots/day-interior.png) | ![2x2 camera wall](docs/screenshots/camera-wall.png) |

## Control Center

The "Kontrol Merkezi" (Control Center) window in the top bar is the monitoring and orchestration view:

| Part | What it shows or does | Data source |
|---|---|---|
| Counters | running tasks against the concurrency limit (for example `2/2`), queued tasks, today's task count, tokens, estimated cost, success rate | `GET /api/izleme` |
| Capacity bar | one slot per allowed concurrent task, filled while a task runs | `GET /api/izleme` |
| Active tasks | every running and queued task across all rooms, with a live elapsed timer and the file the agent is reading right now. "Aç" opens the result, "İptal" stops the task, and the next queued task starts on its own. | `/api/izleme` plus the SSE stream |
| Live event feed | queued, started, finished, failed, cancelled and tool-use events, newest first, merged with recent history from the database | SSE stream `/api/olaylar` |
| Agent table | per agent over the last 1000 tasks: total, active, done, failed, average run time of finished tasks, tokens, estimated cost | `GET /api/izleme` |
| Usage limit line | shown when Claude reports a usage limit: whether the queue is paused and until what time | `GET /api/izleme` plus the SSE `kota` event |
| "Seni bekleyen" (Waiting on you) | failed or interrupted tasks that have no later retry or continuation, at most 20. "Yeniden dene" (Retry) opens a new task with the same text, "Sürdür" (Resume) continues an interrupted one. | `GET /api/izleme`, `POST /api/gorevler/:id/yeniden` |
| "Ölçüler" (Metrics) | success rate without cancelled tasks, median (p50) and p95 run time (p95 hidden under 20 tasks), estimated USD per successful task, share of input tokens read from cache | `GET /api/izleme` |
| Silent agent label | a running task that has sent no tool call or text for 90 seconds gets a "no sound from the agent" line | SSE stream, in the browser |

The summary endpoint is read-only. It never starts a task or calls Claude. It leaves out the task prompt, the agent output and the working folder, and `tests/izleme.test.ts` checks that. The browser uses one SSE connection for the whole app, so opening the window adds one HTTP request per state change and no new connection.

## Architecture

```
browser (127.0.0.1 only)
  public/            vanilla JS UI, 2D views and 3D scene (Three.js)
      |  fetch + SSE, session key in X-Gokdelen-Anahtar header
      v
src/sunucu/          node:http server, routing, auth, CSP, path checks
src/bina/            building model (floors, rooms, folders), schema validation
src/gorevler/        task queue (max N concurrent), SQLite store, output files
src/claude/          locates claude.exe, builds the argument list, parses stream-json
src/calisanlar/      reads agent definition files (.md with frontmatter)
src/ogrenme/         per-agent rules learned from user corrections
src/toplanti/        review panel: 2-6 agents plus one summary
src/evren/           derived state: agent mood, seniority, daily log, calendar
src/izleme/          Control Center summary: counts, active tasks, agent stats, event history
      |
      v
claude.exe -p --agent <name> --tools Read,Glob,Grep ...   (one process per task, prompt on stdin)
```

Data lives in `%LOCALAPPDATA%\gokdelen` (or `GOKDELEN_EV`), outside the repo.

## Security and responsible AI controls

| Control | How it is done | Where to check |
|---|---|---|
| Loopback only | Server listens on `127.0.0.1`. A `Host` header check rejects DNS rebinding. | `src/sunucu/http.ts`, test "sunucu 127.0.0.1 dışındaki adreste dinlemez" |
| Session key | 256-bit key from `crypto.randomBytes(32)`, new on every start, compared with `timingSafeEqual`. Sent in a custom header, never in a cookie. | `src/sunucu/guvenlik.ts`, `tests/guvenlik.test.ts` |
| CSRF | State-changing requests need the key, an exact `Origin` match and `Content-Type: application/json`. | `tests/guvenlik.test.ts` |
| CSP and headers | `default-src 'self'; img-src 'self' data: blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`, plus `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`. No CORS headers are sent. | `src/sunucu/http.ts` |
| XSS | The UI never parses HTML strings. A static test fails if `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` appears in `public/`. Agent output is rendered with DOM nodes and `textContent`. | `tests/satir-siniri.test.ts`, `tests/sonuc-gorunum.test.ts` |
| Read-only agents | Every run passes `--tools Read,Glob,Grep`, `--allowedTools Read,Glob,Grep`, `--disallowedTools Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent,mcp__*`, `--strict-mcp-config`, `--permission-mode dontAsk` and `--max-turns 60`. The sample agents also declare only `Read, Glob, Grep`. If the CLI's `init` event lists any other tool, any MCP server, or a Claude Code version older than 2.1.339, the run is stopped. | `src/claude/argumanlar.ts`, `src/claude/calistir.ts`, `ajanlar/`, `tests/claude.test.ts` |
| Agent isolation | The agent process starts in an empty app folder (`ajan-calisma`), not in the room folder, and gets the room folders through `--add-dir`. So a room's `.claude/settings.json`, hooks, MCP config and `CLAUDE.md` are not loaded. Settings passed on the command line turn off all hooks and claude.ai connectors and block reads outside the working folders. The child process gets an allowlisted environment (system paths, user folders, proxy and CA settings, `CLAUDE_*` and `ANTHROPIC_*`), and the user's global `CLAUDE.md` and auto memory are switched off. Invisible Unicode characters are removed from agent output. | `src/claude/ajanOrtami.ts`, `src/claude/akis.ts`, `tests/claude.test.ts`, `tests/gorevler.test.ts` |
| Folder scope | Selected files must resolve (after following junctions) inside the room's folders. NTFS stream names (`a.txt:x`), device names (`CON`, `NUL`, `COM1`) and path parts ending in a dot or space are rejected. The folder list comes from the server-side room, never from the client. | `src/sunucu/yolKontrol.ts`, `tests/dosyalar.test.ts` |
| Input validation | Body limit 1 MB, length and type checks on every field, 400 on bad input. All SQL uses prepared statements. | `src/sunucu/dogrula.ts`, `src/gorevler/db.ts` |
| Spend limits | `--max-budget-usd` per task (default 1 USD), at most 2 tasks at once, 15 minute timeout, 60 turns. When Claude reports a usage limit, the task goes back to the queue and the queue pauses until the reset time (at most 3 times per task). Temporary network or server errors are retried twice, after 5 and 20 seconds. | `src/claude/argumanlar.ts`, Settings |
| Logging | The log holds event names, IDs, durations and token counts. It does not hold prompts, agent output or the session key. Tests check this. | `tests/gorevler.test.ts`, `tests/panel.test.ts` |
| Errors | One central handler returns a short message. Stack traces stay out of responses. | `src/sunucu/http.ts` |
| Self-audit | 27-item pre-production checklist with evidence per item. Two low items are still open. | [docs/SECURITY_CHECKLIST.md](docs/SECURITY_CHECKLIST.md) |

The audit is a self-audit by the author, not an external review.

## Quick start

Requirements: Windows 10 or 11, Node.js 24 or newer. Claude Code CLI only if you want real agent runs.

```powershell
git clone <this repo>
cd gokdelen-demo
npm run kontrol
```

### Tests

`npm run kontrol` runs `node --test "tests/**/*.test.ts"`. On the author's machine on 9 December 2026 it ran 227 tests, all passing, in about 9 seconds. Tests that start an agent use a mock CLI, `tests/yardimci/sahte-claude.mjs`, which prints fixed `stream-json` events, so the suite needs no Claude account and no internet access. Server tests point `GOKDELEN_EV` at a temporary folder (`tests/yardimci/gecici.ts`).

### Run the local demo

Use a throwaway data folder and agent folder so nothing in your profile changes:

```powershell
$env:GOKDELEN_EV = "$env:TEMP\gokdelen-demo-data"
$env:GOKDELEN_AJAN_KLASORU = "$env:TEMP\gokdelen-demo-agents"
npm run ajanlari-kur
npm run baslat
```

The browser opens `http://127.0.0.1:4630/` with a one-time key. The default building points at the sample folders in [demo-workspaces/](demo-workspaces/). Set `GOKDELEN_TARAYICI=0` to skip opening the browser.

For real agent runs the sample agents must be in `%USERPROFILE%\.claude\agents`, because that is where Claude Code reads them. Run `npm run ajanlari-kur` without `GOKDELEN_AJAN_KLASORU` to copy them there. The script never overwrites an existing file.

## Repository layout

```
src/               server (TypeScript)
public/            browser UI (plain JavaScript modules, CSS)
public/ucboyut/    3D scene
tests/             node:test suites and the mock Claude CLI
scripts/           agent and department installers
ajanlar/           4 sample read-only agents
demo-workspaces/   invented sample files the demo building points at
varliklar/         vendored Three.js and its post-processing modules, CC0 3D models and textures
docs/              user guide, security checklist and screenshots
Gokdelen.cmd       double-click launcher
```

## Limits

- Windows only. Paths, the launcher and the terminal integration assume Windows.
- Single user, single machine. There are no accounts.
- Cost figures are the estimates Claude Code reports. For continued conversations the shown cost includes earlier turns.
- No automatic backup of the data folder.
- The 3D view needs WebGL.

## Third-party licenses

- Three.js r170 with its post-processing and Sky modules (from the three@0.170.0 examples), MIT License. Full text in `varliklar/kutuphane/LICENSE-THREE.txt`.
- Furniture models and photo textures from Poly Haven, CC0 1.0.
- `RobotExpressive.glb` by Tomás Laulhé (Three.js example asset), CC0 1.0.

Details in [varliklar/LISANSLAR.md](varliklar/LISANSLAR.md).

## License

MIT. See [LICENSE](LICENSE).
