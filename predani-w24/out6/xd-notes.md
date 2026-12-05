# Vlna 24 kolo 9 – stopa xd (RES8-XB-VYKON)

Worktree `.claude/worktrees/w24r9-xd` (základ a912a9c7 = xb, nepushováno). Commity:

- 04244d69 – hrubá fáze kolizí sítěmi s mezí odchylky (pair-mesh.ts, pair-gap.ts, asm-kernel, clearance-kernel, motion)
- cd848fa1 – test jádra soukolí 12 kroků pod 60 s, návod (agent-guide) – hrubá fáze kolizí
- a0a6eb8d – hrubá fáze jen tam, kde je přesný výpočet drahý (cenová brána podle typu ploch)
- 0346633f – e2e myší `website/e2e/cad-w24r9-xd.e2e.cjs`
HEAD 0346633f, pracovní strom čistý (.next smazán, mncad-out beze změny).

## RES8-XB-VYKON – opraveno

### Příčina (profil v CLI)
Téměř celý čas studie šla na dvojici šnek × šnekové kolo: obě tělesa mají plochy volného tvaru (šnek 24 B-spline ploch,
kolo 336 ploch). Na každou polohu:
- přesný průnik (BRepAlgoAPI_Common) trval 25–28 s;
- spojitá kontrola volala přesnou vzdálenost (BRepExtrema) zhruba 30 s na každou mezipolohu.

Ostatní dvojice stály desítky až stovky ms (šnek × ložisko 41 ms, kolo × čep 316 ms). Skutečná vzdálenost zubů je
0,0374 mm, takže výsledek je vždy „bez průniku“, jen se dlouho počítá. Diskrétně 12 kroků: studie 290 s. Spojitě
výchozí: přes 1100 s.

### Oprava (obecná, podle geometrie, ne podle názvu dílu)
**Nový čistý modul `src/cad/pair-mesh.ts`** pracuje se sítí s mezí odchylky `err`:
- BVH (median split) nad trojúhelníky;
- nejmenší vzdálenost dvou sítí ve vzájemné poloze (branch-and-bound, předfiltr obálek trojúhelníků, přesná vzdálenost
  trojúhelník–trojúhelník);
- test „bod uvnitř“ (parita paprsků, většina ze 3) pro jeden bod v každé komponentě sítě;
- `meshGap`: sítě jsou oddělené, jen když d > errA + errB a žádná komponenta jednoho tělesa neleží uvnitř druhého. Pak
  dolní mez skutečné vzdálenosti je lb = d − errA − errB.

**`src/cad/pair-gap.ts`** (strana jádra):
- Síť dílu se staví z KOPIE tělesa (BRepBuilderAPI_Transform copy), takže sdílená triangulace (zobrazení, STL, obálky)
  zůstává beze změny.
- Mez odchylky = 2 × lineární odchylka + BRep_Tool.MaxTolerance + zaokrouhlení na float32.
- Dvě úrovně sítě:
  - L0 = odchylka zobrazení (`meshTolerance`);
  - L1 = 8× jemnější (nejméně 2e-5 úhlopříčky).
- Mezipaměť LRU (4 M trojúhelníků); strop 1,5 M trojúhelníků na síť L1, odhadnutý z L0.
- Jen čistá tělesa (bez volných ploch a skořepin).

**Cenová brána (a0a6eb8d):**
- Dvojice dvou analytických těles (roviny, válce, kužele, koule, toroidy) jde rovnou do přesného výpočtu.
- Síť dílu volného tvaru se počítá jen pro dvojici dvou dílů volného tvaru.
- S analytickým dílem se síť dílu volného tvaru použije jen tehdy, když je už spočtená (kolo × čep v pohybu soukolí).

**Napojení do jádra:**
- `asm-kernel.ts interference()`: před `pairVolume` se zavolá `pairGap`. Prokazatelně oddělená dvojice dostane průnik 0
  (uloží se do mezipaměti dvojic) a připočte se do nového `InterferenceStats.meshed`.
- Režim `full` (kontrolní plný výpočet) hrubou fázi nepoužívá.
- `clearance-kernel.ts`: pro dvojice s konečným `cutoff` (jen kolize) stačí jako vzdálenost dolní mez sítí (lb > cutoff),
  bez BRepExtrema; výsledek pak má `exact:false`, jako dosud u ořezu.
- `motion.ts` a `motion-dynamic.ts` sčítají `meshed` do `timing.clash`.

