# Changelog – mncad

Version format: `0.1.0-<hash>` – `0.1.0` plus the first 8 hex characters of the SHA-256 of the bundle and the kernel
(`mncad.mjs` + `replicad_single.wasm`). Every published build has its own folder under
https://www.mnastrojarna.cz/cad/cli/ and `latest.json` names the current one. The web app shows the same version in its
footer and in Help → About (a page older than the deployed web is flagged).

## 2026-12 (wave 25, rounds 18 + 19 – one release)

### Round 19

- Development copies never send reports to the real intake: the CLI, the MCP server and the kit hooks started from a
  checkout of the source repository (or under vitest) keep every report in the queue with the reason
  `development copy: real intake disabled, set MNCAD_REPORT_URL`; a loopback `MNCAD_REPORT_URL` still works.
  `npx mncad` and a downloaded `mncad.mjs` are unchanged. `scripts/netguard.mjs` also refuses an HTTP CONNECT proxy
  tunnel to a non-loopback host; trial runs use `website/scripts/zkouska.sh`.
- `mncad report --status` prints a second line with report states (queued → accepted → triaged / resolved, the latter
  visible to the maintainer only) and events versus distinct defects.
- Report links within a run: follow-up errors naming the same item go into the report of the first cause
  (`cause=L… follow-ups=…`), 3+ errors of one code and feature type are one report (`group count=…`), the first later
  successful line of the same feature type is linked as the workaround (`retry-ok=L…`, across runs `report.retry-ok`);
  every report carries `phase=`, `scope=`, `change=`.
- Repeated assumption warnings (`material.density-assumed`, `handover.unsourced`) are one `×N` line with a list in the
  short protocol and one report per job.
