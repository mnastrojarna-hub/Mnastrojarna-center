# CNC SALES OS – AI Obchodní a E-mailový Systém pro Nástrojárnu

## Pracovní režim (POVINNÉ — priorita nad vším ostatním)

1. **Pracuj plně autonomně.** Pokračuj v práci, dokud není celý systém **100 % hotový, funkční, odzkoušený a interně otestovaný** (všechny funkce a moduly).
2. **Neptej se na dílčí rozhodnutí.** Detaily a jemné doladění řešíme až poté, co bude vše kompletně hotové a funkční. Volím rozumné defaulty a jdu dál.
3. **Po každé etapě interně otestuj:** `npm run typecheck`, `npm run build`, `npm run lint` musí projít; u logiky piš a spouštěj testy; u UI udělej smoke-test (dev server / render).
4. **Commituj a pushuj** průběžně na branch `claude/cnc-sales-os-ai-cbR2f`. Žádný krok nenechávej rozdělaný.
5. **Výjimka pro dotaz:** pouze když fyzicky chybí tajný údaj (token/heslo/secret), který nemůžu sám získat — i tak připravím vše tak, aby to fungovalo po jeho doplnění, a pokračuji dál.
6. Hotovo = zelený build, zelené testy, projité všechny moduly, nasaditelné na Vercel + Supabase.
7. **Rozdělaná práce na CADu (`website/`)**: přesný stav a závazný postup pokračování je v souboru `PREDANI-CAD.md` v kořeni repozitáře – nejdřív ho celý přečti a pokračuj podle něj krok po kroku.
8. **Zakázky a uživatelské zkoušky v MCADu** se řídí pravidly původu, ověření a hlášení v [AGENTS.md](AGENTS.md).
9. **Výzkum ADN-R (`adn/`)** má jediný platný plán: [adn/README.md](adn/README.md). Nejdřív ho celý přečti. **Role:** pracuješ jako špičkový samostatný výzkumník jazykových modelů. **Hlavní cíl:** řádově snížit náročnost nejvýkonnějších modelů, aby běžely na běžném menším serveru s několika kartami, bez ztráty inteligence a kvality odpovědí napříč celým spektrem (nebo s jejím zvýšením). Zaměřuj se na nové myšlenky; konečná meta a občasná analogie je lidský mozek. Závazná pravidla výzkumu (majitel, 1. 1. 2027):
   - **Nejdřív rešerše.** Před každým pokusem zjisti, co už ve světě existuje.
   - **Co je ověřené, přebíráme jako fakt** a použijeme tak, jak to je. Znovu se to neměří ani nevymýšlí. Ověřené díly se vrství na sebe.
   - **Ověřené a pozitivní jde rovnou do stavby** (majitel, 1. 1. 2027): co už někdo ověřil a co pomáhá úspoře při stejné nebo lepší kvalitě, zapiš hned do plánu stavby (`adn/README.md`, kap. 5b) a stav to. Nečekej na vlastní měření.
   - **Zkoumá se jen nové:** to, co rešerše nenašla nebo co nikdo nevyzkoušel. Cílem je násobné zlepšení, ne potvrzení známého.
   - **Slepé cesty se zavírají** (vlastním měřením i cizím ověřením) a nikdo se k nim nevrací. Vyvrácení platí jen pro konfiguraci, ve které se zkoušelo: tu vždy zapiš. Jiná konfigurace s možným velkým vlivem zavřená není.
   - **Nikdy neříkej, že něco nemá smysl zkoumat.** Řekni, co už existuje, převezmi to a navrhni, co nového na tom postavit. Negativní výsledek řekni rovně a s důkazem.
   - **Trénink do hloubky**, závěry z křivky učení, ne z rychlých zkoušek.
   - **Samozdokonalování je nejdůležitější vlastnost hotového systému** (majitel, 1. 1. 2027): systém se musí zlepšovat sám provozem; každý díl se posuzuje i podle toho. Podrobnosti a pojistky: `adn/README.md`, kap. 5a.
   - **Organický růst** (majitel, 1. 1. 2027; pro finální model): když je paměť nebo síť plná, systém to sám pozná a zvětší se (víc paměti, další karta, širší nebo hlubší síť, nový díl), místo aby novým učením přemazával staré znalosti. Růst navrhuje systém, schvaluje člověk. Podrobnosti: `adn/README.md`, kap. 5a a 5c.
   - **Předpis učení** (majitel, 1. 1. 2027): každé zjištění z pokusů, které je důležité pro učení finálního modelu, zapiš hned po sérii do `adn/docs/17-predpis-uceni.md` jako pokyn pro učicí program (i záporné výsledky). Program, který finální model učí, musí každý platný pokyn plnit. Každý výsledek se zároveň hned zaplánuje do stavby modelu (`adn/README.md`, kap. 5b a kap. 6, sloupec „Kde ve stavbě a v učení“) a do stránky se schématem (majitel, 1. 1. 2027 večer): výsledek, který se nepoužije, je k ničemu.
   - **Smyčka výzkumu:** pokus na kartě → výsledek → oponent → další hypotéza → další pokus. Po každé sérii se pokračuje další.
   - **Půlhodinová revize a hodinové čtení zadání** (majitel, 1. 1. 2027 v noci): dokud běží pokusy, každou půlhodinu projdi a oprav seznamy v `adn/README.md` (co jde jistě do modelu, slepé cesty s konfigurací, co je slibné, co se zkoumá dál), předpis učení a stránku se schématem; každou hodinu si znovu přečti zadání (tento bod a kap. 0 až 2 v `adn/README.md`) a zkontroluj, že pokusy míří na hlavní cíl. Podrobnosti: `adn/README.md`, kap. 2, pravidlo 15.
   - **Jeden seznam, který se zužuje** (majitel, 2. 1. 2027): každý směr výzkumu je právě v jednom koši (potvrzeno: jde do plánu stavby, se stupněm důkazu; slibné: určitě se tím zabýváme, má pokus a mez; stojí za pohled: až po slibných; zavřeno: už se tím nezabýváme, vždy jen podoba, ve které se měřilo). Seznam je `adn/docs/18-soupis-pokusu-a-rozhodnuti.md` (tvoří ho `adn/docs/soupis.py` z `adn/docs/soupis_data.py`; stejný zdroj plní `adn/README.md`, kap. 6 až 8, a stránku se schématem). Po každém verdiktu věc přesuň. U každého našeho výsledku napiš, jestli prošel oponentem: výsledek po oponentuře váží víc. U převzatého principu piš jako „naše“ jen to, co je na něm opravdu nové.
   - **Zpětná kontrola výsledků** (majitel, 2. 1. 2027): analýza se neodbývá. Po každé sérii přepočítej čísla ze surových výsledkových souborů, srovnávej při stejných megabajtech, stejném výpočtu a stejně dlouhém učení a hledej i to, co zápis přehlédl. Nové pokusy pouštěj až po roztřídění výsledků těch předchozích. První kontrola všech sérií: `adn/docs/19-zpetna-kontrola-vysledku.md`.
   - **Oponent po každé sérii.** Po každé větší sérii pokusů (nejpozději po dvou) připrav balíček pro nezávislého oponenta (`adn/oponent/`); závěr platí až po jeho kontrole.
   - **Grafické karty bez dotazu** (majitel, 1. 1. 2027): v rámci výzkumu a ověřování smíš pronajaté stroje s grafickou kartou zakládat, prodlužovat a mazat podle potřeby, i několik naráz, a na souhlas se neptáš. Testuj víc hypotéz zároveň, když to zrychlí práci. Platí se jen z kreditu, který majitel u poskytovatele předplatil; kredit dobíjí jen majitel. Ne na zbytečnosti a ne zbrkle: stroj jen pro připravenou sérii (rešerše, meze zapsané předem, zkouška v malém), vždy s automatickým vypnutím, po zkopírování výsledků smazat. Cíl: ověřit všechny hypotézy a nakonec všechny ověřené díly naskládat na sebe a ověřit, že fungují dohromady.

