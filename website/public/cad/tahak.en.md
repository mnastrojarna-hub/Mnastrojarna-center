# Cheat sheet for AI agents – Mnástrojárna CAD

Rules (start: job start model "name"): https://www.mnastrojarna.cz/cad/rezim-pro-agenty.en.md · guide: https://www.mnastrojarna.cz/cad/schema-pro-ai.md · `help search tabs` · `feature help hole`
CLI: `mncad run script.txt --out out` (`--strict`, `--formats step,pdf`, `--json`, `--timeout 300`, `--max-mem 2048`) · in a browser `await window.mncad.run(text)`
Log MNCAD/1: ✗ error · ⚠ warning · ℹ note · = listing · D document · F file · O link. mm and °, Z up, `#` comment, lines and JSON can be mixed.
Run the commands as one script. “Elsewhere:” marks independent examples.

## Documents and tabs
`new part "Plate"` · `new assembly "Tool"` · `tabs` · `tab "Plate"` (the next lines belong to it) – every part is a tab; an assembly inserts open tabs only (inserting again = another instance). Elsewhere: `close tab`
Large assembly: every part as a block `new part "…"`, then in the assembly tab `insert "…" at 100 0 0` for each instance.

## Part (tab “Plate”)
`box 100 60 12` · `sketch XY: rect 30 18 corner 60 36` · `constraint fixed e1.c0` · `dim length e1.s0 30` → `extrude 4 cut`
`fillet 2 edges vertical` · `chamfer 1 edges top` · `material 1.2379` · `variable t = 12` · edits: `edit "Fillet 1" radius=3` · `suppress "Chamfer 1"` · `delete last`
Elsewhere: `cylinder 20 30 at 50 30 12` · `sketch XZ: rect 10 30 corner 0 0` → `revolve 360 axis Z` · `pattern circular 6 axis Z at 50 30 0` · `mirror YZ` · `library M8x30` · `spring compression d 2 De 20 L0 50 n 8` · `undo` (between runs only – undoes a whole run) · body: rotate by 90 around X

## Holes and threads
`hole 21 depth 8 flat bottom at 25 30` · `hole 9 through at 50 10` · `hole thread M8 depth 10 at 50 50` · `hole 6.8 through at 10 10 counterbore 11 6.5` · `pattern 2 spacing 80 direction X` · `hole 16.5 through at 75 20` · `thread M18x1.5 length 12 at 75 20 12 internal`
Part check: `status` · `sketch status` · `measure body` · `measure holes` · `check step`

## Assembly (tab “Tool”)
`new part "Pin"` · `cylinder 20 30` · `material 1.0503` · `tab "Tool"` · `insert "Plate" at 0 0 0 fixed as "D1"` · `insert "Pin" at 25 30 40` · `assembly component #2 alias "K48" number "MN-2"` · `assembly component "D1" number "MN-1"` · `assembly` (components, count) · `assembly faces "K48"`
`assembly mate concentric "K48" Ø20 "D1" Ø21` · `assembly mate distance "K48" -Z "D1" top value 20` · `assembly mates` · `clash` · `bom` · `check assembly`. Elsewhere: `assembly mate contact "K48" -Z "D1" top` · `assembly weld "K48" "D1" a3` (weld symbol)

## Springs and motion
`assembly spring new d 2 De 20 L0 35 n 6 between "D1" Ø21 "K48" bottom` (“all holes” at the end = into every hole of the pattern) · `assembly springs`
`motion motor linear mate 2 20..12 step 4 collisions` (mate 2 = Distance; no motor on a Contact mate) · `motion status` · `motion dynamics time 0.1 gravity -Z` · `motion mass "K48" 2.5` · `motion kinematics`
Bolt into a hole only after the dynamics (a free part would fall under gravity): `assembly bolt "D1" Ø9`. Elsewhere: `motion motor rotary "K48" 0..360 step 5`

## Drawing (part tab)
`tab "Plate"` · `drawing A3 scale 1:1 views front,top,iso` · `drawing section XZ offset -30` (plane Y = 30; without the offset it lies on the face) · `dimension smart functional 100` · `drawing tolerance 100 ±0.05` · `drawing tolerance Ø21 H7`
`drawing autodimension` (else export ✗) · `drawing titleblock template=iso7200` · `drawing general ISO 2768-mK` (+ roughness, edges: else export ✗) · `drawing titleblock hardness="58 HRC" roughness="Ra 3.2"` (data in the title block, ≤ 5 short lines above it, revision = change, face notes as leaders) · `drawing sheet new "Detail"` · `dimension none` · `drawing detail front at 25 8 radius 6` · `drawing dim vertical view detail A 25 4 25 12` · `drawing status all` (duplicates ⚠, overlaps) · `drawing recompute` (after a model change) · `drawing export pdf all` · `drawing verify output` (file read back; READY only without ✗ and open points, else WORKING + list). Elsewhere (assembly drawing): `drawing bom yes`

## Outputs and links
`save` · `export step` · `export script` · `share` · `link` (address again; ⚠ share.stale → share again) · CLI `--formats step,pdf,dxf`, `--share`, `--live` (join a live session). Elsewhere (storage): `share days 30` · `export step link`

## 2D drawing
`2d new "Profile"` · `2d line 0,0 100,0 @0,50` · `2d circle 50,25 20` · `2d export dwg`

## Check against a reference
Elsewhere (CLI --files): `compare "ref.step"` · R12 `reference "c.dwg"` · `reference inventory` · `reference control drawing` · `reference item P3 dim a5` · `reference protocol` · `drawing drawings 1`

## Strict mode and help
`strict` (every ⚠ stops the run) · `strict off` · `help search spring between parts` · `help search drawing rules` (R8–R22) · `help cheatsheet` · `help search trim` · `settings list` · `analyze hide` · `issue "…"` (friction; MNCAD reports ✗ ⚠ itself)
