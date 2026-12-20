# Changelog – mncad

Version format: `0.1.0-<hash>` – `0.1.0` plus the first 8 hex characters of the SHA-256 of the bundle and the kernel
(`mncad.mjs` + `replicad_single.wasm`). Every published build has its own folder under
https://www.mnastrojarna.cz/cad/cli/ and `latest.json` names the current one. The web app shows the same version in its
footer and in Help → About (a page older than the deployed web is flagged).

## 2026-12 (wave 25, round 19 – truth)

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

## 2026-12 (wave 25, round 18)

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