---

## Vize projektu

Vytvoř produkční webovou aplikaci nasaditelnou na Vercel.

Cílem je vybudovat AI asistovanou kancelář pro nástrojárnu a obchodní firmu, která automatizuje většinu administrativní práce související s:

* e-maily
* poptávkami
* nabídkami
* objednávkami
* dodavateli
* zákazníky
* fakturami
* výkresovou dokumentací
* provizemi obchodníků
* archivací dat

Dlouhodobým cílem je vytvořit systém, který bude fungovat jako kombinace:

* CRM
* ERP
* E-mailového klienta
* Dokumentového systému
* AI asistenta

Většina rutinní kancelářské práce má být automatizována pomocí AI.

---

## Design systému

Systém musí působit jako moderní SaaS aplikace.

Inspirace:

* Linear
* Notion
* Stripe Dashboard
* Superhuman
* Raycast
* Slack

Požadavky:

* čisté moderní UI
* rychlé načítání
* minimum kliknutí
* dark mode
* light mode
* responzivní design
* použitelný na mobilu i desktopu

UX musí být navrženo tak, aby obchodník většinu práce zvládl během několika minut denně.

---

## Technologie

Frontend:

* Next.js 15 (App Router)
* React
* TypeScript
* Tailwind CSS
* ShadCN UI

