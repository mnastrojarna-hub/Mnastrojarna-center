# Pokusy na grafické kartě

Plán a pravidla: [../README.md](../README.md). Co série měří a jaké meze musí vyjít:
[../docs/15-adn-r-vyzkumna-vetev.md](../docs/15-adn-r-vyzkumna-vetev.md), kapitola 5.

**Souhlas se stroji (majitel, 1. 1. 2027).** Stroje s kartou se pro výzkum zakládají, prodlužují a mažou podle
potřeby, i několik naráz, bez dalšího dotazu. Platí se jen z předplaceného kreditu. Stroj jen pro připravenou
sérii (rešerše, meze předem, zkouška v malém), vždy s automatickým vypnutím; po zkopírování výsledků se maže.

## Série G1: paměť ve vrstvách jistoty na skutečných otázkách

Na pronajatém stroji s jednou kartou s 24 GB paměti (například RTX 4090), v terminálu:

```
git clone --depth 1 -b claude/eloquent-cori-12bo6d https://github.com/mnastrojarna-hub/Mnastrojarna-center
bash Mnastrojarna-center/adn/gpu/run.sh
```

Skript si sám stáhne otázky a modely, po krocích všechno spočítá a na konci vypíše tabulku mezi řádky
`=== G1 RESULTS BEGIN ===` a `=== G1 RESULTS END ===`. Hotové kroky při novém spuštění přeskočí, takže po přerušení
stačí pustit stejný příkaz znovu. Výsledky jsou ve složce `/workspace/g1` (tabulka `g1.csv`, balík
`g1_results.tgz`).

| Soubor | Co dělá |
|---|---|
| `g1.py` | data, neupravený model, doučení ve čtyřech variantách, hrubé váhy, tabulka; použití v hlavičce |
| `run.sh` | celá série jedním příkazem |
| `deploy.py` | ovládá pronajatý stroj u poskytovatele Runpod přes jeho veřejné rozhraní: vytvoří stroj, spustí v něm sérii, průběžně kopíruje výsledky, stroj smaže |
| `test_deploy.py` | zkouška `deploy.py` nanečisto proti náhradě rozhraní (bez klíče, bez stroje, bez peněz) |
| `g19.py`, `run19.sh`, `g19.sh` | série G19: paměť řešených postupů pro hrubý veřejný model a jeho přesné dvojče (nic se neučí); meze V0 až V3 v deníku 15, kap. 22 |

Vyzkoušeno na procesoru v malém (nejmenší Qwen, desítky otázek, i v číselném formátu karty): všechny kroky
proběhly. Na kartě samotné to vyzkoušené není.

## Pravidlo pro každý nový spouštěcí skript (po dvou spadlých strojích G21, 2. 1. 2027)

1. Hned po instalaci balíčků zavolat `python imports.py PROGRAMY…`: projde programy série i moduly, které si
   přibírají, a zkusí načíst každý cizí modul. Když něco chybí, skript skončí za pár vteřin.
2. Levné kroky (data, kontrola karty) dát **před** dlouhé kroky (stavba běhového prostředí, stahování modelů).
3. Zkouška v malém na našem stroji chybějící balíček na pronajatém stroji neodhalí: náš stroj je má.
4. Každý nový soubor, který spouštěcí skript volá, zapsat do `PLAN` v `deploy.py`: na stroj se kopírují jen soubory
   z plánu. Před odesláním spustit `python plan_check.py` (vteřina, bez sítě); je i součástí `test_deploy.py`.

## Ovládání stroje na dálku (`deploy.py`)

Majitel udělá jen tři věci: založí účet u poskytovatele, dobije kredit a vytvoří klíč, který uloží do
zabezpečeného formuláře cloudové relace. Klíč není v repozitáři ani v tomto skriptu; k požadavkům ho přidává
zprostředkovatel relace, nebo se čte z proměnné prostředí (`RUNPOD_API_KEY`, případně `MNAI`, jak ji majitel pojmenoval).

```
python adn/gpu/deploy.py check        # zůstatek a nabídka karet s cenami
python adn/gpu/deploy.py up           # vytvoří stroj a spustí sérii
python adn/gpu/deploy.py status       # kde série je a kolik stroj stojí
python adn/gpu/deploy.py pull         # zkopíruje hotové výsledky a výpisy
python adn/gpu/deploy.py watch        # kopíruje každých 10 minut; skončí, když doběhne krok nebo celá série
python adn/gpu/deploy.py export SLOŽKA  # uloží zkopírované výsledky do složky v repozitáři
python adn/gpu/deploy.py down yes     # zkopíruje výsledky a stroj smaže
```

