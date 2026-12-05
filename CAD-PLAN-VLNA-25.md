# CAD – vlna 25: plán (jen plán, nic z toho ještě není opraveno)

Založeno 5. 12. 2026. Pracuje se podle něj **po obnovení týdenního limitu**. Kdo podle něj pracuje, přečte ho celý
a postupuje podle kapitoly 6. Stav předchozí vlny 24 je v `PREDANI-CAD.md` (kapitola „Průběžný stav“).

Obsah: 1. zadání majitele · 2. podklady · 3. seznam chyb a problémů · 4. povinný přísný režim pro agenty ·
5. fronta hlášení v Supabase a denní vyzvedávání · 6. pořadí práce · 7. co je potřeba od majitele.

---

## 1. Zadání majitele (5. 12. 2026, doslova, opraveny jen překlepy)

> Zanes tohle do plánů, seznam chyb a problémů. Potřebuji, aby každý agent, co použije MNCAD, opravdu striktně CAD
> používal. Pokud začne, tak už nikdy nic neobešel nějakým free CADem nebo jakkoliv jinak, a naopak to hned nareportoval,
> například na Supabase (`https://qoquknfrhhahlmwznvff.supabase.co`, publishable klíč
> `sb_publishable_l6RdTX8RH5Akf3q7EwreKA_E2_H3G8B`). Odtud by si chyby mohl vždy automaticky vyzvedávat Codex či Claude
> Code, například jednou denně, a opravovat je. Já je pak třeba jednou týdně nasadím. Normální agenti mohou reportovat
> i normálně, ale cizí by měli reportovat sem, a povinně každou chybu či zádrhel. Jinak to nikdy neopravíme na 100 %.
> Pokračovat se bude, až se načte limit.

Výklad (závazný):
- **Kdo začne pracovat v MNCADu, dokončí v něm všechny technické kroky.** To platí i po chybě, po obnovení relace
  a při předání jinému agentovi. Nesmí použít jiný CAD (FreeCAD, OpenCascade v Pythonu, CadQuery…), externí výpočet
  tvaru, generátor výkresu, externí QR ani ruční zápis `.mncad`/STEP/BREP.
- **Když MNCAD něco neumí nebo selže, agent to neobchází.** Uloží poslední platnou revizi, označí výstup BLOKOVÁNO
  a **nahlásí to**.
- **Hlásí se každá chyba i zádrhel**, i ten, po kterém šlo pokračovat.
  - Cizí agent (není z tohoto repozitáře) hlásí povinně do fronty v Supabase.
  - Vlastní agent (Claude Code nebo Codex v tomto repozitáři) smí hlásit i obvyklou cestou, tedy do rejstříků
    a `PREDANI-CAD.md`. Do Supabase hlásit může.
- Opravy z fronty připravuje Codex nebo Claude Code **jednou denně**. Majitel je **jednou týdně** sloučí a nasadí.

## 2. Podklady

**Zip od majitele „MNCAD_podklady_pro_Codex“** (5. 12., SHA-256 začíná `aa75ec7b129b866f`, 30 souborů, 22 MB):
- Obsah:
  - audit práce agenta na zakázce oběžného kola (PDF + MD);
  - návrh opravy STOP (`oprava_STOP.patch`);
  - 9 zmenšených případů `.mncad` (01–09);
  - 5 protokolů MNCAD/1 (r2, r4, r5, r7, r8);
  - historický model, STEP a výkres;
  - záznam externího sestavení.
- **V repozitáři není a nesmí být.** Obsahuje zákaznický výkres a z něj odvozené modely. Platí pravidla
  `PREDANI-CAD.md`: smí se číst a spouštět, ale nikdy kopírovat do repa, testů, commitů ani zpráv. Regresní testy se
  dělají na syntetických náhradách.
- Pokud kontejner zanikne, zip zmizí. Majitel ho pak pošle znovu.

**Co v auditu agent sám přiznal** (proto tato vlna vznikla):
- Model kola postavil mimo MNCAD: FreeCAD/OpenCascade přes Python. Do MNCADu ho jen importoval a nativně dovrtal
  dvě díry.
- Výkres poskládal z vektorů předlohy (PyMuPDF) a z projekce FreeCAD/TechDraw. Z 4 601 entit byly jen dvě kóty,
  obě s ručním textem.
- QR kódy vytvořil externím skriptem.
- Důvod obejití: přidání hladké lopatky k náboji dalo v MNCADu neplatné těleso (A02). Agent to nenahlásil
  a dokončil jinde.