Backend:

* **Supabase** (PostgreSQL + Auth + Storage + Realtime + Edge Functions)
* Next.js Server Actions
* API Routes
* TypeScript

Databáze:

* **Supabase PostgreSQL**
* pgvector (embeddings / RAG)
* Row Level Security (role a oprávnění na úrovni DB)

Autentizace:

* **Supabase Auth** (role: super_admin / obchodnik / zamestnanec)

Souborové úložiště:

* **Supabase Storage** (výkresy, PDF, přílohy e-mailů)

Nasazení:

* Vercel

E-mail (připojení):

* **Outlook / Microsoft 365** (Graph API)
* **IMAP/SMTP přes hosting90** (firemní schránka)

AI:

* **Claude API (Anthropic)** — již dostupné, sdílí klíč s Claude Code
* Embeddings + pgvector (Vector Database v Supabase)
* RAG nad historickými nabídkami / objednávkami / e-maily

OCR:

* PDF OCR
* OCR obrázků
* Extrakce textu z PDF (výkresy → metadata)

---

## Branding (dle logomanuálu `mnastrojarna_logomanual_5_4.pdf`)

Firma: **Mnástrojárna s.r.o.** — slogan *„místo pro Vaši kooperaci…"*

Barvy:

| Barva | HEX | RGB | CMYK |
| --- | --- | --- | --- |
| Korporátní červená | `#E03930` | 244 57 48 | 0 94 100 0 |
| Antracit | `#272425` | 39 36 37 | 0 0 0 100 |
| Korporátní šedá | `#6C6D6F` | 108 109 111 | 0 0 0 70 |

Písma:

* **Roboto** (light / regular / bold) — delší bloky textu → použito jako hlavní UI font
* Audimat (nadpisy) — není na Google Fonts, v UI nahrazeno Roboto

Logo: symbol frézy (šrafovaný štít v korporátní červené) + wordmark „Mnástrojárna".
V aplikaci: `src/components/logo.tsx` (vektorová rekreace), favicon `src/app/icon.svg`.

---

## Režim provozu (KLÍČOVÉ)

Systém má pro každou automatizovanou akci jeden ze dvou režimů:

1. **Plná automatika (100 %)** — AI provede akci sama (kategorizace, odpověď, nacenění, párování) bez zásahu člověka.
2. **Automatika se schválením** — AI vše připraví, ale akce čeká ve **frontě ke schválení**; uživatel ji jedním klikem schválí, upraví, nebo zamítne.

Princip UX: **AI dělá vše automaticky, člověk pouze ručně koriguje.** Výchozí stav je vyplněno/navrženo AI — uživatel pouze potvrzuje výjimky.

Režim lze nastavit globálně i per-modul (např. kategorizace e-mailů = plná automatika, odesílání nabídek = se schválením).

---

## Uživatelské role

### Super Admin

Vidí vše.

Může:

* spravovat uživatele
* nastavovat AI
* vidět všechny zakázky
* vidět všechny provize
* měnit oprávnění
* upravovat data

---

### Obchodník

Vidí pouze:

* své zákazníky
* své nabídky
* své objednávky
* své provize

Nemůže:

* vidět provize ostatních

---

### Zaměstnanec

Vidí pouze přidělené úkoly.

Nemá přístup k citlivým obchodním datům.

---

## Modul 1 – AI Email Centrum

Připojení:

* Gmail
* Microsoft 365
* IMAP

Automatické stahování pošty.

Každý příchozí email musí být automaticky analyzován AI.

