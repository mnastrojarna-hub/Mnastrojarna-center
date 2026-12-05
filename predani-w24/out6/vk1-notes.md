# Vlna 24, kolo 6 – stopa vk1 (obejití textem kóty a tolerancí)

Worktree `/home/user/Mnastrojarna-center/.claude/worktrees/w24r6-vk1` (od 4e4ec154), commity „Vlna 24 kolo 6 (vk1): …“.

## Co se změnilo (společné jádro – text, CLI, HTTP, JSON dokument, window.mncad i GUI jdou přes ně)

- `website/src/cad/dim-complete.ts` (R4O1-1): `checkSheet` dělí kóty listu funkcí `splitAux` na určující a pomocné
  (`isAuxDim` – závorka ISO 129-1, i `prefix "("` + `suffix ")"` z JSON). Velikosti, úhly, Ø, sražení a celkové rozměry
  páruje jen s určujícími kótami (`matchReq`, `brepMatch`, `coaxPcdMatch`). Z textů pro párování hodnotou se odebere
  text pomocné kóty Ø/R a texty úhlových kót („60°“ se jinak četl jako délka 60). Nesplněná položka s pomocnou kótou
  dostane vysvětlení „na listu jen pomocná kóta (120) (a7) – … odeberte závorku (výkres upravit a7 pomocná=ne)“
  (`auxOnly`; úhly i doplňky 90°/180° a u kužele sklon k ose). Rozměr, jehož konce spojuje řetěz určujících kót, je
  splněný („určeno řetězem kót“) – ISO 129-1 praxe (celková / nejdelší článek v závorce) dál projde. Konce = interval
  položky, a když ho položka nemá (délka válce z historie rotace), konce samotné pomocné kóty.
  `DimReq` má nové volitelné pole `anns` (id anotací, které položku splnily) – pro R9c ⌖ po skupinách.
- `website/src/cad/dim-tol.ts` (R4O1-2, R4O1-3): `shopReading` čte doplněk kóty „jako dílna“: NFKC (horní / dolní indexy,
  plnošířkové), číslice libovolného písma `\p{Nd}`, oddělovače podobné čárce (˒ ‚ ، ٫ …) a písmena zaměnitelná s číslicí
  v číselném kontextu (O o О о Ο ο → 0, l I І ı → 1, З з → 3, б → 6). `dimAffixes` (R9b tolerance textem) i
  `dimTextOverrides` (R13 přepis) používají toto čtení. Výstup listu se nemění – jen detekce.
- `website/src/cad/drawing-outcheck.ts` (R4O1-4): zpětné čtení PDF porovná i vykreslitelnost – znak, který vložené písmo
  nemá a není kreslený čarami (GLYPH_POLYS), je chyba „znaky, které vložené písmo nemá – … ⚠ místo zapsaného textu“
  (agent ✗ `drawing.output-mismatch`, export odmítnut; člověk hláška u exportu „✗ soubor neodpovídá listu“).
- `website/src/cad/drawing-tolrules.ts`:
  - R4O1-8: polohová tolerance ⌖ se počítá jen pro skupinu děr, ke které je připojená (rámeček na kótě / popisu skupiny,
    odkaz na její díru, nebo bod na díře v axiálním pohledu) – `posFramedAnns`, `onHoleOf`; dřív stačil jakýkoli rámeček
    na listu. Za toleranci kóty polohy se bere jen skutečná tolerance (`parseDimTol`), ne libovolná přípona.
  - R4O1-9: úroveň zůstává ⚠ u děr s uložením (kolíky, pouzdra – PRACOVNÍ) a ℹ u závitových / průchozích vzorů; hláška
    teď nese odůvodnění. Opraven plán (CAD-PLAN-VLNA-24.md ř. 84) a návod (agent-guide R9c + tabulka kódů).
    Odůvodnění: šroub M8 v průchozí díře Ø9 má vůli ±0,5, ISO 2768-m dává ±0,3 do 120 mm – obecná tolerance obvykle
    stačí; tvrdé ⚠ by z každé desky se šrouby udělalo PRACOVNÍ (falešná práce pro konstruktéra).
  - VER4-vr-OPP1-6: R10 nově ⚠ `drawing.fit-nonstandard` „hrubá tolerance na lícovaném průměru“ (pásmo nad IT9 na Ø
    lícovaném z geometrie – čep / díra s drážkou pro pero) s návrhem `k6` / `H7`; R9c c) bere Ø s drážkou za lícovaný
    jen s kódem uložení nebo číselným pásmem ≤ IT9 – jinak ✗.
