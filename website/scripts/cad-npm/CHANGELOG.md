# Changelog – mncad

Version format: `0.1.0-<hash>` – `0.1.0` plus the first 8 hex characters of the SHA-256 of the bundle and the kernel
(`mncad.mjs` + `replicad_single.wasm`). Every published build has its own folder under
https://www.mnastrojarna.cz/cad/cli/ and `latest.json` names the current one. The web app shows the same version in its
footer and in Help → About (a page older than the deployed web is flagged).

## 2026-12 (wave 25, round 19 – drawings)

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
