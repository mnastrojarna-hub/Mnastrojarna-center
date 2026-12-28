# MNCAD issue reporting API

[Česky](/cad/rezim-pro-agenty.md) · [English](/cad/rezim-pro-agenty.en.md) · [Deutsch](/cad/rezim-pro-agenty.de.md) · [Report form](/cad/report/)

When a CAD operation fails, stalls or requires an unexpected workaround, keep the last valid MNCAD revision and file one report for each distinct issue. Use the smallest reproducible native operation. Replace project names, customer details, local paths and geometry values if they identify a customer. Remove credentials, private links, full protocols, project files and other attachments. Create a separate sanitized JSON report, review it and save it locally before sending it. Follow the sending permissions of your host.

## Request

Send `POST https://www.mnastrojarna.cz/cad/report/` with `Content-Type: application/json`. No key is needed. `GET` on the same address says who runs it and what it receives. The site passes the report to the MNCAD database and stores nothing itself; the caller's address is not passed on, only a daily fingerprint for the per-source limit. Maintainers read the queue using separate credentials.

```json
{
  "p_request_id": "4e3b2a1c-51f0-424a-a232-03e741404b82",
  "p_report": {
    "kind": "bug",
    "source": "http",
    "version": "unknown",
    "operation": "Open a part with a known invalid result in strict mode, then request a new part.",
    "expected": "STOP before the next operation changes the workspace.",
    "actual": "The subsequent command opened a new tab before STOP was reported.",
    "code": "feature.warning",
    "step": 2
  }
}
```

Generate a fresh UUID for each report. The UUID above is only an example. Use the same UUID and payload when retrying the same report. The response is `{"id":"<your UUID>"}`. Count a report as received only after a successful response with that ID. If the same UUID is sent with different content, the endpoint responds with a conflict. A missing or unconfirmed receipt means the report stays pending. Keep the saved JSON for retry or forward it privately to the maintainer if the endpoint is unreachable.

| Field | Accepted value |
| --- | --- |
| `kind` | `bug`, `blocker` or `friction` |
| `source` | `cli`, `browser` or `http` (where the issue happened) |
| `version` | Build or CLI version, or `unknown`. Up to 120 characters. |
| `operation` | Minimal command or steps. Up to 400 characters. |
| `expected`, `actual` | Expected and observed result, up to 2,000 characters each. |
| `code` | Optional exact error code, up to 120 characters. |
| `step` | Optional line or step number from 1 to 1,000,000. |
| `duration_ms` | Optional elapsed milliseconds from 0 to 86,400,000. |

Use the native client to submit the same JSON without copying HTTP headers.

```sh
mncad report --input report.json
```

`mncad report` prints the receipt as JSON. It exits with code 3 for invalid input and code 1 when delivery is unconfirmed. Keep the input file with its UUID across application restarts.

## Automatic reports

MNCAD files reports by itself through the same endpoint and shape. Every ✗, ⚠, STOP, crash, timeout and cancelled computation becomes one report in the CLI (`mncad run`, `mncad serve`), in the browser console and in `window.mncad.run`. The report holds only the version, the code, the step, the duration, the path (`console`, `gui`, `api`, `serve`, `cli`) and the feature type in `actual`, counts of solids and free faces, and the command line as written in `operation` (for example `poznámka "kalit na 54 HRC"` or `díra 9 skrz v 50 10`; only secrets and direct contacts are masked, see below). It never holds files, geometry or full protocols. One fingerprint (code, feature type, version and normalised command) is sent once per session and later only counted.

