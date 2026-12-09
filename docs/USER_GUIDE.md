# User guide

Gokdelen ("skyscraper" in Turkish) is a local web page for giving read-only tasks to Claude Code agents. The building has floors, each floor has rooms, and each room is linked to one or more folders on disk. The agents assigned to a room can read the files in those folders and nothing else.

The interface is in Turkish. Turkish labels are shown in quotes below, with the English meaning next to them.

## Requirements

- Windows 10 or 11.
- Node.js 24 or newer (the server is TypeScript run directly by Node, with no build step).
- For real agent runs: the Claude Code CLI (`claude.exe`) and a signed-in Claude account. Gokdelen looks for `claude.exe` inside the VS Code Claude Code extension folder. If it is somewhere else, set the full path under "Ayarlar" (Settings), field "Claude yolu".

Without `claude.exe` you can still open the building, browse rooms, pick files and run the test suite. Tasks will fail with a "Claude Code not found" message.

## Start and stop

Recommended for a first look, with an isolated data folder (PowerShell):

```powershell
$env:GOKDELEN_EV = "$env:TEMP\gokdelen-demo-data"
$env:GOKDELEN_AJAN_KLASORU = "$env:TEMP\gokdelen-demo-agents"
npm run ajanlari-kur
npm run baslat
```

`npm run ajanlari-kur` copies the four sample agents from `ajanlar/` into the agent folder. It never overwrites an existing file. Without `GOKDELEN_AJAN_KLASORU` the target is `%USERPROFILE%\.claude\agents`, which is where Claude Code itself looks for agents, so real runs need them there.

`npm run baslat` starts the server on `http://127.0.0.1:4630` (or the next free port) and opens the browser with a one-time session key in the URL fragment. Opening the address by hand in a new tab shows "Gökdelen'i masaüstündeki Gokdelen kısayoluyla aç." ("open Gokdelen with the desktop shortcut"), because that tab has no key.

`Gokdelen.cmd` does the same with a double click. If the server is already running it only opens the browser.

To stop, close the minimized "Gokdelen" console window, or press Ctrl+C in the terminal. A task that was running is marked as interrupted and can be resumed later with "Kaldığı yerden sürdür" (Resume).

## Demo building

The default building points at `demo-workspaces/` inside this repo:

| Floor | Room | Folders | Agents |
|---|---|---|---|
| Dokümanlar (Documents) | Doküman özeti | `docs` | demo-doc-summarizer |
| Operasyon (Operations) | SOP ve olaylar | `operations/sop`, `incidents`, `checklists`, `reports`, `vendors` | demo-sop-reviewer, demo-risk-checker |
| Mühendislik (Engineering) | Firmware | `engineering/firmware` | demo-code-reviewer, demo-risk-checker |
| Mühendislik | Test laboratuvarı | `engineering/test-reports`, `engineering/test-data` | demo-risk-checker |
| Mühendislik | Ekip projesi | `engineering/team-project` | agents found in that folder's `.claude/agents` (demo-team-planner) |

All sample content is invented. `engineering/firmware/cell_frame.c` has two deliberate bugs for the code reviewer to find.

## Views

