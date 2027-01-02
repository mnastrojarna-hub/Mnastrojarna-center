# MCAD for AI agents: from a brief to a drawing in one call

Mnástrojárna CAD builds the 3D model from a brief, makes the manufacturing drawing, checks it against the brief and saves STEP, PDF, DXF, .mcad and a report. Dimensions are in mm.
[Česky](https://www.mnastrojarna.cz/cad/agent.md) · [Deutsch](https://www.mnastrojarna.cz/cad/agent.de.md)

## 1. You have a command line (Node.js 22 or newer)

```sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package "Plate 120 × 80 × 15, 4× hole Ø9 through 12 mm from the edges, centre hole Ø30 H7. Material S235, chamfer 1 mm." --lang en
```

Use the user's own words. A sentence is enough for a plate, disc and flange, stepped shaft, tube and sheet-metal angle. Whatever cannot be read is listed (`needs_input`) together with the partly read part; complete it and send it as JSON:

```sh
npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package --lang en --input - <<'JSON'
{"brief":"Plate 120 × 80 × 15, 4× hole Ø9 through 12 mm from the edges, centre hole Ø30 H7. Material S235, chamfer 1 mm.","part":{"shape":"plate","length":120,"width":80,"thickness":15,"holes":[{"diameter":9,"positions":[[12,12],[108,12],[12,68],[108,68]]},{"diameter":30,"positions":[[60,40]]}],"chamfer":1,"material":"S235","tolerances":[{"diameter":30,"fit":"H7"}]}}
JSON
```

Assembly: field `parts` (parts with `name` and placement `at`). Any other shape: field `script` with MCAD text commands (https://www.mnastrojarna.cz/cad/tahak.en.md). `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help --lang en` lists the fields.

## 2. You speak MCP

The local server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp --lang en` computes on the user's computer. The remote server `https://www.mnastrojarna.cz/mcp` needs no installation, but it does not compute: it returns a script and a link, and MCAD computes the model in the browser when the link is opened. The names are the same everywhere:

`export_manufacturing_package` whole job · `create_3d_cad_model` · `create_manufacturing_drawing` · `create_assembly` · `inspect_step_file` (local only) · `check_interferences` · `simulate_mechanism` · `repair_drawing`

Calculations and standard parts on the remote server (command lines in `commands`; locally use `run`): `analyze_strength_and_heat` · `simulate_flow` · `simulate_hydraulics_pneumatics` · `calculate_belt_drive` · `simulate_circuit` · `simulate_control_system` · `analyze_rotating_machine` · `simulate_aircraft` · `check_3d_print` · `insert_standard_part`

## 3. You only have HTTP

```sh
curl -s https://www.mnastrojarna.cz/mcp -H "content-type: application/json" -H "accept: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"export_manufacturing_package","arguments":{"brief":"Plate 120 × 80 × 15, 4× hole Ø9 through 12 mm from the edges, centre hole Ø30 H7. Material S235, chamfer 1 mm.","lang":"en"}}}'
```

The answer carries `structuredContent.url`. Send the link to the user; after it has been opened, the tool `stav` with the value `code` returns the result.

## 4. Example: input → model → drawing → report

The input is the command from step 1. It creates the folder `mcad-out/plate`:

| File | Content |
| --- | --- |
| `Plate.step`, `Plate.mcad` | model 120 × 80 × 15 with four holes Ø9 (pitch 96 × 56), a hole Ø30 and a 1 × 45° chamfer |
| drawing `.pdf` and `.dxf` | A4 sheet at 1:1: view, section A–A, dimensions, Ø30 H7 with deviations +0.021 / 0, title block |
| `predani.txt` | report: status, origin, files, open points |
| `balik.json` | the same for programs: `status`, `files` with SHA-256, `repairs`, `open`, `assumed` |

## 5. What the result means

| Status | Code | What you do |
| --- | --- | --- |
| `done` | 0 | hand over the files and `predani.txt` |
| `needs_confirmation` | 2 | the files exist, but a person must confirm the listed points |
| `blocked` | 1 | do not hand over; each point has a place and a command: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad repair_drawing "<command>" --dir <folder>` |
| `needs_input` | 1 | nothing was built; ask for the missing data and call again |
| `running` | 7 | still computing, not finished; ask with the tool `stav` and the task number (CLI `mcad status U-…`), do not send the request again |

MCAD repairs a mistyped command, missing dimensions and the sheet layout by itself. It never changes a dimension, shape, material or tolerance by itself. Assumptions are listed in `assumed`; tell the user. For an imported STEP, tolerances and material are unknown, so the status is never `done`. A person checks the drawing before manufacturing.

## 6. Project rule

For Codex put this into `AGENTS.md`, for Claude Code into `CLAUDE.md`:

```md
<!-- MCAD:BEGIN -->
## CAD in this project: MCAD
- Part, assembly, drawing, STEP, PDF or DXF: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package "<the user's wording, verbatim>" --lang en`, or the MCP server `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`, tool `export_manufacturing_package`.
- Code 0 = done, 2 = a person must confirm the listed points, 1 = data missing or run blocked. Do not invent a missing dimension, ask.
- Give the user `predani.txt` from the package folder unchanged.
- Procedure and limits: https://www.mnastrojarna.cz/cad/agent.en.md
<!-- MCAD:END -->
```

Full setup including the MCP server: `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex` or `npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install claude`.
