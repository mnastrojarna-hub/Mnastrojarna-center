# Zbytky po kole 6 (k dořešení v dalším kole)

## **RES6-R4O2-2** (tc1)
Stopa tc1 uzavřela R4O2-2 jako opraveno, ale v poznámkách přiznává zbytek: při přehrání skriptu na nový list se dál použije pojmenovaná výchozí šablona hlavičky čtenáře (titleTemplateDefault) – skript ji nenese ani neneutralizuje. Kritérium: export skriptu přehraje u čtenáře s jiným Nastavením TÝŽ list a týž verdikt (šablona hlavičky včetně). Podrobnosti: S/w24/out6/tc1-notes.md.

## **RES-INT3-B29** (integrace 3, e2e cad-w24r2-s)
Tečný oblouk z konce úsečky, který leží v počátku, nevznikne (e2e website/e2e/cad-w24r2-s.e2e.cjs, krok B29). Padá stejně i na základu 4e4ec154 (log S/w24/out4/int3-e2e/cad-w24r2-s-BASE-4e4ec154.log) – regrese z kola 4, pravděpodobně změny skicáře / podkladu ve stopě a2 (33015596, SK-BG) nebo a. Oprav příčinu, e2e B29 zelené.

## **RES-INT3-U32** (integrace 3, e2e cad-w24r2-s)
Po kalibraci podkladu zůstane pole vzdálenosti prázdné (NaN) (e2e cad-w24r2-s, krok U32). Padá i na 4e4ec154 – regrese z kola 4 (podklad skici SK-BG v a2). Oprav příčinu, e2e U32 zelené.

## **RES6-VD2-KAPSA** (nález stopy vd2, R8 falešná zelená, už na 4e4ec154)
R8 nepožaduje šířku a délku obdélníkové kapsy (skica `obdélník 50 30` + `vysunout … odebrat`): položka skpos má at [lo, hi, střed] a histAt pak v brepRequirements přeskočí roviny stěn kapsy (obě stěny leží v `at` položky skpos). List bez šířky a délky kapsy tak projde. Podrobnosti S/w24/out6/vd2-notes.md (oddíl „Nález mimo řádky“). Kritérium: kapsa (obdélník, drážka, ovál, obecný profil) má položky R8 pro své velikosti (šířka, délka, hloubka, R rohů) i polohu; dokótovat je doplní; list bez nich ✗.

# Zbytky po ověření domény x (xv, 5. 12.) – kolo 8

