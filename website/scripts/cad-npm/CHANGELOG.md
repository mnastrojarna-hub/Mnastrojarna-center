# Changelog – mncad

Version format: `0.1.0-<hash>` – `0.1.0` plus the first 8 hex characters of the SHA-256 of the bundle and the kernel
(`mncad.mjs` + `replicad_single.wasm`). Every published build has its own folder under
https://www.mnastrojarna.cz/cad/cli/ and `latest.json` names the current one. The web app shows the same version in its
footer and in Help → About (a page older than the deployed web is flagged).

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