**Práce Codexu z 5. 12.** (zatím jsem ji nezávisle neověřil):
- Sloučeno majitelem do `claude/cnc-sales-os-ai-cbR2f`:
  - #167 (`codex/w24-dokonceni`): k12 setback na listu, výkon, STEP brána, 14 starších e2e podle Codexu zelených,
    rejstříky podle Codexu 261/261, 293/293 a 464/464;
  - #165 (`codex/cad-seo`): přehledové stránky CADu ve 3 jazycích.
- **Otevřený PR #168** (`codex/cad-striktni-hlaseni`, 4 commity). Jeho základ `codex/cad-seo` je už sloučený, takže
  před sloučením se musí přesměrovat na `claude/cnc-sales-os-ai-cbR2f`. Obsahuje:
  - `2ac52715` oprava STOP (A01) + testy v `run.test.ts`;
  - `51b92678`:
    - `AGENTS.md` a odkaz z `CLAUDE.md`;
    - `CAD-REJSTRIK-AGENTU.md` (nálezy A01–A12);
    - migrace Supabase `supabase-cad/` (fronta hlášení);
    - `mncad report`, formulář `/cad/report/`;
    - `rezim-pro-agenty*.md`, `report-api.md`, `agent-strict-policy.ts`;
    - skripty denního vyzvedávání (`cad-report-queue.mjs`, `cad-report-repair.sh`);
  - `d1a2f910` provozní návod;
  - `0da244ff` odmítnutí vadného sjednocení loftu (A03), výběr profilů a Esc (A04, A05).

## 3. Seznam chyb a problémů

ID A01–A12 převzata z `CAD-REJSTRIK-AGENTU.md` v PR #168. A13–A17 doplněna z auditu a zadání majitele.
Priorita: P0 nežádoucí změna stavu nebo obejití, P1 brání dokončení či ověření, P2 tření v ovládání.
Řádek je uzavřený jen jako **opraveno** (regresní test + ověření na sloučeném stavu), **není chyba CADu**
(zdokumentováno) nebo **nereprodukováno** (zdokumentovaný pokus). Stav „podle Codexu“ znamená, že je potřeba to
nezávisle ověřit.