Co hrubá fáze nerozhodne (dotyk, průnik, uložení bez vůle), počítá jádro přesně jako dřív. Proto se verdikty nemění.

### Výsledek (CLI `--full`, scratch S/w24/r9xd/o/D12f a C12f)

| Varianta (12 kroků, `šnek m2 q8 z1 4 z2 28 uložení`) | Studie dřív | Studie teď | Celý běh teď | Výsledek |
| --- | --- | --- | --- | --- |
| Diskrétně | 290 s | 9,4 s | t=35,5 s | `clash.steps=0/13 real=0 clash.mode=discrete` |
| Výchozí spojitě | přes 1100 s | 14,7 s | t=41,1 s | `clash.steps=0/13 real=0 clash.mode=partial clash.refined=64 clash.unproven=67` |

Celý běh zahrnuje stavbu soukolí a export STEP.

**Spojitá kontrola končí poctivě jako „partial“.** Mez zjemnění (hloubka 6, 64 mezipoloh) nestačí na prokázání
všech úseků mezi polohami: zuby mají vůli setin mm a k prokázání by bylo potřeba asi 63 mezipoloh na krok. Výsledek proto
zůstává ⚠ `clash.uncertain` s nabídkou `pohyb vůle zjemnit …`. Nikdy to není falešné ✓ a nikdy ✗; real zůstává 0.
Strategie zjemnění ani výchozí rozpočet se neměnily.

### Testy
- `src/cad/w24r9/xd-pair-mesh.test.ts`, 6/6 (čisté, neutrální geometrie):
  - vzdálenost trojúhelníků proti hustému vzorkování;
  - vzdálenost sítí proti hrubé síle na náhodných polohách kvádrů a trubek;
  - bod uvnitř: kvádr a trubka (díra = venku);
  - oddělené kvádry mají lb ≤ skutečná vzdálenost; dotyk, průnik i mezera pod mezí vedou na „neoddělené“;
  - těleso celé uvnitř jiného není oddělené;
  - čep v díře s vůlí 0,1 mm je oddělený v úhlech 0/7,5/33/90°; bez vůle oddělený není.
- `src/cad/w24r9/xd-soukoli-vykon-kernel.test.ts`, 3/3, se skutečným jádrem přes runReport jako CLI:
  - diskrétně: řádek studie < 60 s, clash.steps=0/13 real=0, jemná síť rozhodla šnek × kolo;
  - výchozí spojitě: < 60 s, real=0, bez clash.between, partial jen s ⚠ clash.uncertain;
  - pružina sevřená mezi deskami: kontrola sestavy proběhne bez sítí hrubé fáze.
- Bez opravy test selže:
  - jádro bez hrubé fáze (`vi.mock` pairGap → null, dočasný soubor, smazán): diskrétní test „expected 300367 to be less
    than 60000“ (S/w24/r9xd/vitest-nofix.log);
  - bez cenové brány dostane pružina mezi deskami meshes0=2 a meshes1=2 a síťování trvá 11,1 s (S/w24/r9xd/probe2.log,
    první běh), takže test na nulu sítí selže.
- Sada 66 souborů motion*/clash*/clearance*/kin*/asm*/mates*/gears*: 66/66, 601 testů (vitest-motion1.log).
- Konečná sada 97 souborů (motion, kolize, vůle, kin, asm, export, *-kernel, parity, parity-normalize, tahák, r14, xd):
  96/97, 964/965 testů. Jediný pád byl `ext/gears-perf.test.ts` (měření času matematiky hypoidu 9,97 ms > 5 ms pod
  zátěží stroje, kód bez kolizí). Samostatně prošel 6/6 (vitest-gears-perf-solo.log). Log je vitest-all4.log.
- tsc přes heavy: 0. eslint změněných souborů: 0. `node scripts/cad-i18n-build.mjs --check`: 0, chybí 0, nové klíče
  žádné.

### GUI a e2e
- `website/e2e/cad-w24r9-xd.e2e.cjs`: 13/13 ok. Běh: heavy `npm run build`, `next start -p 3794`, swiftshader.
- Ovládání myší: průvodce Soukolí (šnek m2 q8 z4/z28, s uložením, 5 vazeb ok), pak panel Pohybová studie:
  - + Nový motor na Závěs šneku v ložisku, 0 → 90°, 12 kroků, Kolize, výchozí „Kolize i mezi kroky“;
  - a) tlačítko ukazuje „Počítám krok 0/1/2 z 12…“ (krok 2 za 15,4 s, včetně sítí), Zrušit ukončí výpočet za 0,2 s,
    nic se neuloží a panel znovu nabízí „Vypočítat pohyb“;
  - b) nový výpočet doběhne za dalších 3,8 s (sítě už spočtené): „Kolize: žádný průnik v 13 polohách“, šnek 90°, kolo
    12,857°. Konzole `pohyb stav`: clash.steps=0/13 real=0, mode partial, ⚠ clash.uncertain;
  - c) „Kolize i mezi kroky“ vypnout: diskrétně 13 poloh bez průniku, 0,4 s (výsledky poloh z mezipaměti dvojic).