Pojistky proti utrácení:

- Stroj se zakládá s časem automatického zastavení za 1 hodinu. Teprve když na něm série opravdu běží, posune se
  zastavení na plnou dobu (výchozí 20 hodin). Zastaví ho poskytovatel sám, i kdyby relace, která ho řídí, přestala
  existovat.
- Druhá série (G1b: umělé světy do hloubky a dva veřejné modely stejné velikosti) má vlastní stroj (`adn-g1b`),
  vlastní složku stavu (`g1b_state`) a skript [run2.sh](run2.sh). Ovládá se stejnými příkazy přes
  `bash adn/gpu/g1b.sh …` (například `bash adn/gpu/g1b.sh up hours=8 cpus=6`). Bez něj míří `deploy.py` na stroj
  první série. Kroky série na sobě nezávisí, proto jdou pustit na více strojích zároveň:
  `G1B_PART=h2 bash adn/gpu/g1b.sh …` (stroj `adn-g1bh2`, jen dva veřejné modely na otázkách o dvou krocích),
  stejně `h3` a `h4`, a `G1B_PART=f` (stroj `adn-g1bf`, jen svět faktů).
- Třetí série (G2: hromada převzatých dílů na veřejných modelech, nic se neučí) má stejně tak vlastní stroj
  (`adn-g2`), složku stavu (`g2_state`) a skripty [run3.sh](run3.sh) a [g2.py](g2.py). Ovládá se přes
  `bash adn/gpu/g2.sh …` (například `bash adn/gpu/g2.sh up hours=8`). Na dvou strojích zároveň:
  `G2_PART=a bash adn/gpu/g2.sh …` (stroj `adn-g2a`, modely do 4 mld. vah) a `G2_PART=b bash adn/gpu/g2.sh …`
  (stroj `adn-g2b`, dva modely s 8 mld. vah). Tabulka a vyhodnocení mezí se pak spočítají ze spojených výsledků. Modely si stahuje sama a po každém běhu
  je maže, takže stačí výchozí disk.
- První série (G1) má čtyři dlouhé běhy, které na sobě nezávisí; každý může mít vlastní stroj:
  `G1_PART=c3t bash adn/gpu/g1.sh …` (stroj `adn-g1c3t`: model se 3 mld. vah, paměť ve vrstvách), stejně `c3m`
  (paměť nalezená adresou), `c7t` a `c7m` (model se 7 mld. vah). Tabulka se pak spočítá ze spojených výsledků.
- Čtvrtá série (G4: malý model s rostoucí pamětí proti většímu modelu, nic se neučí) má skripty
  [run4.sh](run4.sh) a [g4.py](g4.py) a ovládá se přes `bash adn/gpu/g4.sh …`. Větší model má 14,8 mld. vah, proto
  karta se 48 GB (`card=A40` nebo jiná se 48 GB). Na dvou strojích zároveň: `G4_PART=a bash adn/gpu/g4.sh …`
  (stroj `adn-g4a`, proud dotazů z vyhledávače) a `G4_PART=b bash adn/gpu/g4.sh …` (stroj `adn-g4b`, proud kvízových
  otázek). Tabulka a meze se spočítají pro každý proud z jeho složky výsledků.
- Série G4t (naučená podoba G4: malý model doučený číst paměť odpovědí většího modelu, proti stejnému provozu
  naučenému rovnou do vah) má skripty [run4t.sh](run4t.sh) a [g4t.py](g4t.py) a ovládá se přes
  `bash adn/gpu/g4t.sh …` (stroj `adn-g4t`). Karta se 48 GB jako u G4. Na dvou strojích zároveň:
  `bash adn/gpu/g4t.sh part=a …` (stroj `adn-g4ta`: přesný student, všechny tři velikosti provozu) a
  `bash adn/gpu/g4t.sh part=b …` (stroj `adn-g4tb`: student se třemi hodnotami váhy, největší velikost).
  Každý stroj si odpovědi většího modelu spočítá sám; tabulka a meze se počítají z každé složky výsledků zvlášť.
- Série G3a (šachovnice učená se sítí od prvního kroku, ve světě pravidel) má skript [run3a.sh](run3a.sh), síť a
  svět jsou v [net.py](../experiments/vetev/net.py) a [world2.py](../experiments/vetev/world2.py). Ovládá se přes
  `bash adn/gpu/g3a.sh …` (stroj `adn-g3a`, všechna tři losování světa). Na třech strojích zároveň:
  `bash adn/gpu/g3a.sh part=w0 …` (stroj `adn-g3aw0`, losování 0; `w1` a `w2` stejně). Stačí karta s 24 GB;
  běhy jsou malé sítě, osm vedle sebe.
