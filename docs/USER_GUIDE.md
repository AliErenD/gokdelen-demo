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
- "Evren" (Universe): agent mood and seniority computed from finished tasks, a daily log, a calendar, notes that agents suggest, and a small city of linked project folders. Notes become tasks only after you approve them.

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
- "Terminalde aç": open the same conversation in Windows Terminal. Claude Code's own permission prompts apply there; Gokdelen does not watch that window.

"İnceleme paneli" (Review panel) sends the same question to 2 to 6 agents, then one agent writes a combined summary.

## Rules and settings

"Kurallar" (Rules) next to each agent lists permanent and one-off rules. The newest 15 permanent rules are added to every task of that agent.

"Ayarlar" (Settings):

- concurrent tasks: 1 to 6, default 2,
- budget per task in USD: default 1, passed to Claude Code as `--max-budget-usd`,
- timeout in minutes: default 15,
- default model: Sonnet,
- path to `claude.exe`: leave empty to auto-detect.

## Where data lives

Everything is under `%LOCALAPPDATA%\gokdelen`, or under `GOKDELEN_EV` if set:

- `bina\bina.json`: floors, rooms, folders, agents, settings,
- `bina\kurallar\<agent>.md`: rules,
- `veri\gokdelen.db`: task history (SQLite),
- `veri\oturum.json`: port and session key of the running server, deleted on shutdown,
- `ciktilar\`: task results as Markdown,
- `log\sunucu.log`: server log. It holds event names, task IDs, durations and token counts. It does not hold task text, results or the session key.

There is no automatic backup. Copy the folder by hand if you need one.

## What uses Claude quota

Each "Gönder", "Devam et" and resume is one Claude Code call. "Düzelt" is two calls. A review panel is one call per member plus one for the summary. Browsing, picking files, reading results and editing the building do not call Claude.

Each call also loads your global Claude Code configuration (`CLAUDE.md`, hooks), so even a one-line question can use around 20,000 tokens.

## Troubleshooting

- The page does not open: check that the server window is running, then start it again.
- The server window closes right away: run `node src\baslat.ts` in a terminal to see the error. A broken `bina.json` is reported with the field path, for example `katlar[1].odalar[0].klasorler boş olamaz.` ("folders cannot be empty"). Gokdelen never overwrites a broken file.
- Every task fails: Claude Code may be missing, signed out, or at its usage limit. The last lines of `log\sunucu.log` show the task ID, status and error type.

## Known issues

- For "Devam et" and "Düzelt" tasks, the shown cost includes the earlier cost of the same conversation, so the daily total can be too high.
- The Haiku classification call is not counted in the cost display.
- A request body over 1 MB is rejected by closing the connection, so the client sees a dropped connection instead of a 413 response.