- Export no longer builds the model twice: replaying the job journal before export reuses the build cache of the
  current model (replayed features get the model's feature ids for the kernel call).
- The exact validity check (BRepCheck) result is cached by geometry fingerprint + kernel version + method; a reused
  result is marked `výsledek z mezipaměti (stejná geometrie, jádro i metoda)` in the validity line.
- The file check of an exported file is bound to the file's hash: `files[].check.sha256` equals `files[].sha256`.
- Kernel memory exhaustion during a large export is reported truthfully as `out of memory – …` (heap size, not a
  topology defect) with advice to export by subassemblies or parts; the export check frees the model before reading the
  file back, lowering peak memory.
- STEP writer trims B-spline pcurves that run past their edge, so models with shifted axes, holes and hole arrays stay
  exactly valid after re-import without raising tolerance.
- `solid.invalid` for a body that comes only from an imported file says so (`data.source = "import"`, `data.files`): the
  defect is in the input file, not in an MNCAD feature.
- `export=unchecked`: the `P` line and `agent.advice` recommend the exact check of the re-read file first
  (`kontrola přesně step`, for a drawing `výkres ověřit výstup`) – never `předat`. A skipped exact check (file above
  400 faces, export solid checked fast only) becomes its own advice line `? msg.note …`, also without ✗ / ⚠. Advice on
  checks carries its scope: text prefix `těleso:` / `soubor:`, JSON `agent.advice[].scope` = `solid` / `file`.
- `kontrola přesně step` checks the re-read STEP exactly up to 5000 faces; a ✓ is remembered for the geometry revision,
  so the next `export step` of the same revision is verified (`export=ok`) and `předat step` accepts it.
- `stav` after `měřit těleso` of the same revision shows the exact bounding box, volume and mass instead of the mesh
  estimate, with method and revision per quantity (`V.src=exact:r·… bbox.src=exact:r·…`, mesh `V.src=mesh:r·…`); a
  geometry change invalidates the measurement (`measure.stale=1`).
- `uložit` / `export mncad` in the middle of a run writes the job journal up to its own line – model, journal and export
  are the same revision and `mncad overit` verifies directly from the saved project.
- `mncad overit --timeout <s> --max-mem <MB>` (defaults 300 / 2048, as `run`); after a limit it prints the recovery
  (output stays UNVERIFIED, command to repeat with a higher limit).
- ✗ `run.timeout` / `run.memory` name the last operation, its time, the time since the last progress and the last usable
  file (`data.stall` in JSON); `--progress` prints phase, feature number and time since the last progress every 5 s.
- `mncad start` answers briefly (job, rules, chapter list, next step); the full chapter text goes to
  `<out>/zakazka-start.txt`, `mncad start … --full` prints everything.
- PDF print of a 2D drawing (`2d tisk`, `export-pdf`) in the CLI / `mncad serve` / MCP embeds the Roboto font: Czech
  diacritics are kept in texts and in the title block (before: Helvetica without diacritics). If the font cannot be
  loaded the print says so (⚠ "písmo Roboto se nenačetlo") instead of silently replacing it.
- `2d tisk` from model space of a document with a saved layout warns: active space, paper size, scale (Fit = not a
  standard scale) and the command `tisk rozvržení X`; `data.plot[].space` = `model` / `layout`.
- Parts list names (component name, alias, group) are noun phrases, not notes: up to 100 characters / 14 words
  (before: false ✗ `drawing.note-style` from 7 words). Sentences, instructions and title-block data are still ✗.
- "Bez rysek a vrubů" (no scratches / notches) is a technical condition of a surface, not a surface treatment: it stays a
  note; the title-block surface cell and `úprava F… povrchová` reject it with the advice `poznámka F3 "…"`.
- A local tolerance of named dimensions without a nominal value ("d a t ±0,1") stays a local note and no longer
  overwrites the general tolerances of the title block.
- `--max-mem` above the machine / cgroup memory (also `0`) is lowered to 85 % of it (stderr note): out of memory is
  ✗ `run.memory`, not exit code 137; `run.killed` reports carry the process memory (`rss=…MB`).
- Assemblies read every face of a part for mates (was the first 400): a cylinder Ø42 beyond face 400 is found, the hinge and
  the following motion work; edges and general faces are read lazily, and a failed pick says "only part of the part was
  searched (400 of N edges)" or "searched the whole part (N faces)". ⚠ `asm.faces-truncated` only above 20 000 faces.
- Originals (`předloha`, `vymodelovat podle`, `překreslit`): one error with one advice – missing file ✗ `file.missing`,
  unsupported format ✗ `reference.unsupported` (new code), PDF in a host without pdf.js ✗ `host.app-only` with the way to
  the browser with the same job; no second "attach the file via --files" error.
- `motion export webm` in the CLI: the verified animated PNG is ℹ `motion.video-format` with the format offer (was ⚠ and
  was reported as friction); ⚠ only when frames do not move.
- Legitimate input: the square signs □ ⌑ are drawn with lines in PDF (was ✗ "font has no glyph"), a position range
  "C11–C13" is no longer taken for steel C11; typographic dashes and full coordinate precision pass unchanged.

### Round 18

- README: a first runnable example (script, 3 commands, expected files, the `J` line to check), minimal MCP config,
  the procedure after STOP, the job marker, `--resume`, report `--status` / `--flush`.
- Help listed as separate commands: `mncad help`, `help guide`, `help commands`, `help cheat`, `help search <words>`.
- Licensing made explicit: the program is under `LICENSE.txt` (free for personal and commercial use, redistribution
  unmodified); third-party components keep their own licenses in `THIRD_PARTY_LICENSES.txt`.
- Package metadata: description (EN + CS) and keywords (mnastrojarna, mn-cad, parametric-cad, engineering-drawing,
  assembly, bom, dxf, step, cli, mcp).
- `npx -y mncad` is the first path in the docs (`llms.txt`, `schema-pro-ai.md`, the /cad docs, `README.txt`).

## 2026-12 (wave 25, rounds 1–17)

- MCP server `mncad mcp` (tools `start`, `run`, `stav`, `export`, `nahlasit`) and agent kits for Claude Code and Codex
  (`mncad kit claude|codex`).
- Jobs (`mncad start`, `mncad end`), state header `J` / `P` in every answer, origin label NATIVE from replaying the job
  journal, signed handover message `predani.txt` (`předat`).
- Automatic anonymised reports with a local queue (`mncad report`, `--status`, `--flush`, `--no-report`).
- Strict mode (`--strict`): the first ⚠ or ✗ stops the run atomically (exit code 2).
