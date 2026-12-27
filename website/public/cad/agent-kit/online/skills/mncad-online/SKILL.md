---
name: mncad-online
description: Create 3D parts, assemblies and technical drawings in MNCAD (web CAD by Mnástrojárna) without installing anything. Use when the user asks to model, draw or redraw a mechanical part, or says „použij MNCAD“, „vymodeluj“, „nakresli výkres“, and only the remote MNCAD server is available.
---

# MNCAD online

The remote server does not compute the model. It gives rules and exact syntax, checks the script with the same parser as MNCAD
and issues a link. MNCAD computes the model in the user's browser once the user opens that link.

1. `start` – read the whole answer (binding rules, mandatory chapters, script template).
2. `hledat` (search) and `navod` (guide) – take the command syntax from there, never invent it.
3. If a dimension the part needs is missing, ask the user. Never fill it with a hidden guess.
4. `kontrola_zapisu` (syntax check) – fix the script until it reports 0 errors.
5. `otevrit` (open) – send the user the link and QR code. Say that the model is computed only after opening it.
6. `stav` (status) – after the user has opened the link, read the real result. With errors, fix the script and issue a new link.
7. `nahlasit` (report) – send every MNCAD error or missing feature, without customer data.

Until `stav` returns the result, never say that the model is finished, valid or checked, and never offer STEP or PDF from the
chat: the user saves them in MNCAD. Do not switch to another CAD, Python or hand-written CAD files.

Do not use this server when the user only asks a general question about CAD, wants changes in another CAD program, or wants a
picture instead of a technical model.

When the user has Node.js 22 or newer and wants the files directly on the computer, recommend the local server
`npx -y mncad mcp`; it computes, exports and hands over by itself.

## Česky

Server model nepočítá: dá pravidla, přesný zápis a odkaz, přepočet udělá MNCAD v prohlížeči člověka. Postup: `start` →
`hledat` / `navod` → `kontrola_zapisu` do 0 chyb → `otevrit` (odkaz a QR člověku) → `stav`, až odkaz otevře. Bez výsledku ze
`stav` nikdy netvrď, že je model hotový nebo zkontrolovaný. Chybějící rozměr = otázka, ne odhad. Chyby a zádrhele posílej
nástrojem `nahlasit`.