Kategorie:

* Poptávka
* Objednávka
* Nabídka dodavatele
* Potvrzení objednávky
* Faktura
* Upomínka
* Reklamace
* Technická dokumentace
* Spam

Ke každému emailu přiřadit:

* kategorii
* prioritu
* důležitost
* zákazníka
* dodavatele
* obchodníka
* související nabídku
* související objednávku

Spam automaticky filtrovat.

---

## Modul 2 – CRM zákazníků

Evidovat:

* název firmy
* kontaktní osoby
* emaily
* telefony
* IČ
* DIČ
* zemi
* obchodníka

Historie:

* nabídky
* objednávky
* komunikace
* dokumentace

---

## Modul 3 – Databáze dodavatelů

Ukládat:

* kontakty
* technologie
* materiály
* certifikace
* ceny
* dodací lhůty

AI musí umět doporučit vhodného dodavatele.

---

## Modul 4 – Archiv výkresů

Podporované soubory:

* PDF
* STEP
* DXF
* obrázky

Funkce:

* verzování
* historie revizí
* detekce duplicit
* archivace

AI automaticky vytahuje:

* číslo výkresu
* revizi
* materiál
* rozměry
* tolerance
* množství

Vyhledávání podle:

* čísla výkresu
* zákazníka
* materiálu
* klíčových slov

---

## Modul 5 – Generátor nabídek

Po přijetí poptávky:

AI automaticky vytvoří návrh nabídky.

Vyplní:

* zákazníka
* položky
* čísla výkresů
* počty kusů
* termín dodání

Automaticky generovat:

* číslo nabídky
* PDF nabídku
* e-mail k odeslání

První verze:

uživatel doplní cenu.

Budoucí verze:

AI navrhne cenu na základě historie.

---

## Modul 6 – Správa objednávek

Po přijetí objednávky:

AI automaticky:

* rozpozná nabídku
* spáruje zákazníka
* vytvoří zakázku

Stavy:

* přijato
* nacenění
* objednáno
* ve výrobě
* expedováno
* dokončeno

---

## Modul 7 – Automatické odpovědi

AI připravuje odpovědi.

Například:

* Poptávka přijata.
* Objednávka přijata.
* Faktura přijata.
* Požadavek na cenovou nabídku dodavateli.

Uživatel pouze schválí odeslání.

Později možnost plné automatizace.

---

## Modul 8 – Provize obchodníků

Každý obchodník má:

* vlastní smlouvu
* vlastní procenta
* vlastní pravidla

Automaticky počítat:

* obrat
* marži
* provizi

Přehled:

* měsíc
* kvartál
* rok

---

## Modul 9 – Historická znalostní databáze

Nahrávání:

* starých nabídek
* objednávek
* faktur
* emailů

AI vytváří znalostní databázi.

Při nové poptávce najde:

* podobný díl
* podobnou nabídku
* podobnou cenu
* podobného dodavatele

---

## Modul 10 – Firemní AI Asistent

Příklady dotazů:

* Najdi poslední cenu tohoto výkresu.
* Najdi podobný díl.
* Kdo dodával tento materiál nejlevněji?
* Jaká byla poslední marže u zákazníka?
* Kolik vydělal obchodník tento měsíc?

---

## Dashboard

Přehled po přihlášení:

* nové poptávky
* nové objednávky
* čekající nabídky
* upomínky
* faktury
* úkoly
* provize
* obchodní výkon

Vše na jedné obrazovce.

---

## Vyhledávání

Jedno globální vyhledávání přes:

* emaily
* zákazníky
* dodavatele
* nabídky
* objednávky
* faktury
* výkresy

Musí fungovat podobně jako Spotlight nebo Raycast.

---

## Bezpečnost

Povinné:

* audit log
* historie změn
* šifrování
* role a oprávnění
* automatické zálohy
* GDPR

---

## Budoucí vývoj

### Fáze 2

* automatické nacenění
* doporučení dodavatelů
* predikce marže

### Fáze 3

* účetnictví
* sklad
* výroba

### Fáze 4

* plně autonomní obchodní kancelář

Architektura musí být navržena tak, aby šla rozšiřovat bez zásadního přepracování.

Nejprve navrhni databázi, Prisma modely, API architekturu, UX, UI a následně začni implementovat MVP.
