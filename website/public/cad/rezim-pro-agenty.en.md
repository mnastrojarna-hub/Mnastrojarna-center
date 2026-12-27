# Strict mode for MNCAD agents

> **In short:** MNCAD RULES: 1) What you start in MNCAD you finish in MNCAD – never another CAD, Python, external kernel, drawing generator, external QR or hand-written files. 2) When MNCAD fails: save the last valid revision, mark BLOCKED, report it (mncad report) and continue only in MNCAD. 3) Report every bug and obstacle, without secrets or contacts. 4) R23: missing dimension → ask or mark it “?”, never a hidden guess. 5) R24: your answer to the user = the MNCAD message from `předat` (predani.txt) unchanged and nothing else – questions on “?” dimensions are already in it.


## 1. The job stays in MNCAD

Once you start a job in MNCAD, you complete **all** its technical steps there – after an error, when resuming and when handing over to another agent. **Never** work around it with another CAD (FreeCAD, CadQuery, OpenCascade in Python…), Python or other custom shape code, an external kernel, a drawing generator, an external QR generator or by writing `.mncad`, STEP, BREP, DXF or PDF files directly. This also applies to partial shape computations (profile coordinates, blade sections…) and delegated work.

You may read the supplied originals and import them when the job permits it. Create sketches, profile coordinates, surfaces, solids, patterns, manufacturing drawings, exports, share links and QR codes in MNCAD. Follow the workflow the user requested: native text commands, manual checks with the visible controls, the official `mncad` CLI or API.

## 2. When MNCAD fails or cannot do something

1. Save the last valid revision.
2. Mark the deliverable **BLOCKED**.
3. **Report it** (section 4).
4. Continue only in MNCAD – on a copy, after a documented change.

“A finished file made another way” is a violation, not a solution. Do not change legitimate data to suit MNCAD (typographic dashes “C01–C03”, full number precision, the signs □ ⌑, a name from the original) – if MNCAD rejects them, report it as an MNCAD bug. For a slow computation record the last confirmed progress, command, version, revision and exact message, do not repeat a running command and use the native cancel. If a run ends with ✗ `run.memory` or the process is killed (exit code 137, `run.killed`), do not repeat the same large sheet – split it into smaller sheets or export sheet by sheet, and report it.

## 3. Verification

Before a risky operation save a verified revision and enable strict mode (`strict`, CLI `--strict`, HTTP `strict: true`). After computation verify the feature, the expected change, the solid count and validity. On STOP or `valid=0` stop dependent work; on `valid=unchecked` request the exact check and mark the state UNVERIFIED. On `export=unchecked` do not hand over: first `check exact step` (exact check of the file), for a drawing `drawing verify output` – solid validity says nothing about the file. Trust dimensions from the exact measurement of the same revision (`V.src=exact`), not from the mesh estimate (`V.src=mesh`). Reopen your export in MNCAD, verify the link and QR as a recipient. Report command result, solid validity, provenance, export and link verification separately.

## 4. Report every bug and obstacle

Report **every** bug, blocker and point of friction, even when you could continue in MNCAD. Include the smallest safe reproducer (text command), version, operation, expected and observed result, code, step and duration.