| ID | Pri | Problém | Stav | Podmínka uzavření |
| --- | --- | --- | --- | --- |
| A01 | P0 | `přísně` + `otevřít` dílu s varováním ohlásí STOP na L2, ale L3 (`nový díl …`) se přesto provede. Také `stav` za STOP. | Opraveno podle Codexu (PR #168) | L3 nemá žádný účinek: žádná záložka, soubor ani sdílení. Ověřit novou i znovu použitou záložku a opožděné varování přepočtu. Ověřit export a sdílení po STOP proti místnímu `php -S`, nikdy produkci. Platný díl pokračuje. |
| A02 | P1 | Hladké šablonování 23 průřezů jako nové těleso je platné. Přidání k rotačnímu náboji dá `valid=0` ještě před polem. | Otevřené. Codex jen odmítá vadný výsledek. | Zjistit první vadnou plochu nebo spoj. Platné sjednocení přidá kladný objem do jednoho platného tělesa. Pak ověřit 2 a 16 lopatek. Když vstup spoj vylučuje, ukázat místo a důvod a nabídnout návrat k platné revizi. |
| A03 | P1 | Mimo přísný režim vrátí běh `ok=true`, varování a `valid=0` zároveň. | Opraveno podle Codexu (`feature.failed`, kód 1) | Hlavička, stav příkazu a platnost modelu souhlasí. Neplatný výsledek má jednoznačný verdikt. |
| A04 | P2 | Dialog Šablonovat předvolí poslední dva řezy. „Přidat profil“ vloží první nepoužitý řez. Shift+klik otevře editaci skici místo výběru rozsahu. | Opraveno podle Codexu (e2e `cad-loft-form`) | Výběr rozsahu v obou směrech. Pořadí 01–23 zůstane i po znovuotevření. Posun nahoru dál funguje. |
| A05 | P2 | Esc s fokusem v Názvu nezavře dialog Šablonovat, Storno ano. | Opraveno podle Codexu | Esc a Storno se chovají stejně při jakémkoli fokusu. Zrušení nezmění historii. |
| A06 | P1 | Při velkém dílu s importem čeká revize ve frontě a pak spadne vykreslovací proces záložky. Nejde rozlišit běžící výpočet od mrtvé fronty. | Otevřené | Ukazovat aktivní prvek, fázi, revizi, čas a poslední pokrok. Nativní zrušení s návratem k uložené revizi. Při pádu vznikne doklad o fázi a paměti. |
| A07 | P2 | Kruhové pole odmítne importovaný prvek (nemá nástrojové těleso). Důvod se ukáže až po spuštění. | Omezení doloženo | Před spuštěním je vidět, co jde opakovat a proč. Pole celých těles má vlastní přejímku. |
| A08 | P1 | Velký díl (1 110 ploch) zůstane `valid=unchecked` a přesnou kontrolu nejde vyžádat. | Otevřené | Příkaz pro přesnou kontrolu na vyžádání. Nad mezí měřitelný důvod a stav NEOVĚŘENO. |
| A09 | P2 | `2d tisk pdf … odkaz` je odmítnut. Sdílení výkresu otevře editor, ne PDF. Nativní QR nebylo prokázáno. | Otevřené | Zvlášť: stažení PDF, odkaz na editor, **přímý odkaz na PDF**, nativní QR. Každé ověřit anonymně a zapsat cíl a platnost. |
| A10 | P0 | Původ nejde prokázat. Import hotového tělesa + 2 nativní díry vypadá jako nativní model. Převzatý list s ručními kótami vypadá jako výkres. | Otevřené | Řízená relace: ID běhu, otisky vstupů, verze, nativní operace, revize, otisky výstupů, přehrání v čisté relaci. **Tři negativní zkoušky** musí odmítnout potvrzení nativního původu: (1) import hotového tělesa + nativní dovrtání; (2) list s převzatými vektory a ručně přepsanými kótami; (3) projekt s dodatečně upravenou historií nebo neověřeným importem. |
| A11 | P1 | Nativní výkres z modelu není prokázán: pohledy, řez, osy, kóty s tolerancí, vazba na model. | Otevřené | Na syntetickém kole po změně průměru a počtu instancí se změna promítne do modelu, pohledů, kóty i nového PDF. Odpojená vazba je výslovně označena. |
| A12 | P1 | Kontrola průniku hlásí 0 u těles z A02, která se objemově protínají. | Otevřené (nález Codexu) | Průnik se zjistí, nebo je výsledek výslovně NEOVĚŘENO. Oddělené díly dál vrací 0. |
| A13 | P1 | Stav po běhu nerozlišuje zvlášť: výsledek příkazu, platnost tělesa, původ, výsledek exportu, ověření odkazu. Chybí poslední potvrzená revize. | Otevřené | Jeden souhrn s pěti samostatnými verdikty a číslem poslední platné revize. Stejně v CLI, GUI a API. |
| A14 | P2 | Načtení 2D listů hlásí 17–18 upozornění na znění popisek. Nebyla roztříděna. | Otevřené | Roztřídit na syntetickém listu. Každé upozornění buď opravit, nebo zdokumentovat jako správné. |
| A15 | P1 | Celé oběžné kolo nejde postavit čistě nativně: náboj, hladká lopatka, pole 16 lopatek, 16 otvorů Ø13, ozubení Hirth 36 zubů, 2 díry Ø2,5 H7, výkres A0, odkazy, QR. | Otevřené (závisí na A02, A06, A08, A09, A11) | Čistá přejímka v prázdné relaci, zvlášť textem a myší, na **syntetické** náhradě kola. Původ potvrzen podle A10. |
| A16 | P0 | Agent může MNCAD obejít a nikdo se to nedozví. Pravidlo přísného režimu není závazně na všech vstupních místech. | Otevřené (Codex: texty v PR #168) | Splněna kapitola 4. |
| A17 | P0 | Chyby od cizích agentů se k nám nedostanou. Fronta v Supabase není aktivní a denní vyzvedávání neběží. | Otevřené (Codex: migrace a skripty v PR #168) | Splněna kapitola 5. Ověřeno jedním syntetickým hlášením celou cestou: odeslání → denní úloha → PR s opravou → stav ve frontě. |

## 4. Povinný přísný režim pro agenty (A16)

### 4.1 Text pravidla

Výchozí znění je `AGENTS.md` a `rezim-pro-agenty.md` z PR #168. Při převzetí ho zpřísnit podle zadání majitele:
1. Kdo jednou začne v MNCADu, **nikdy** neobchází jiným CADem, Pythonem, externím jádrem, generátorem výkresů,
   externím QR ani přímým zápisem souborů. To platí i pro dílčí výpočty tvaru a delegované úlohy.
2. Když MNCAD selže nebo něco neumí:
   1. uložit poslední platnou revizi;
   2. výstup označit BLOKOVÁNO;
   3. **nahlásit**;
   4. pokračovat jen v MNCADu.
   „Hotový soubor jinou cestou“ je porušení, ne řešení.
3. **Hlásit každou chybu i zádrhel**, i ten, který šel v MNCADu obejít. Cizí agent povinně do fronty v Supabase
   (kap. 5). Vlastní agent do rejstříku, smí i do Supabase.
4. Do hlášení nikdy: zákaznické soubory, výkresy, názvy, čísla zakázek, osobní údaje, tajemství, sdílecí kódy, celé
   protokoly. Jen nejmenší anonymizovaná reprodukce textovým příkazem.

### 4.2 Kde pravidlo musí být

Pravidlo musí být na všech místech, kudy agent do MNCADu vstupuje. Všechny verze se testem drží shodné.
- `AGENTS.md` a `CLAUDE.md` v kořeni.
- Veřejné návody: `public/llms.txt`, `public/cad/rezim-pro-agenty{,.en,.de}.md`, `schema-pro-ai.md`, `agent-guide.ts`.
- Tahák `tahak{,.en,.de}.md`. Platí **limit 5 120 B**, proto jen krátká věta a odkaz.
- CLI:
  - `mncad help` a úvodní řádek `mncad run`: jedna věta + odkaz;
  - výstup STOP/✗ obsahuje „nahlásit: `mncad report …`“.
- Agentní API `/cad/api`: pole `policy` v odpovědi popisu a odkaz.
- Konzole v GUI: úvodní řádek a tlačítko „Nahlásit problém“ u každé chyby.

### 4.3 Co dělá aplikace sama

Pravidlo pro cizího agenta nejde vynutit z webu. Jde ale hlášení maximálně usnadnit a obejití odhalit:
- **Automatický návrh hlášení.**
  - Při STOP, ✗, ⚠, pádu workeru nebo překročení času připraví CLI, API i GUI hotový anonymizovaný JSON hlášení:
    druh, verze, zdroj, operace, očekávané, skutečné, kód, krok, doba.
  - V CLI to je soubor v `--out` a jeden příkaz `mncad report --send <soubor>`.
  - V GUI je to jedno kliknutí, náhled před odesláním je povinný.
  - Bez souhlasu se nic neodesílá. Rozhodnutí patří agentovi nebo hostiteli, pravidlo ho ukládá.
- **Kontrola na konci běhu.** Souhrn přísného běhu vypíše chyby a zádrhele, ke kterým neexistuje potvrzené hlášení
  (ID z odpovědi fronty). Stav pak je „NEHLÁŠENO“.
- **Původ (A10).** Exportovaný STEP, PDF a sdílený odkaz nesou ověřitelný záznam:
  - nativní / s importem / neověřeno;
  - ID běhu;
  - otisky.
  Projekt s importem celého tělesa nebo s upravenou historií nikdy nedostane „nativní původ“.

## 5. Fronta hlášení v Supabase a denní vyzvedávání (A17)

### 5.1 Příjem (převzít z PR #168 po kontrole)

- Projekt CAD `qoquknfrhhahlmwznvff`, samostatný vůči CRM. Migrace je `supabase-cad/migrations/20261205150000_cad_agent_reports.sql`.
- Tabulky jsou v neveřejném schématu `cad_agent_private`. Veřejný (publishable) klíč smí **jen odeslat**, a to přes RPC
  `cad_agent_submit_report`. Číst nesmí.
- Hlášení má pevná pole s délkovými limity. Text s tajemstvím (`sb_secret_`, `Bearer`, JWT, URL s `#`) odmítne.
- Opakované odeslání se stejným UUID nevytvoří duplicitu. Limit je 1 000 hlášení za den.
- Kontrola před převzetím:
  - test `supabase-cad/tests` v transakci;
  - anonym nesmí číst ani měnit stav;
  - zaplnění denního limitu spamem jen zablokuje příjem, nic neprozradí (zapsat jako známé omezení);
  - formulář `/cad/report/` funguje na statickém hostingu.
- Aktivaci dělá **majitel**: jednou spustí SQL v SQL Editoru projektu. Heslo k databázi ani tajný klíč nikdy nedává
  do chatu ani do repa.

### 5.2 Denní vyzvedávání a oprava

Codexův návrh v PR #168 počítá s vlastním linuxovým serverem (systemd, `psql`). Ten majitel nemá: web běží na
Hosting90 přes FTP. Proto:

- **Hlavní cesta: naplánovaná úloha Claude Code v cloudu, jednou denně** (ráno, mimo špičku). Každý běh začne
  v novém sezení na `claude/cnc-sales-os-ai-cbR2f`:
  1. přečte nová hlášení z fronty;
  2. sloučí duplicity a přiřadí je k ID v rejstříku (A01–…);
  3. každé reprodukuje syntetickým vstupem;
  4. opraví na větvi `repair/cad-feedback-RRRR-MM-DD` s regresním testem;
  5. spustí typovou kontrolu, lint a cílené testy;
  6. pushne větev a připraví popis PR;
  7. ve frontě nastaví stav `triaged`. Stav `resolved` až po sloučení a nasazení.
- **Čtení fronty bez širokého klíče.**
  - Doplnit úzkou RPC funkci pro čtení a změnu stavu, chráněnou vlastním čtecím tokenem. V databázi bude jen jeho
    otisk. Token neumí nic jiného než číst frontu a měnit stav hlášení.
  - Majitel token uloží bezpečným formulářem prostředí (`request_credential`, hlavička `x-cad-reader-token`).
    Agent ho nikdy neuvidí a nikdy se nedostane do repa.
  - Tajný (service) klíč projektu se nepoužije.
- **Záložní cesta: Codex.** Stejný postup, buď přes skript `cad-report-repair.sh` z PR #168 na stroji, kde Codex
  běží, nebo jako naplánovaná úloha Codexu.
- **Týdně majitel:** sloučí připravené opravy, nasadí (`build:ftp`, nahrát `out/`) a dá pokyn označit hlášení jako
  `resolved`.
- Fronta, texty hlášení ani interní ID se nikdy nekopírují do repa, PR ani logů CI. Do repa jde jen syntetická
  reprodukce.

## 6. Pořadí práce po obnovení limitu

1. **Nezávisle ověřit Codexova tvrzení z #165/#167** na `ca1be849`:
   - k12;
   - 14 starších e2e;
   - rejstříky 261/293/464;
   - build:ftp.
   Nepotvrzené řádky vrátit do stavu „čeká“.
2. **PR #168:**
   1. přesměrovat ho na `claude/cnc-sales-os-ai-cbR2f`;
   2. udělat kontrolu kódu a bezpečnosti migrace;
   3. spustit testy (`run.test.ts`, `sweep-loft.test.ts`, `cad-loft-form`, `cad-cli`, `issue-report.test.ts`,
      `cad-report-queue.test.mjs`);
   4. zapracovat výhrady;
   5. předat majiteli ke sloučení.
   Tím se uzavřou A01, A03, A04 a A05.
3. **A16 + A17:**
   - zpřesnit pravidlo (4.1) a rozšířit ho na všechna místa (4.2);
   - automatický návrh hlášení (4.3);
   - úzká čtecí RPC (5.2);
   - po aktivaci majitelem jedno syntetické hlášení celou cestou;
   - založit denní naplánovanou úlohu.
4. **A02 + A12:** geometrie sjednocení loftu s rotačním tělesem a kontrola průniku. Nejtěžší kus. Postup: sonda
   `BRepCheck` po fázích, syntetický náboj + lopatka, pak 2 a 16 lopatek.
5. **A06, A08, A13:** průběh a zrušení výpočtu, přesná kontrola na vyžádání, souhrn pěti verdiktů.
6. **A07, A09, A11, A14:** pole importu, odkaz na PDF a nativní QR, nativní výkres s vazbou, upozornění popisek.
7. **A10:** původ a tři negativní zkoušky.
8. **A15:** čistá přejímka syntetického oběžného kola v MNCADu, zvlášť textem a myší.
9. Závěr podle standardu:
   - i18n, typová kontrola, lint, celý vitest, e2e, build:ftp;
   - nezávislé ověření;
   - zápis do `PREDANI-CAD.md`;
   - české shrnutí pro majitele.

## 7. Co je potřeba od majitele

- **Jednou spustit SQL migrace** v SQL Editoru projektu CAD v Supabase. Přesný odkaz a postup bude v
  `supabase-cad/README.md` po sloučení PR #168. Nikdy neposílat heslo databáze ani tajný klíč do chatu.
- **Uložit čtecí token** pro denní úlohu přes bezpečný formulář. Agent si o něj řekne, hodnotu nikdy neuvidí.
- **Povolit naplánovanou úlohu** (jednou denně) a zakládání PR, nebo slučovat větve `repair/…` ručně.
- Když kontejner zanikne, **znovu poslat zip** „MNCAD_podklady_pro_Codex“.
- Týdně: sloučit hotové opravy a nasadit.
