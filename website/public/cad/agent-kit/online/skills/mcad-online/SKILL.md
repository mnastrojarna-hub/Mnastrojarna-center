---
name: mcad-online
description: Create 3D parts, assemblies and technical drawings in MCAD (web CAD by Mnástrojárna) without installing anything. Use when the user asks to model, draw or redraw a mechanical part, or says „použij MCAD“, „vymodeluj“, „nakresli výkres“, and only the remote MCAD server is available.
---

# MCAD online

The remote server does not compute the model. It gives rules and exact syntax, checks the script with the same parser as MCAD
and issues a link. MCAD computes the model in the user's browser once the user opens that link.

## Shortest way: one call by result

- `export_manufacturing_package` – part and drawing for production. Put the user's words into `brief` verbatim and the shape into
  `part` (mm), or several parts into `parts`. `brief` alone is enough for a plate, flange, stepped shaft, tube or sheet-metal angle.
- `create_3d_cad_model` (no drawing), `create_manufacturing_drawing`, `create_assembly` (with a bill of materials).
- `check_interferences` (from `parts` with dimensions), `simulate_mechanism`, `repair_drawing` – take `code` = an earlier link, or `script`.
- Calculations and library: `analyze_strength_and_heat`, `simulate_flow`, `simulate_hydraulics_pneumatics`, `calculate_belt_drive`, `simulate_circuit`,
  `simulate_control_system`, `analyze_rotating_machine`, `simulate_aircraft`, `check_3d_print`, `insert_standard_part`.
  Put MCAD command lines into `commands`; the field shows working examples. Strength, heat, flow around a part and printing also need the
  part: `script` or `code`.

They return the script and the link. `needs_input` lists the missing data: ask the user, complete it and call again. Tell the
user the assumptions listed in the answer. Then continue with step 6 (`stav`).

## Other shapes: step by step

1. `start` – read the whole answer (binding rules, mandatory chapters, script template).
2. `hledat` (search) and `navod` (guide) – take the command syntax from there, never invent it.
3. If a dimension the part needs is missing, ask the user. Never fill it with a hidden guess.
4. `kontrola_zapisu` (syntax check) – fix the script until it reports 0 errors.
5. `otevrit` (open) – send the user the link and QR code. Say that the model is computed only after opening it.
6. `stav` (status) – after the user has opened the link, read the real result. With errors, fix the script and issue a new link.
7. `nahlasit` (report) – when MCAD itself fails or lacks something; technical description only, no user data.

Until `stav` returns the result, never say that the model is finished, valid or checked, and never offer STEP or PDF from the
chat: the user saves them in MCAD. If MCAD cannot do something, say so; a hand-written CAD file is not a substitute.
For 3D printing say STL or 3MF in `brief`.

## Passing on results

- Read the whole log, not only the last line. Every message names the place (coordinates, part, dimension), the likely cause and the
  command that fixes it: quote it, apply it with a new script, do not guess.
- A calculation states `err` (uncertainty), `range` and `open` (what it does not assess, for example fatigue or buckling). Tell the
  user all three. `state=outside` or `unverified` is never a confirmed result.
- A simplified library or belt shape carries a note. It is for layout, not for manufacture.
- If the log says a wheel was rotated to fit a belt or chain, tell the user; `držet fáze` / `keep phase` leaves the wheels as they are.

Do not use this server when the user only asks a general question about CAD, wants changes in another CAD program, or wants a
picture instead of a technical model.

When the user has Node.js 22 or newer and wants the files directly on the computer, recommend the local server
`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp`; it computes, exports and hands over by itself.

## Česky

Server model nepočítá: dá pravidla, přesný zápis a odkaz, přepočet udělá MCAD v prohlížeči člověka. Nejkratší cesta: `export_manufacturing_package` (slova
uživatele do `brief`, tvar do `part` v mm) vrátí rovnou skript a odkaz; `needs_input` = zeptej se člověka na chybějící údaj.
Výpočty (pevnost, proudění, hydraulika, obvody, regulace, stroje, let, 3D tisk) a normálie mají vlastní nástroje s polem `commands`.
Pro ostatní tvary: `start` →
`hledat` / `navod` → `kontrola_zapisu` do 0 chyb → `otevrit` (odkaz a QR člověku) → `stav`, až odkaz otevře. Bez výsledku ze
`stav` nikdy netvrď, že je model hotový nebo zkontrolovaný. Chybějící rozměr = otázka, ne odhad. Chyby a zádrhele posílej
nástrojem `nahlasit`.