- Série G1c (fakta, nebo odvozování? svět pravidel s rostoucím počtem faktů ve vahách a s měřením odvozování při
  dodaných správných faktech) má skript [run1c.sh](run1c.sh) a ovládá se přes `bash adn/gpu/g1c.sh …` (stroj
  `adn-g1c`, všechna tři losování světa) nebo po jednom losování: `bash adn/gpu/g1c.sh part=w0 …` (stroj
  `adn-g1cw0`; `w1` a `w2` stejně). Stačí karta s 24 GB; jedno losování trvá asi 4 až 5 hodin.
- Série G7 (pyramida učená v jedné síti: veřejná rodina tří modelů vložených do sebe a malá naučená hlavička, která
  říká, kdy stačí nejmenší část) má skripty [run7.sh](run7.sh) a [g7.py](g7.py) a ovládá se přes
  `bash adn/gpu/g7.sh …` (stroj `adn-g7`). Stačí karta s 24 GB; učí se jen malé hlavičky. Rodina si nese vlastní
  soubor s kódem modelu: skript spustí jen ty dvě verze, které byly před během přečtené (pozná je podle otisku).
- Část série jde zadat i jako první argument: `bash adn/gpu/g4.sh part=b up card=A40 hours=5` je totéž co
  `G4_PART=b bash adn/gpu/g4.sh up card=A40 hours=5` (stejně `g1.sh`, `g1b.sh`, `g2.sh`). Tvar s argumentem je
  potřeba kvůli pravidlu níže: pravidlo příkaz s proměnnou vpředu nepokryje.
- Ovládací skripty karet smí relace spouštět bez potvrzování (majitel, 1. 1. 2027): v
  [.claude/settings.json](../../.claude/settings.json) je povolení jen pro `adn/gpu/g1.sh`, `g1b.sh`, `g2.sh` a
  `g4.sh` (ve tvaru `bash adn/gpu/g4.sh …` nebo `./adn/gpu/g4.sh …`, spouštěno z kořene repozitáře, jako samostatný
  příkaz bez `cd … &&`). Nic dalšího povolené není, ani `g7.sh`: další skript se do seznamu přidá jen s výslovným
  souhlasem majitele s tou konkrétní změnou. Peníze hlídá dál to, co je popsané tady: jen předplacený kredit, strop
  ceny, automatické zastavení.
- Příkaz `fleet` (přes kterýkoli z těch skriptů) jen čte: vypíše všechny stroje na účtu, i cizích sérií, a kolik
  stojí dohromady. Účet smí mít nejvýš 8 karet naráz.
- Nový stroj může chvíli startovat (služba odpovídá 409). Skript na něj čeká asi 10 minut, teprve pak ho smaže a
  zkusí další nabídku (1. 1. 2027 se po 3 minutách zbytečně smazal stroj, který jen ještě startoval).
- Před založením se bez vytvoření čehokoli ověří, že klíč smí stroj založit, řídit a smazat (`probe`).
- Než se na novém stroji cokoli spustí, ověří se, že výpočet kartu opravdu vidí. Stroj s vadnou kartou se hned
  smaže a zkusí se další nabídka (1. 1. 2027 takový stroj přišel: kartu ukazoval, výpočet ji použít nemohl).
- Když klíč nesmí číst nabídku karet, zkoušejí se známé karty v pevném pořadí a cena se kontroluje hned po založení;
  dražší stroj se okamžitě smaže.
- Stroj se nezaloží, když by zůstatek nestačil na celou dobu do automatického zastavení.
- Karta dražší než 0,95 dolaru za hodinu se nevybere (`cap=`).
- Po skončení série stroj počká nejvýš 90 minut na zkopírování výsledků a pak požádá o své zastavení.
- Stroj, na kterém nejdou spouštět příkazy, se hned smaže a zkusí se další nabídka.
- Skript nikde nezapíná automatické dobíjení; utratit jde jen předem vložený kredit.
- Kód, který na stroji běží, se bere z jednoho přesného commitu (zapisuje se do stavu i do výpisu).

Zkouška nanečisto (`python adn/gpu/test_deploy.py openapi.json`, popis rozhraní je na
`https://api.runpod.io/v2/openapi.json`): každý odeslaný požadavek se ověřuje proti zveřejněnému popisu rozhraní a
příkazy pro stroj se skutečně provedou v dočasné složce. Prošlo všech 32 kontrol (deset scénářů). Proti skutečné službě to
vyzkoušené není: co popis rozhraní neříká (skutečné chování obrazu stroje, zastavení stroje jeho vlastním
klíčem), ukáže až první ostré spuštění.
