# Changelog – mncad

Version format: `0.1.0-<hash>` – `0.1.0` plus the first 8 hex characters of the SHA-256 of the bundle and the kernel
(`mncad.mjs` + `replicad_single.wasm`). Every published build has its own folder under
https://www.mnastrojarna.cz/cad/cli/ and `latest.json` names the current one. The web app shows the same version in its
footer and in Help → About (a page older than the deployed web is flagged).

## 2026-12 (wave 25, round 19 – inputs)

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