- "3D Ofis": the building as a 3D scene (Three.js). Click a floor label to fly the camera in, click a robot to give that agent a task.
- "2D Liste": the same data as plain lists. Left: floors. Middle: rooms, agent cards and recent tasks of the room. Right: the selected task's result.
- "Kontrol Merkezi" (Control Center): all rooms on one screen while it happens. Counters at the top ("çalışıyor" running against the limit, "sırada" queued, today's tasks, tokens, cost, "başarı oranı" success rate). "Aktif görevler" lists running and queued tasks with a live timer; "Aç" opens one, "İptal" stops it and the next queued task starts. "Canlı olay akışı" is the live event feed. "Ajanlar" is a per-agent table over the last 1000 tasks. The window does not call Claude and does not show task text or results, only task titles.
  - "Seni bekleyen" (Waiting on you): failed or interrupted tasks. "Yeniden dene" (Retry) opens a new task with the same text; "Sürdür" (Resume) continues an interrupted one. A task drops off the list once it has a retry or continuation.
  - Silent agent: if a running task sends no tool call or text for 90 seconds, a line under it says how long the agent has been silent. Use "İptal" if it is stuck.
  - "Ölçüler" (Metrics): over the last 1000 tasks, success rate (cancelled tasks not counted), median (p50) run time, p95 run time (hidden under 20 tasks), estimated USD per successful task and the share of input tokens read from cache.
- "Evren" (Universe): agent mood and seniority computed from finished tasks, a daily log, a calendar, notes that agents suggest, and a small city of linked project folders. Notes become tasks only after you approve them.

### 3D view details

- While a task runs, the robot's name tag gets a green border and says what it is doing, for example "demo-code-reviewer · Okuyor cell_frame.c" ("Okuyor" = reading). It shows the file name only, never the full path.
- When a task ends, a balloon shows above the robot for 6 seconds: green "Bitti" (done) or red "Hata verdi" (failed).
- "Fotoğraf" (Photo) downloads the current 3D frame as a PNG. Name tags and balloons are not in the image.
- "Günün saati" (time of day): "Otomatik" (follows the clock), "Gündüz" (day), "Gün batımı" (sunset), "Gece" (night). It moves the sun and changes the sky. At night city windows and street lamps light up.
- "Grafik kalitesi" (graphics quality): "Yüksek" (high) turns on ambient occlusion at full samples, bloom and SMAA anti-aliasing, with no frame cap. "Dengeli" (balanced) uses fewer occlusion samples and caps at 45 frames per second. "Pil" (battery) turns these effects and shadows off and caps at 25 frames per second. On 9 December 2026, on an AMD Radeon integrated GPU at 1000x650, "Yüksek" drew 95 frames per second.
- Floor, parquet, marble, concrete, carpet, grass and asphalt use CC0 photo textures from Poly Haven, loaded from `varliklar/dokular/` with no network access.

## Give a task

1. Pick a floor and a room.
2. Pick an agent ("Çalışan").
3. Optional: "+ seç" (pick) opens the room's folders. Click files to select them, up to 20. Files outside the room cannot be selected.
4. Type the task in the text box and press "Gönder" (Send) or Ctrl+Enter.

A task first shows "Sırada" (queued), then "çalışıyor" (running). At most 2 tasks run at once. When it ends, the result appears with token count and an estimated cost. The result is also written as a Markdown file under the data folder.

Result buttons:

- "Devam et" (Continue): ask a follow-up in the same conversation.
- "Düzelt" (Correct): tell the agent what was wrong. The note also goes through a small Haiku call that decides whether it is a permanent rule for this agent or a one-off.
- "Çıktı dosyasını göster": open the output file in Explorer.
- "Terminalde aç": open a new Claude Code session in Windows Terminal, in the task's folder. The agent's conversation is not carried over. Claude asks before every action there (permission mode `manual`) and cannot use the internet (WebFetch and WebSearch are off). Gokdelen does not watch that window.

"İnceleme paneli" (Review panel) sends the same question to 2 to 6 agents, then one agent writes a combined summary with three headings: "Uyuşulan noktalar" (agreement, with how many members agreed), "Ayrılıklar" (disagreement, with who said what) and "Öncelikli eylemler" (priority actions). The member picker shows how many Claude calls the panel will make. Two or three members are enough for most work; above three, Gokdelen asks for confirmation before sending.

## Rules and settings

"Kurallar" (Rules) next to each agent lists permanent and one-off rules. The newest 15 permanent rules are added to every task of that agent.

"Ayarlar" (Settings):

- concurrent tasks: 1 to 6, default 2,
- budget per task in USD: default 1, passed to Claude Code as `--max-budget-usd`,
- timeout in minutes: default 15,
- default model: Sonnet,
- sounds: which events play a sound ("Görev başladı" task started, "Görev bitti" task done, "Görev hata verdi" task failed). Done and failed are on by default. This choice is stored in the browser. The "Ses" button in the top bar mutes all of them.
- path to `claude.exe`: leave empty to auto-detect.

## Where data lives

Everything is under `%LOCALAPPDATA%\gokdelen`, or under `GOKDELEN_EV` if set:

- `bina\bina.json`: floors, rooms, folders, agents, settings,
- `bina\kurallar\<agent>.md`: rules,
- `veri\gokdelen.db`: task history (SQLite),
- `veri\oturum.json`: port and session key of the running server, deleted on shutdown,
- `ciktilar\`: task results as Markdown,
- `ajan-calisma\`: the empty folder agent processes start in,
- `veri\ajan-tanimlari\`: short-lived agent definition files for room agents, deleted after each run,
- `tarayici-profili\`: the separate Edge profile the app window opens with,
- `log\sunucu.log`: server log. It holds event names, task IDs, durations and token counts. It does not hold task text, results or the session key.

There is no automatic backup. Copy the folder by hand if you need one.

## What uses Claude quota

Each "Gönder", "Devam et" and resume is one Claude Code call. "Düzelt" is two calls. A review panel is one call per member plus one for the summary. Browsing, picking files, reading results and editing the building do not call Claude.

Agent calls no longer load your global `CLAUDE.md`, auto memory or hooks (see "How agents run"). Claude Code's own system prompt is still loaded. The token count of a short question after this change was not measured.

## Usage limit and retries

When Claude reports that the usage limit is reached (on Pro, the 5-hour window), the task does not fail. It goes back to the queue, and the queue starts no new task until the reset time. The top bar shows a band such as "Kuyruk 14:30'a kadar durdu (Claude kullanım sınırı)" (queue paused until 14:30). Near the limit it shows "Claude kullanım sınırına yaklaşıldı". A task is sent back this way at most 3 times.

A temporary network or Anthropic server error (for example "overloaded", 529) is retried at most twice, after 5 and 20 seconds. Budget overruns, timeouts and security stops are not retried.

This was tested with the mock CLI only, not against a real usage limit.

## How agents run

- The agent starts in an empty Gokdelen folder (`ajan-calisma`), not in the room folder. The room folders are added with read access. A room's `.claude/settings.json`, hooks, MCP config and `CLAUDE.md` therefore do not load. In the private project on 8 December 2026, a SessionStart hook placed in a room folder ran under the old layout and did not run under the new one.
- The agent can only use Read, Glob and Grep, and cannot read files outside the room folders (`permissions.blockReadsOutsideWorkingDirectories`). Hooks, claude.ai connectors and MCP tools are off. If an MCP tool or any tool outside that list shows up when the agent starts, the task stops at once.
- Only the environment variables Claude needs reach the agent process (PATH, user folders, `CLAUDE_*` and `ANTHROPIC_*`, proxy settings). Other apps' keys do not.
- A task can run at most 60 turns.
- Invisible characters (zero-width spaces, bidi controls, tag characters) are removed from the answer.
- Claude Code 2.1.339 or newer is required. With an older version the task stops at start.
- For a task started before this version, "Devam et" cannot resume the old conversation, because it was saved under the room folder. A new conversation is opened and the earlier question and answer are added to the top of the message.

## Troubleshooting

- The page does not open: check that the server window is running, then start it again.
- The server window closes right away: run `node src\baslat.ts` in a terminal to see the error. A broken `bina.json` is reported with the field path, for example `katlar[1].odalar[0].klasorler boş olamaz.` ("folders cannot be empty"). Gokdelen never overwrites a broken file.
- Every task fails: Claude Code may be missing, signed out or older than 2.1.339. A usage limit pauses the queue instead (see "Usage limit and retries"). The last lines of `log\sunucu.log` show the task ID, status and error type.

## Known issues

- For "Devam et" and "Düzelt" tasks, the shown cost includes the earlier cost of the same conversation, so the daily total can be too high.
- The Haiku classification call is not counted in the cost display.
- A request body over 1 MB is rejected by closing the connection, so the client sees a dropped connection instead of a 413 response.