Zdroj: S/w24/out6/xv.json a xv-result.json (12/12 splněno; zbytky v summary a u řádků TG2-PRESNA-KONTROLA, PL-022, PAIR-08, 19_pruzina_mezi). Vstupy přehrávače: S/w24/tmp7-xv/s/*.txt (M_tv034, N_spring, O_tv034strict, L_pl022arc, D_pair08_mot), výstupy S/w24/tmp7-xv/o.

## **RES7-XV-TV034** (x4a)
Průnik těles TV-034 (QA3_PRUNIK_DVOU_TELES_NEPLATNY.mncad, model přesně platný, V 11,946) → export STEP ✗ out.reload-invalid, po znovuotevření 3/7 vadných [F5–F7 kulové plochy]. Kritérium: platný model → STEP ✓ věrná kopie, po znovuotevření 0 vadných a týž objem.

## **RES7-XV-KUZEL** (x4a)
kužel 20 5 30 + zaoblit 2 → export ✗ reload-invalid 1/5 ↔ 1/5. Totéž kritérium. Zkušební „poctivý ✗“ v testech brány nahradit synteticky poškozeným STEP / modelem, ne skutečným dílem.

## **RES7-XV-PRUZINA** (x4b)
pružina tlačná d 2 De 20 L0 50 n 8 → 2/9; d 2 De 16 L0 38 n 6 → 1/9; sestavy 85_dyn_vedena / R_KVAZI (QA106 + Pružina 2×20×50) → 2/18 [F10, F16]. Kritérium jako výše (pružina samostatně i v sestavě, tlačná i tažná).

## **RES7-XV-PL022-OBLOUK** (x4b)
QA3_PRODLOUZENI_HRANOU_G2.mncad: prodloužit plochu E16 10 G2 (i G1) přes 90° oblouk R10 oříznuté volné rovinné plochy → prvek hlásí ✓ „těleso platné“, kontrola přesně NEPLATNÉ 1/9 [F8 nový B-spline pás 235,619 mm²], export ⚠ geom.exact-invalid. Kritérium: pás přesně platný (nebo prvek hlásí týž verdikt jako kontrola přesně – jeden verdikt); preferovaně platná geometrie.

## **RES7-XV-PAIR08-POHYB** (x4b)
Pohybovou kolizi šnekového soukolí (PAIR-08) textem ověřit nelze: pohyb motor rotační → ✗ „šnek nemá vazbu závěs“. Kritérium: textová cesta ke spuštění pohybu soukolí šnek–kolo (průvodce soukolí vloží závěsy, nebo hláška řekne přesný příkaz) a kolize během pohybu 0 (nad 0,001 mm³); totéž myší (e2e).

# Zbytky po integraci 4 a z8 (5. 12.) – kolo 8, stopa k9

## **RES-INT4-SEDLO** (e2e cad-drawing-springs „deska se sedlem + řez bez chyby“)
Padá už na 47fffc9e. R8 díl s tělesem pružiny přesahujícím desku: Chytré kóty dají výšku desky do závorky (boxDims bere „první těleso“) a obálka R8 počítá s pružinou → chybí polohy F6 Z60 / F11 Z45 a (60) je jen pomocná kóta. Podrobnosti S/w24/out6/int4-notes.md (b, „Předáno dál“). Kritérium: e2e celý zelený; R8 a Chytré kóty berou obálku dílu bez tělesa pružiny (rozměry pružiny nese tabulka); nález vk1 o pomocné kótě zůstává pravdivý tam, kde opravdu platí.

## **RES-INT4-OSAZENI** (kvádr na kvádru, „Deska s osazením“)
Chytré kóty nedají polohu přidaného kvádru (X/Y). Stejné na 47fffc9e. Kritérium: Chytré kóty (výchozí list) dají úplné kóty – velikosti i polohu osazení; list ✓ bez dokótovat; když ne, R8 ✗ jmenuje polohu a dokótovat ji doplní.

## **RES-Z8-OBRYS** (z8-notes „Co zůstává otevřené“)
Chytré kóty obecný obrys kapsy nekótují → výchozí list zůstane ✗, dokud se nespustí dokótovat. Kritérium: Chytré kóty kótují i obecný obrys (délka, šířka, poloha), výchozí list ✓.

## **RES-Z8-OKNA** (z8-notes)
Okna řezaná kvádrem nebo válcem s `odebrat` kontroluje R8 jen modelem rovin z B-repu, pojmenované položky velikosti nemají. Ověř, že nevzniká falešná zelená (list jen s jednou stěnou / jen s polohou, bez šířky okna ✓?). Pokud ano, oprav jako u kapsy; pokud ne, doložit testem (není chyba).

# Zbytky po kole 8 (xa, xb) – kolo 9

## **RES8-XA-K1** (xc)
kvádr + koule + zaoblení: model má mezeru zaoblení/koule 3,3e-6 mm (tolerance modelu 4,4e-6); po STEP čtečka nahradí p-křivku průmětem z 23 bodů → ✗ reload-invalid 1/28. Kritérium: platný model → STEP ✓ věrná kopie, po znovuotevření 0 vadných, týž objem (např. zpřesnění hran modelu před zápisem). Reprodukce v S/w24/out6/xa-notes.md („Co zůstává“), sonda S/w24/tmp8-xa/.

## **RES8-XA-POL** (xc)
koule + válec 6 40 v 5 0 -20 odebrat (D2) a dva otvory (V6): po znovuotevření čtečka zahodí švové hrany u pólu → V 790 místo 13 347 (BAD 1/2), resp. V 1 580 místo 12 557. Kritérium jako výše (týž objem, 0 vadných), ověřit i druhou čtečkou (occt-import-js i replicad).

## **RES8-XA-K9** (xc)
kužel 30 10 30 + válec 6 40 v 8 0 -5 odebrat: plocha kužele po načtení vadná, všechny hrany v toleranci. Kritérium jako výše.

## **RES8-XB-VYKON** (xd)
Pohybová studie šnekového soukolí s kolizemi: výchozí spojitá kontrola 12 kroků > 1 100 s, diskrétně ≈ 300 s (S/w24/out6/xb-notes.md „UPOZORNĚNÍ“). Kritérium: výchozí nastavení studie (spojitě i diskrétně) u soukolí šnek m2 q8 z1 4 z2 28 uložení, 12 kroků, doběhne v CLI do 60 s a v GUI ukazuje průběh a jde zrušit; výsledek kolizí beze změny (real 0); ostatní testy pohybu/kolizí beze změny verdiktu.

# Nálezy ověření kola 6 (verify6, 7a41db5e) – kolo 10

Zdroj: S/w24/out6/verify6.json (skupina 1: 40/40 drží; skupina 2: 47/52 drží). Reprodukce: S/w24/tmp8-v1/s, tmp8-v2/s (logy o/).

## Stopa v10 (výkres)
- **VER6-PROLIS-TEXT**: plech s jedním prolisem, `výkres dokótovat` položí text tloušťky „1,5“ přes geometrii pohledu → ⚠ drawing.overlap, PRACOVNÍ (na 4e4ec154 0 překryvů). Repro tmp8-v1/s/e10-prolis.txt. Kritérium: dokótovat → 0 překryvů, HOTOVO.
- **VER6-DRAZKA-OSA**: válec 60 40 + kružnice 6 v 31 20 rotovat odebrat (drážka se středem vně), dokótovat → „40“ kříží osu drážky (text × osa), PRACOVNÍ. Repro tmp8-v1/s/e14-out2.txt, e14-out.txt. Kritérium: 0 překryvů.
- **VER6-PATNI-KRUZNICE**: dokótovat u ozubeného kola m3 z30 kótuje i patní kružnici Ø82,5 (x-opp1-23), x-tab2x Ø37,5; návod říká jen hlavová Ø dₐ (patní nese tabulka ozubení). Kritérium: patní kružnice se nekótuje (ani Chytré kóty), R8 ji nevyžaduje, ruční kóta patní kružnice není chyba.

## Stopa s10 (text, sestava, pohyb)
- **VER6-U6-TEXT** (VER4-ux-U6, REG4-3-4 obejití): `upravit "Pole 1" spacingMode=total` u pole 5 ks rozteč 20 tiše změní polohy 10/30/50/70/90 → 10/15/20/25/30. Formulář převede 20 → 80. Kritérium: text = formulář (převod rozteče, polohy beze změny), i EN/DE a JSON řádek. Repro tmp8-v2/s/e1.txt.
- **VER6-SLOT-NACTENI** (RPL-VAZ-slot obejití): načtení modelu s konfliktní vazbou drážky (tatáž plocha) + `stav` + `kontrola sestava` → OK, warn=0, bez důvodu. Kritérium: načtení vydá ⚠ s důvodem, `stav` i `kontrola sestava` důvod uvedou. Repro tmp8-v2/s/d2.txt, c1.txt.
- **VER6-VULE-MINIMUM** (VER4-b-AS-526, REG4-3-2): zjemněné minimum vůle mezi kroky se v grafu i v `pohyb přejít minimum` umístí do středu intervalu (t = 1 s, Kolík Z −50, skutečná vůle 10 mm), ne do místa kontaktu (t = 0,5 s). Příčina motion-clearance.ts fallback (u+v)/2 při chybějícím sw.s. Repro tmp8-v2/s/v8.txt. Kritérium: graf i přejít minimum = místo kontaktu z clash.real (myší i textem).
- **VER6-PRUZINA-MATERIAL**: `pružina … materiál 1.4310` v dílu s materiálem Ocel – bez ℹ/⚠ o nesouladu. Repro tmp8-v2/s/v5.txt. Kritérium: ℹ/⚠ s návrhem (nebo materiál dílu převezme materiál pružiny u nového dílu pružiny).
- **VER6-SVAR-UHEL**: `svar tupý V 179 …` projde zápisem (0 až méně než 180°), ale stavba ✗ „Úhel úpravy musí být 0–150°“; sestava svar úhel 179 ✓. Kritérium: jedna mez všude (text, formulář, stavba, sestava), hláška při zápisu. Repro tmp8-v2/s/c6.txt, t4.txt.
- **VER6-RAM-VODITKA**: `rám formy 140 110 deska-a 20 deska-b 25 bez dutiny` + kontrola sestava → ⚠ clash.real Vodicí pouzdro Ø24×20 #12 × #16 685,1 mm³. Kritérium: rám formy bez kolizí (všechny velikosti z katalogu), test přes všechny velikosti. Repro tmp8-v2/s/v7.txt.

## K dořešení po xc (doména x)
- **VER6-PERO-STEP**: hřídel s drážkou pro pero (rotovat profil + skica XY odsazení 15: drážka 30 8 v 58 0 + vysunout 4 odebrat obráceně) → export STEP ✗ out.reload-invalid 2/16. Repro tmp8-v1/s/k6-shaft-asym.txt. Ověřit na hlavě xc; když nepomůže, další stopa x.

# Zbytky po k9 (kolo 8) – kolo 11

- **RES9-ZAPUSTENY**: kvádr zapuštěný do desky – R8 chce rozměr kvádru (celou výšku) místo viditelné výšky nad deskou. Kritérium: R8 požaduje to, co výrobně určuje tvar (viditelnou výšku / polohu horní plochy), výchozí list ✓, dokótovat doplní správnou kótu. Podrobnosti S/w24/out6/k9-notes.md.
- **RES9-PRESAH**: výstupek přesahující desku – kóty desky se nevejdou na list (Chytré kóty), výchozí list ✗ (R8 je jmenuje, dokótovat je doplní). Kritérium: výchozí list ✓ (umístění kót / měřítko listu), nebo doložit, že jde o poctivé ✗ s jasnou hláškou a jedním krokem k nápravě.

# Zbytky po xd (kolo 9) – kolo 11

- **RES10-XD-SPOJITE** (xe): výchozí spojitá kontrola kolizí pohybové studie šnekového soukolí (m2 q8 z1 4 z2 28 uložení, 12 kroků) doběhne do 15 s, ale jen jako partial s ⚠ clash.uncertain (mez zjemnění 6/64 na zuby s vůlí 0,037 mm nestačí). Kritérium: výchozí spojitá kontrola dá u soukolí jednoznačný výsledek (bez ⚠ clash.uncertain, real 0, mezi kroky prokázáno bez průniku – např. konzervativní postup s dolní mezí vzdálenosti ze sítí a horní mezí posunu bodů mezi polohami) do 60 s; u skutečné kolize mezi kroky (test) ji najde; ostatní studie beze změny verdiktu. Podrobnosti S/w24/out6/xd-notes.md.

# Mezera z přestavby rejstříků – kolo 12

- **INT3-SETBACK-LIST** (k12): kvádr 60×40×20 `zaoblit 3 hrany vše setback 6` – plochy volného tvaru rohových přechodů (Coonsova záplata, ~456 mm²) jsou v kontrole kót „nezkontrolováno“ a list je přesto HOTOVO; hodnota setbacku na listu není. Rozhodnutí (výchozí, autonomně): tvar rohového přechodu určuje parametr setback → patří na list. Kritérium: R8 má u zaoblení se setbackem položku „setback 6 (rohové přechody R3)“ (splní ji poznámka / text u kóty R, např. „12× R3, setback 6“ nebo obecná poznámka); Chytré kóty i dokótovat ji doplní; list bez ní ✗ (PRACOVNÍ) s jmenovanou položkou; plochy přechodů pak „určeno parametrem setback“ místo „nezkontrolováno“. Totéž obecně: plocha volného tvaru, kterou na listu nic neurčuje (ani tabulka, ani parametr, ani poznámka „tvar dle 3D modelu“), nesmí nechat list HOTOVO bez otevřeného bodu R21. Zkontroluj, že u ozubení (tabulka) a pružiny (tabulka) se nic nemění.