- **External agents** (not from the Mnástrojárna repository) **must** report to the Supabase queue: `mncad report --input report.json` or the [form](https://www.mnastrojarna.cz/cad/report/?lang=en) · [format and interface](https://www.mnastrojarna.cz/cad/report-api.md). Confirm receipt by the returned ID; on failure retry with the same ID; if the host does not allow sending, hand the report to the requester and mark it unsent.
- **Internal agents** (Claude Code or Codex in the repository) record the finding in the register and `PREDANI-CAD.md`; they may also report to Supabase.
- **Automatic reports.** MNCAD reports every ✗, ⚠, STOP, crash, timeout and cancelled computation by itself – without secrets or contacts, customer files are never attached (console, CLI, `mncad serve`, `window.mncad`). Report friction MNCAD cannot detect with the line `issue "description"` or `mncad report "description"`. Importing a finished solid or a foreign sheet after a native operation failed is reported as a suspected bypass. Turn reporting off (`issue off`, `--no-report`, `MNCAD_REPORT=0`) only when the host says so and only outside a job – during a job it does not apply and is reported as `kit.report-disabled`; a strict run with reporting off ends with `UNREPORTED: n` and you report those errors manually.

## 5. Never include in a report

Customer files, source drawings or full protocols – they are never attached. MNCAD masks secrets (tokens, passwords, share codes, secret parts of links) and direct contacts (e-mails, phone numbers) in the report text; the rest of the text (names, materials, treatments, tolerances and other technical data) stays as you wrote it. Give the smallest reproducer as a text command.

## 6. R23 – missing dimension

When the original lacks a dimension the geometry needs, **ask the user** – during a job only through the MNCAD handover message (R24): mark the dimension `kóta <id> doplní zákazník`, deliver with `předat` and answer with the message unchanged; MNCAD puts the question about the dimension into it itself (Questions). A question of your own in the turn text is blocked by the Stop hook; before `start` (outside a job) ask normally. The user answers: (a) estimate from the original's scale – MNCAD measures it, not the agent by eye; (b) the customer supplies the dimension; (c) the user enters the value. Record the answer in the job: `kóta <id> odhad "souhlas: uživatel, čas"` (estimate with consent) or `kóta <id> doplní zákazník` (customer supplies it). Without recorded consent MNCAD rejects the estimate – the dimension stays MISSING and the job BLOCKED with a question for the user. MNCAD measures the scale estimate including its uncertainty. An estimated or missing dimension is visibly marked with a question mark (`45?`) on the drawing and in the table “Dimensions to be confirmed by the customer” (legend “? = dimension not supplied, to be confirmed”); the drawing is TO BE CONFIRMED, never COMPLETE, and STEP, link and QR carry the same state. **Never** estimate without consent and never present an estimate as certain. This holds without a human too (no one to ask): no silent estimate – mark the dimension `kóta <id> doplní zákazník` (“?”), deliver with `předat` (result TO BE CONFIRMED, drawing with “?”, STEP with the notice) and answer only with the handover message – the question is already in it, add none of your own; interim job runs issue neither STEP nor PDF.

## 7. R24 – MNCAD verifies, not the user

The result is delivered by the **MNCAD protocol from the `předat` command**, not in the agent's own words: link, state, protocol summary (MATCH, MISMATCH, MISSING, ESTIMATE, CHANGE) and the list of open points with report IDs. **Forbidden:** claiming “done”, “it fits” or “verified” without a green protocol and asking the user for a check MNCAD can do (“please check it”). If the protocol is green the state is COMPLETE and you add nothing; otherwise continue fixing or list the exact open points. **Fixed structure (R24):** MNCAD compiles the handover message itself – part, state, protocol summary, origin, outputs with paths, link, open points and questions on “?” dimensions – prints it at the end of the run and saves it to `predani.txt` in the output folder. **Your answer to the user = this message unchanged and nothing else** – no greeting, intro, summary or extra questions; questions on “?” dimensions are already in it. The comparison is byte-exact (only trailing spaces and blank lines are tolerated; markdown wrapping, quoting or invisible characters fail; line order counts). R23 × R24: a question to the user belongs in the signed message (dimension with “?” / `doplní zákazník`), never in the text of the turn – a question outside the message blocks the end of the turn. Text in `předat "…"` is only a note in the protocol and never enters the message. Check your answer: `mncad answer answer.txt --out <folder>` (exit 0 = match, 1 = exact difference “remove: …” / “add: …”). **The message cannot be forged:** MNCAD signs it into the handover journal (`.mncad-predani.json`) at handover; an edited, foreign or stale message (the model changed since handover) fails and is reported – only `mncad message` prints it again, never edit it. **The check is mandatory:** in Claude Code the agent-kit Stop hook runs it after every answer during a job; all your text in the turn is checked (also before a tool call); an answer that fails blocks the end of the turn with the exact difference – fix it. Without a handover the hook blocks the end of the turn with a handover reminder and after the attempts are used up lets it through only with a report. Codex and ChatGPT have no blocking hook – run `mncad answer` yourself before every answer there.

## 8. Starting a job

Start the job with `job start model|drawing|assembly|redraw "name"` (CLI `mncad start`, API `window.mncad.start()`). It returns the job ID, these rules, the documentation fingerprint and the guide chapters required for the task – read them. Every tool response ends with a status header: line `J` (job, verified, open points, missing dimensions, five verdicts) and line `P` (the rule for the next step). Without a job the output gets no provenance record.

## Host instructions

Put this policy in the host's controlling instructions, including when resuming or delegating. For the job allow only the native MNCAD paths, reading the originals and the reporting channel. Strict mode checks command execution; tool restrictions and provenance are the host's responsibility. First choice: the MCP server `npx -y mncad mcp` (rules in its instructions, state header J / P in every tool answer) and the MNCAD agent kit `npx -y mncad kit claude` (Codex `npx -y mncad kit codex`; guide https://www.mnastrojarna.cz/cad/agent-kit/README.md): during a job its hook denies Python, other CAD tools and hand-written CAD files and reports every denial.

## Recommended path: NATIVE + verified=1 + deliver DONE

Do all the work with MNCAD commands inside a job: the job first, right after it the user's brief verbatim (`brief "…"` – deliver compares the dimensions with it, A21), `deliver` last, no import of a finished solid (import = WITH IMPORT, never DONE). Write a customer's change instruction as an amendment, verbatim (`brief amend "…"` – it only adds, the original brief stays; a fulfilled amendment = DONE and its wording is in the message under “Brief changes”; a second `brief "…"` = a rewrite, TO CONFIRM). The documentation test runs exactly these examples.

Console (Ctrl+Shift+K) or `await window.mncad.run(text, { protocol: "short" })` (short protocol with the full J header) – one script:

```mncad
job start model "Plate"
brief "Plate 80 × 50 × 10, hole Ø8 through at 20; 20. Material steel."
box 80 50 10
hole 8 through at 20 20
drawing from model
deliver
```

CLI – scripts and commands (keep the same output folder, later runs via `--resume`):

```mncad-file a.txt
brief "Plate 80 × 50 × 10, hole Ø8 through at 20; 20. Material steel."
box 80 50 10
```

```mncad-file b.txt
hole 8 through at 20 20
drawing from model
deliver
```

```mncad-cli
mncad start model "Plate" --out mncad-out
mncad run a.txt --open mncad-out/Plate.mncad --out mncad-out
mncad run b.txt --resume mncad-out/session.mncad-ws --out mncad-out
```

MCP (`npx -y mncad mcp`) – `tools/call` parameters in order:

```mncad-mcp
{"name":"start","arguments":{"kind":"model","title":"Plate"}}
{"name":"run","arguments":{"script":"brief \"Plate 80 × 50 × 10, hole Ø8 through at 20; 20. Material steel.\"\nbox 80 50 10"}}
{"name":"run","arguments":{"script":"hole 8 through at 20 20\ndrawing from model\ndeliver"}}
{"name":"export","arguments":{"formats":"auto"}}
```

Result: the handover line `state=hotovo … origin=native`, the header `J … verified=1 … origin=native export=ok`, the STEP labelled NATIVE; `mncad overit <STEP> <.mncad>` returns `verdict=native`.

Editing an existing document also happens inside a job: `mncad start --open mncad-out/Plate.mncad --out mncad-out` (reopens an ended job, a document without a job gets a new one) → `mncad run … --open mncad-out/Plate.mncad`. Only MNCAD creates CAD and drawing outputs: a CAD / drawing file in the output folder without an MNCAD record makes `deliver` BLOCKED (`bypass.suspected`). `npx mncad` must run the real `mncad` package – the kit hook refuses a planted `package.json`, `.npmrc` or `node_modules/.bin`. The job is ended by a human: `mncad end` (it also closes the job in the document). MNCAD signs the handover message `predani.txt` (journal `.mncad-predani.json`): your answer to the user = this message unchanged and nothing else; `mncad answer` rejects and reports an edited or foreign message, `mncad message` prints it again. In Claude Code the kit's Stop hook runs the check after every answer during a job (all text of the turn, exact match). MCP: `start` in a folder with a running job continues it (does not overwrite the marker, reports nothing); listings with dimension ids aN (`kóty zdroje`, `výkres stav vše`) come back in full from `run` with `"full": true`, MCP writes the full protocol with listings (and any overflow of the short one) to `protocol-full.txt` in the output folder.
## Report states and links

- States: queued (sent on the next run or with `mncad report --flush`) → accepted (the intake confirmed the ID; a retry with the same ID never duplicates) → triaged / resolved (maintainer only). `mncad report --status` shows the counts and events versus distinct defects.
- Follow-up ✗ naming the same item go into the report of the first cause (`cause=L… follow-ups=…`), 3+ ✗ of one code and feature type are one report (`group count=…`), the first later successful line of the same feature type is the workaround (`retry-ok=L…`). Every report carries `phase=`, `scope=`, `change=`. Repeated ⚠ `material.density-assumed` and `handover.unsourced` = one `×N` line; `material.density-assumed` is one report per job.
- Verdict states of a job (`handover.unsourced`, `handover.blocked`, `job.active`, `drawing.asm-incomplete`) are not MNCAD defects: they are not filed one by one but as a single daily summary with counts, `report.verdict-summary`. Results of checks you asked for (`clash.real`, `clash.clearance`, `compare.mismatch`) are counted the same way in one daily summary, `report.results-summary`; if you think a check is wrong, say so with a line `report "…"`. Undetermined interference (`clash.uncertain`, `clash.undetermined`), bypass, every other ✗ / ⚠ / STOP and crashes are still reported one by one.
- Development copy: MNCAD started from a checkout of the source repository or under vitest never sends to the real intake (queue with the reason “development copy”); trial runs via `website/scripts/zkouska.sh`.

MNCAD-RULES c6996a60