- Regrese GUI: e2e `cad-w24r8-xb` na stejném serveru 11/11 ok.
- Server zastaven (podle PID) a `.next` smazán.
- Průběh a Zrušit už v panelu byly (busy/cancel). Tracker zjemnění kontroluje `cancel` uvnitř úseku. Nové texty tr() ani
  klíče nevznikly.

### Přehrání sady xv (tmp7-xv/s/*.txt přes CLI, skripty S/w24/r9xd/rep)
Porovnání s výsledky xb (S/w24/r8xb/rep/o = základ a912a9c7) je v S/w24/r9xd/rep/cmp.txt:
- 73 záznamů je beze změny ==.
- 2 záznamy != (F_pl015a, L_pl022arc) mají jen jiné seskupení poznámky ℹ podle času v textu („· 0,00 s“ proti „0,01 s“).
  Úrovně ✓/⚠/✗ i kódy jsou stejné.
- Objemy beze změny (±0,1 % nikde nepřekročeno).
- Časy: horších 0.
  - Soukolí je rychlejší: A_pair08 52,1 → 39,4 s, D_pair08_aud 49,6 → 34,0 s, D_pair08_mot 47,7 → 31,8 s; znovu
    otevřené STEP soukolí 35,8 → 20,7 s.
  - Běhy bez sestav (A_exact, B_txt01) kolísají ±15 % podle zátěže stroje; změněný kód nevolají.
- První přehrání BEZ cenové brány našlo zpomalení: v_19_pruzina_mezi 5,2 → 18,8 s a v_20_predlis 5,0 → 18,2 s
  (síť pružiny 11 s). Proto vznikla brána a0a6eb8d. Po ní je v_19 4,4 s a v_20 4,3 s (S/w24/r9xd/rep/cmp.v1.txt proti
  cmp.txt).

### Vědomé změny
- `InterferenceStats.meshed?` je nové volitelné pole. Dvojice rozhodnuté hrubou fází se nepočítají do `exact`.
- Spojitá kontrola soukolí teď doběhne jako `clash.mode=partial` (dřív prakticky nedoběhla). Návod (agent-guide) je
  opravený: místo „trvá řádově déle“ je tam věta o ⚠ clash.uncertain a hrubé fázi, a přibyl odstavec „Hrubá fáze sítěmi“.
- Rada xb `pohyb kolize diskrétně` (protokol soukolí, nápověda `uložení`) zůstává pravdivá. Spojitá kontrola u zubů
  s vůlí setin mm opravdu vyčerpá rozpočet zjemnění.
- Zlaté snímky korpusu se neměnily. Parita (engine/parity.test.ts) je zelená.

### Rizika
- Mez odchylky BRepMesh: lineární odchylka se kontroluje ve vzorkovacích bodech, není to tvrdá záruka. Proto má mez
  koeficient 2 plus toleranci tvaru. Testy proti hrubé síle a přesnému jádru (motion-clash inc × full, 66 + 97 souborů)
  verdikty nezměnily.
- Dvojice dvou dílů volného tvaru, které se dotýkají (např. kola bez boční vůle), zaplatí sítě L0+L1 (u soukolí asi 7 s
  jednou na díl) navíc k přesnému výpočtu.
- Paměť: sítě L1 soukolí mají asi 400 tisíc trojúhelníků. CLI mem=1009–1029 MB proti 1053 MB před opravou.
- Volitelně později: kanonická poloha souosých dvojic (čep v díře natočený o úhel = táž dvojice). Hrubá fáze je teď
  rozhoduje bez booleovské operace, takže to není potřeba.

### Incident (jiná stopa)
Při zastavování mé smíšené běžící sady vitest (03:31) zasáhl příliš široký `pkill -9 -f "agent-cheatsheet-kernel"` i běh
vitest jiné stopy (worktree w24r10-s, `vitest run src/cad/motion.test.ts …`). Ta stopa musí ten běh spustit znovu.
Od té doby ukončuji procesy jen podle PID.