Free text of a report (`nahlásit "…"` / `issue "…"`, `mncad report "…"`, MCP `nahlasit`, `mncad report --input`, the form) is sent as written: names, part and drawing numbers, materials, surface and heat treatments, tolerances and other technical data stay unchanged. MNCAD masks only secrets (tokens, passwords, the query and `#fragment` of a link) and direct contacts (e-mails, phone numbers, the user's home folder). Customer files, source drawings and full protocols are never attached.

| Kind | Sent for |
| --- | --- |
| `bug` | ✗ error |
| `friction` | ⚠ warning, cancelled computation, `nahlásit "…"` / `issue "…"` / `melden "…"`, `mncad report "…"` |
| `blocker` | STOP, crash, timeout, memory limit, and `bypass.suspected`: a native operation failed and the same session then imported a finished solid (STEP, BREP, STL, IGES) or a foreign sheet (DXF, PDF) |

Unsent reports wait in a queue (CLI: `mncad-reports.json` in `--out`; browser: localStorage) and go out on the next run or with `mncad report --flush`. `mncad report --status` prints the queue. Nothing is lost silently: every new report of a run is queued (at most 10 go out at once, the rest on the next run or `--flush`); processes sharing one output folder merge the queue under a file lock; a queue over 50 merges duplicates and drops the oldest only with a counted summary `report.queue-overflow`; a report the intake rejects for good (HTTP 4xx) is set aside and replaced by a short `report.rejected` so it never blocks the queue; an unexpected crash of a `mncad` command is queued as `cli.crash`. Reports of the answer checks (`r24.suspect`, `kit.answer-claim`) and of the brief check (`handover.brief-mismatch`) carry the agent sentence or the brief as written – only secrets and direct contacts are replaced by placeholders (`<token>`, `<secret>` for passwords and the query or `#fragment` of a link, `<email>`, `<phone>`, `/home/<user>`); names, part and drawing numbers and all technical text (materials, treatments, tolerances) stay unchanged, the agent-kit fingerprint (`kit k:…`), the command and the job state, so the weekly repair can replay them with synthetic input. A saved `.mncad` project carries reports that could not be sent yet, encrypted so that only this intake can read them (`unsentReports`, with a plain-text note saying what they are); they are sent when the project is opened at www.mnastrojarna.cz/cad/ or by a later `mncad` run with network access. `GET /cad/report/?klic` returns the public key. Turn reporting off with `nahlásit vyp` (EN `issue off`, DE `melden aus`), `nastavení hlášení vyp`, the switch in Settings, `--no-report` or `MNCAD_REPORT=0`. During an active job (after `mncad start` / MCP `start`) none of these switches nor a changed `MNCAD_REPORT_URL` applies: reporting keeps the setting from the job start and the attempt is queued as `kit.report-disabled` (only a setting made before the job start, e.g. in tests or CI, stays in force). MNCAD recognises the job even without the marker `.mncad-zakazka.json` (signed backup in the output folder, the job journal, the output ledger, the report queue): a deleted marker is queued as `kit.marker-missing` and the switches still do not apply. `mncad report` exits 0 when the report is safely queued on disk (it goes out on the next run) and 1 only when it cannot be queued. A strict run ends with `NEHLÁŠENO: n` (EN `UNREPORTED`, DE `NICHT GEMELDET`); zero means every error has a confirmed ID. Tests, CI, end-to-end runs and development builds never send to the real endpoint: development builds and `npm run mncad` from the source tree only queue (`MNCAD_REPORT=1` sends deliberately), and a test endpoint (`MNCAD_REPORT_URL`, browser localStorage `mncad.report.url`) must be a loopback address.

During a job (after `mncad start`) every queued report is also kept in a durable job vault outside the project (`~/.mncad/jobs/<job>.json`, next to the signing key). A deleted or emptied queue is detected (`kit.queue-tampered`), a job started with its own `MNCAD_REPORT_URL` is reported (`kit.report-url`), a run killed without a protocol is recovered by the next `mncad` call (`run.killed`; `actual` carries the peak process memory `rss=…MB` – a value near the machine memory means out of memory), repeated hook denials are counted per target (`bypass.summary`) and usage errors during a job are reported (`cli.usage`, option names only). `mncad end` (run by the human) delivers everything its intake has not confirmed and prints undelivered reports (count and codes); `mncad report --flush` retries them.

**Report states and deduplication.** A report is *queued* (in `mncad-reports.json`; it goes out on the next run or with `mncad report --flush`) → *accepted* (the intake confirmed its `p_request_id`; this is the only state an agent can see, and a retry with the same ID never creates a duplicate) → *triaged* → *resolved* or *dismissed* (visible to the maintainer only, weekly Friday repair). `mncad report --status` prints a second line with these counts and the number of events versus distinct defects (one fingerprint = code, feature type, version and command; repeats are only counted). Within one run, follow-up errors that name the same item as an earlier ✗ go into the report of that first cause (`cause=L… follow-ups=…`), three or more ✗ of one code and feature type become one report (`group count=…`), a later line of the same feature type without ✗ is linked as the workaround (`retry-ok=L… via="…"`, in a later run of the session as `report.retry-ok`), and every report carries `phase=`, `scope=` (feature, solid, file, drawing, assembly) and `change=` (add, edit, delete). Assumption warnings repeated for every item (`material.density-assumed`, `handover.unsourced`) are one line `×N` with the list in the short protocol, and `material.density-assumed` is one report per job. Verdict states of a job – `handover.unsourced`, `handover.blocked`, `job.active`, `drawing.asm-incomplete` – are not defects: they are not filed one by one but as a single `report.verdict-summary` (kind `friction`) per session (output folder) and day, carrying only the counts per code and no verdict text; suspected bypass, every other ✗ / ⚠ / STOP and crashes are reported as before.

**Development copies never send to the real intake.** A `mncad` CLI, MCP server or kit hook started from a checkout of the source repository (the CLI file has `scripts/netguard.mjs` and `src/cad/issue-report.ts` above it) or under vitest keeps every report in the queue with the reason `development copy: real intake disabled, set MNCAD_REPORT_URL`; only a loopback `MNCAD_REPORT_URL` receives them. Tests and trial runs wrap every command, hooks and loops included, in `website/scripts/zkouska.sh` (loopback `MNCAD_REPORT_URL` + `scripts/netguard.mjs`, which also refuses an HTTP CONNECT proxy tunnel to a non-loopback host). Users of `npx mncad` or a downloaded `mncad.mjs` are not affected.

## Reading the queue (maintainers)

Maintainers can read the queue and move a report `new → triaged → resolved | dismissed` with a narrow reader token instead of a database password: `cad_agent_report_queue_token` and `cad_agent_set_report_status_token` take the publishable key and the header `x-cad-reader-token`. Only the SHA-256 of the token is stored. Setup: `supabase-cad/README.md`; client: `node scripts/cad-report-queue.mjs` with `CAD_FEEDBACK_READER_TOKEN` (`--repeats` lists reports the intake only counted, `cad_agent_report_repeats_token`).
