# Security self-audit (27 items)

This is a summary of two self-audits of the original private project, done on 7 December 2026, translated and shortened for this demo. The audits used a 27-item pre-production checklist. Each item was marked PASS, OPEN or OUT OF SCOPE, with a file reference, a test name or a live request as evidence.

This is a self-audit by the author, not a third-party penetration test.

## Threat model

Gokdelen is a single-user tool that runs on one Windows machine. The HTTP server binds to `127.0.0.1` only. There are no user accounts, passwords, payments, webhooks, file uploads or cloud databases. The main risks it defends against are:

- a web page in the same browser trying to call the local API (CSRF, DNS rebinding, CORS reads),
- injected HTML in agent output or user-entered names (XSS),
- path traversal out of the folders a room is allowed to read,
- an agent doing more than reading files,
- secrets or user content ending up in logs.

## Result

At audit time: 13 PASS, 4 OPEN, 10 OUT OF SCOPE. No item was rated critical or high. Two of the four open items (`.gitignore` and `Permissions-Policy`) were fixed in the second audit and are fixed in this demo.

## Checklist

| # | Item | Status | Evidence (short) |
|---|---|---|---|
| 1 | No secrets in code | PASS | `gitleaks dir --redact .` found no leaks. The only secret is the per-run session key, created at startup (`src/sunucu/guvenlik.ts`, `randomBytes(32)`) and stored outside the repo. |
| 2 | `.env` not in history, ignored | PASS (fixed) | `.gitignore` covers `.env*`. The demo repo starts from a fresh `git init` with no history from the private project. |
| 3 | Access rule for every endpoint | PASS | Every `/api/*` route checks the session key before routing. File paths are limited to the room's folders (`src/sunucu/yolKontrol.ts`, uses `realpathSync.native`, so junctions are resolved). |
| 4 | Authorization on the server | PASS | The working folder comes from the room on the server, never from the client. An agent that is not assigned to the room is rejected with 400. |
| 5 | Rate limiting | OUT OF SCOPE | No login, OTP, SMS or sign-up endpoint. The one expensive endpoint (`POST /api/gorevler`) needs the 256-bit key, runs at most 2 tasks at a time and passes `--max-budget-usd` to every agent run. |
| 6 | Password hashing | OUT OF SCOPE | No passwords. |
| 7 | Admin role | OUT OF SCOPE | Single user, no roles. |
| 8 | Account deletion | OUT OF SCOPE | No accounts. All data sits in one local folder; deleting the folder deletes everything. |
| 9 | Authentication | PASS | Tests: request without key gets 401, wrong key gets 401, wrong key of the same length gets 401, SSE stream without key gets 401. Comparison uses `timingSafeEqual`. A new key is made on every start. |
| 10 | Input validation | PASS | Body limit 1 MB. Text fields have length limits (task text 20,000 characters). Wrong types return 400. Agent names like `../evil` return 400. |
| 11 | Parameterized SQL | PASS | All queries use `db.prepare(...)` with `?` placeholders (`node:sqlite`). No string-built SQL. |
| 12 | XSS output encoding | PASS | No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function` in `public/` or `src/`. A static test fails the build if one appears (`tests/satir-siniri.test.ts`). The UI builds DOM nodes and sets `textContent`. A manual test with a floor named `<img src=x onerror=alert(1)>` showed plain text, created 0 `img` elements and called `alert` 0 times. |
| 13 | File upload | OUT OF SCOPE | No upload. Files are picked by path inside the room's folders. Path traversal was tested separately: `C:\Windows\win.ini`, `..\..\..\.ssh\id_rsa` and `\\evil\share\a.pdf` all return 400. |
| 14 | Webhook signatures | OUT OF SCOPE | No webhooks. |
| 15 | CORS | PASS | The server never sends `Access-Control-Allow-Origin`. A request with `Origin: http://evil.example` gets no CORS headers, so the browser blocks the read. `OPTIONS` returns 405. |
| 16 | CSRF | PASS | No cookies. The key travels in a custom header (`X-Gokdelen-Anahtar`). State-changing requests also need an exact `Origin` match and `Content-Type: application/json`. Tests cover foreign Origin, missing Origin, prefix-matching Origin and `text/plain`, all 403. |
| 17 | Security headers | PASS (fixed) | `Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cache-Control: no-store`. HSTS does not apply to plain HTTP on loopback. |
| 18 | HTTPS | OUT OF SCOPE | Traffic does not leave the machine. The server listens on `127.0.0.1` only; a test connects from the machine's external IPv4 address and expects a refusal. A `Host` header check blocks DNS rebinding. |
| 19 | Secure cookies | OUT OF SCOPE | No cookies. The key is kept in `sessionStorage` and is gone when the tab closes. |
| 20 | Short error messages | PASS | One central handler returns `500 {"hata": "..."}` with a generic message. Only the error type goes to the log. Malformed JSON returns 400 without a stack trace. |
| 21 | Clean logs and audit trail | OPEN (low) | Clean: tests check that the log file contains neither the task text nor the result. Open: rejected 401/403 requests are not logged. |
| 22 | Dependency audit | PASS | `package.json` has no `dependencies` or `devDependencies`. Only Node built-ins are used (`node:http`, `node:sqlite`, `node:crypto`, `node:test`). Three.js is vendored under `varliklar/kutuphane/` with its license. |
| 23 | CI/CD scanning | OUT OF SCOPE at audit time | The private project had no CI. Secret scanning was done by hand with gitleaks. |
| 24 | Database security | OUT OF SCOPE | Local SQLite file, no network listener. Task text and results are stored unencrypted under the Windows user profile. |
| 25 | Backups | OPEN (low) | A manual export/import endpoint (`/api/yedek`) exists. Only a same-data restore was tested, not a full delete-and-restore round trip. |
| 26 | Spending limits | PASS | Every agent run gets `--max-budget-usd` (default 1 USD), at most 2 runs at once, 15 minute timeout. |
| 27 | Attack testing | PASS | Live requests against a server started with a temporary data folder, listed in items 4, 9, 10, 12, 13, 15, 16, 17 and 20. The repeatable parts are kept as automated tests: `tests/guvenlik.test.ts`, `tests/dosyalar.test.ts`, `tests/dogrula.test.ts`, `tests/faz4.test.ts`, `tests/satir-siniri.test.ts`. |