- Návod pro AI (`agent-guide.ts` → `public/cad/schema-pro-ai.md`), plán, i18n `47-w24r6-vk1.tsv` (EN/DE, 8 klíčů).

## Záměrné změny chování (pro integrátora)

- Hláška R9c rozteče má nový klíč (konec „… ⌖ na kótě / popisu té skupiny (výkres značka tolerance poloha 0,1 na aN)“ +
  odůvodnění v závorce). Starý klíč zůstal v překladech nespárovaný (i18n --check: chybí 0, nespárováno +1).
- Zlaté snímky korpusu: `18-drawing-part.txt` (1 řádek) a `79-dims-complete.txt` (3 řádky) – jen text hlášky R9c ℹ.
- `engine/dims-depth-w24int.test.ts` (tupý svar V): dokótovat teď převede pomocné „(10)“, „(100)“ už jako položky
  velikosti (dřív jako polohy) – výsledek (úplné, bez duplicit) je stejný; upraven jen regex popisu.
- List, kde je velikost / úhel / celkový rozměr jen v závorce a řetěz ji neurčuje, je nově ✗ dims-incomplete (agent:
  export odmítnut). Listy s ISO 129-1 řetězem (celková / článek v závorce) dál projdou.
- R19: list s poznámkou / textem se znakem mimo písmo (`０`, `٠`, `⌖` v textu poznámky, `→` …) je nově ✗ u agenta. Znaky
  GD&T v rámečku se kreslí čarami a nevadí.
- Čtení doplňku: přípona „O“ / „l“ / „З“ / „٠“ / „⁰“ / „０“ u čísla je nově přepis hodnoty (R13 ✗), indexy „⁺⁰˒²/₋₀˒₁“ a
  „±O,l“ tolerance textem (R9b ✗). Bílá listina (TYP, Ø, M, ×1,5-6g, „4× “, „×45°“, závorky) bez nálezu.

## Testy

- `website/src/cad/w24r6/vk1-text.test.ts` (21 testů, čisté funkce: shopReading, dimAffixes, dimTextOverrides).
- `website/src/cad/engine/drawing-rules-w24r6vk1.test.ts` (10 testů, engine + jádro in-process, i cesta JSON dokumentu):
  bez opravy (zdroje z 4e4ec154) padá 9 z 10 – desátý (řetěz s pomocnou celkovou kótou projde) hlídá, že oprava
  nepřitvrdila na ISO 129-1.
- Dotčené testy (50 souborů vybraných grepem podle kódů / funkcí, 896 testů zelených, 3 přeskočené) včetně parity korpusu
  (`engine/parity.test.ts`) – zelené po úpravě dvou zlatých snímků a jednoho regexu (viz výše).
- e2e `website/e2e/cad-w24r6-vk1.e2e.cjs` – 21/21 ok (heavy `npm run build` → `next start -p 3781` → skript → stop,
  `.next` smazán): window.mncad (agent) + GUI panel Kontrola kót („Doplnit“) + GUI export PDF (hláška znaků bez glyfu).
- tsc (heavy) OK, eslint na změněné soubory OK, `node scripts/cad-i18n-build.mjs --check` – chybí 0 (en/de).
- HTTP `mncad serve` (místní port 3791, vlastní token ve scratchpadu): POST /run J-PT20, J-P1b, J-PT18 → `"ok": false`
  (dims-incomplete / dim-tol-unstructured); dřív `"ok": true`, HOTOVO.

## Ověření reprodukcí (CLI s --out do scratchpadu)

P1, P1b, A11, W6, C2, J-P1b → ✗ dims-incomplete „na listu jen pomocná kóta …“, exit 1. PT10, PT16, PT18, PT22, J-PT18 →
✗ R9b + R13; PT13, PT15, PT17, PT19, PT20, PT21, J-PT20 → ✗ R13; PT13 + N1 (poznámka „０“) → ✗ output-mismatch.
G1/G2 → ⚠ R9c, PRACOVNÍ; G3/G4/G5 (⌖ na a5 / a4 / na díře) → HOTOVO. b01 → ℹ s odůvodněním, HOTOVO.
x-opp1-6b/c → ⚠ R10 hrubá + ✗ R9c, export odmítnut; x-opp1-6d (k6) → bez nálezu; x-reg15 (Ø12 ±0,02) dál ⚠ R10.