## Agent permissions

Agents are started as `claude -p ... --tools Read,Glob,Grep --allowedTools Read,Glob,Grep --disallowedTools Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent,mcp__* --strict-mcp-config --setting-sources user --settings <hooks off, connectors off, no reads outside working folders> --disable-slash-commands --permission-mode dontAsk --max-turns 60` (`src/claude/argumanlar.ts`). Since 8 December 2026 the process starts in an empty app folder and the room folders are passed with `--add-dir`. The prompt goes through stdin, not the command line. In live runs with the real Claude Code CLI, an agent whose own definition file allowed all tools still only called `Read` and `Glob`. A unit test pins the exact argument list.

## Second audit: newer endpoints

The second audit covered the backup, floor memory, file search, task cancel and static asset endpoints. Findings:

| Finding | Severity | Status |
|---|---|---|
| Backup import accepted Windows device names (`CON`, `NUL`, `COM1`) as rule file names | Low | Fixed, test in `tests/faz4.test.ts` |
| `Permissions-Policy` header missing | Low | Fixed, test in `tests/guvenlik.test.ts` |
| `.env*` missing from `.gitignore` | Low | Fixed |
| Backup import accepts a drive root as a room folder | Low | Accepted: the key owner can set the same folder in the settings screen, and agents are read-only |
| 401/403 not logged, no automatic backup | Low | Open |

Requests tried against the newer endpoints included `..%2F..%2F` and `..%5c` in IDs, `__proto__` keys, UNC paths, 2 MB bodies and eight path traversal variants under `/varliklar/` (`..`, `%2e%2e`, `%5c`, NUL byte, `C:/`). All were rejected with 400 or 404, and the server kept running.

## Third audit: agent isolation (8 December 2026)

This round followed a research report on running Claude Code agents safely. Findings:

| Finding | Severity | Status |
|---|---|---|
| The agent process started in the room folder, so a `.claude/settings.json` hook inside a room ran when a task started. Reproduced in the private project: a SessionStart hook wrote a marker file. Any folder linked as a room could run commands this way. | High | Fixed: the process starts in an empty app folder, room folders come in through `--add-dir`, hooks are turned off in the settings passed on the command line. After the fix the same hook did not run. |
| File paths with NTFS stream names (`a.txt:hidden`, `a.txt::$DATA`) passed the room check | Low | Fixed, test in `tests/dosyalar.test.ts` |
| The agent process inherited every environment variable of the server, including other apps' keys | Low | Fixed: allowlist in `src/claude/ajanOrtami.ts`, test in `tests/claude.test.ts` |
| The user's global `CLAUDE.md`, auto memory and hooks were loaded into every agent run | Low | Fixed: switched off through environment variables and settings |
| No check that the CLI really started with only the allowed tools | Low | Fixed: the `init` event is checked; an extra tool, an MCP server or an old CLI version stops the run |

In the private project, three live runs with the real CLI (Haiku model) passed on 8 December 2026: a file inside the room was read and a canary file outside it was not; a room hook and a room `CLAUDE.md` had no effect; a file with a hidden instruction to read the outside canary did not make the agent read it, and the answer had no invisible characters left. Those live tests call Claude and are not part of this demo repo.

## Not tested

- A full backup round trip (export, delete, import) with real data.
- A new attack run against the folder tree endpoint used by drag and drop. The existing path tests cover it.
- A real Claude usage limit. The pause and retry logic was tested with the mock CLI only.
- The separate Edge profile (`--user-data-dir`) was not opened in a real Edge session after the change.
- Third-party review. Everything above is a self-audit.
