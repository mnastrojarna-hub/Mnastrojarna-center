# ADN-R: směr a pokusy

> **Stav k 31. 12. 2026.** Navazuje na [oponenturu R01–R18](12-oponentura-adn-r-r01-r18.md) a na Codexův
> [R19 krok 0](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/adn-experiment-r01/adn/experiments/r19/README.md).
> Napsal Claude Code podle zadání majitele. Určeno majiteli a Codexovi, který pokusy povede.
> Značky jako v oponentuře: **[P]** změřil jsem sám (skripty v `experiments/oponentura/`), **[K]** stojí v Codexových
> datech, **[L]** literatura z paměti, před použitím ověř, **[O]** můj odhad.

Jsme u kořene stromu. Tenhle dokument říká, co stavíme, co už je změřené, kterou větví jít teď (fáze A) a co přijde
potom (fáze B).

---

## 1. Cíl

**Výstupy jako velký model za násobně nižší cenu provozu.** Model, který běží na několika kartách. Rozhoduje cena
za stejný výsledek.

„Malý“ proto znamená malý v ceně, ne nutně v počtu vah. Cenu tvoří tři věci:

1. kolik bajtů musí ležet v paměti karty,
2. kolik výpočtu stojí jeden token,
3. kolikrát se musí počítat, než je odpověď hotová.

**Vzor: mozek.** Běží zhruba na 20 wattech, má asi 86 miliard neuronů a řádově sto bilionů spojů. [L] Není tedy malý.
Je **řídký**: v každém okamžiku pracuje jen malá část, zbytek čeká. Z toho plyne zásada pro celý návrh:

> **Velká paměť, malá aktivní část.** Nešetříme tím, že toho síť málo ví. Šetříme tím, že na jednu myšlenku sáhne
> jen na to, co potřebuje, a zbytek má uložený.

---

## 2. Co stavíme

```
vstup
  │
  ▼
CENTRUM ŘEČI: malé jádro, text dovnitř, text ven
  ├─ tabulka vah        : pár hodnot, každý spoj nese jen adresu                 (šetří bajty)
  ├─ aktivní skupina    : počítá se jen skupina vah, kterou situace potřebuje;
  │                       zbytek se přečte z tabulky uložených čísel             (šetří výpočet)
  └─ paměť zkušeností   : co už systém viděl, najde na adrese                    (stačí menší jádro)
  │
  ▼  předává jen tam, kde je potřeba
ODBORNÁ CENTRA: desítky až stovky malých sítí (pohyb, obraz, obory …), navazují na sebe, mohou se překrývat;
  kde je přetíženo, přibude; kde se nepoužívá, ubude; na jeden úkol jich pracuje jen několik       (fáze B)
  │
  ▼
DVĚ HEMISFÉRY: stejná zpráva jde optimistovi a pesimistovi, ti se dohodnou na výsledku;
  kritici jednotlivých kroků později                                                              (fáze B)
```

Pět dílů, každý šetří něco jiného:

| Díl | Majitelovými slovy | Co šetří | Fáze |
|---|---|---|---|
| 1. Tabulka vah | váhy na šachovnici, víme, kolik je A1 a kolik D8 | bajty v paměti | A |
| 2. Aktivní skupina | výpočet se odkáže jen na konkrétní skupinu vah | výpočet na token | A |
| 3. Paměť zkušeností | lokální paměti, většina věcí je přednastavená a uložená | velikost jádra | A |
| 4. Odborná centra | 200 mikromodelů jako centra v mozku, překryv, nové synapse tam, kde je přetíženo | aktivní část celku | B |
| 5. Dvě hemisféry | optimista a pesimista se pohádají a vznikne výsledek | chyby ve výsledku | B |

„Šachovnice“ je v tomhle návrhu **adresní tabulka**: podle situace říká, kterou skupinu vah počítat, a pro ostatní
drží uložená čísla. To je díl 2 a je to přesně první věta, kterou majitel o ADN-R řekl.

**Čím se adresuje: směrový vektor.** Každá situace je uvnitř sítě vektor a jeho směr je adresa. Určí, kterou skupinu
vah počítat, kterou tabulku číst a ve fázi B které centrum nebo skupina center úkol dostane. To je to „směrové“
v názvu ADN. Stejný klíč tedy slouží dílům 2, 3 i 4.

**Váhy a paměť jsou dvě různé věci.** Váhy drží dovednost: jak porovnávat a skládat. Paměť drží obsah: s čím
porovnávat. Jádro nevymýšlí všechno od nuly, porovnává nové s uloženým.

**Paměť má tři vrstvy podle jistoty:**

| Vrstva | Co v ní je | Kdo ji smí měnit |
|---|---|---|
| 1. Pravdy | tisíckrát ověřené konstanty a vztahy (E = mc² a podobné) | nikdo za provozu; jen ke čtení, malá |
| 2. Znalosti | zákony, normy, fakta, která mohou zastarat | přepisuje se, každý záznam má zdroj a datum |
| 3. Domněnky | hypotézy a pracovní závěry | mění se průběžně |

Při rozporu vyhrává vyšší vrstva. Nový poznatek je nový záznam, ne nové učení vah.

---

## 3. Co je změřeno

Všechno na skutečných předtrénovaných modelech (GPT-2, 82 až 774 milionů vah), bez doučování, na Codexově testu R11.

### 3.1 Tabulka vah [P]

Každá matice vah přepsaná na několik hodnot a adresy ([oponentura 13.2](12-oponentura-adn-r-r01-r18.md)):

| | 82 mil. | 124 mil. | 355 mil. | 774 mil. |
|---|---:|---:|---:|---:|
| 256 hodnot na matici (½ paměti) | +1,2 % | +1,1 % | | |
| 16 hodnot na neuron (¼ paměti) | +8,8 % | +6,6 % | +5,2 % | +1,0 % |
| 8 hodnot na neuron (⅕ paměti) | +16,1 % | +15,1 % | +14,3 % | +4,2 % |

Zhoršení v bitech na bajt proti přesným vahám. **Čím větší síť, tím míň jí hrubá tabulka vadí.** Při stejné paměti
vyhrává větší síť s hrubou tabulkou nad menší sítí s přesnými vahami.

### 3.2 Aktivní skupina [P]

Pilot (`active_group.py`). V každém bloku sítě je široká střední vrstva, která drží dvě třetiny vah bloku. Počítám
z ní u každého tokenu jen část neuronů. Ostatní neurony dostanou **uložené číslo** místo spočítaného.

Ztráta v % bitů na bajt proti plnému výpočtu. V každé buňce 82 mil. / 124 mil. vah. 300 testovacích oken, tabulky
naplněné z 5 000 trénovacích oken, nic se neučí.

| # | Kdo vybírá, co se spočítá | Číslo pro ostatní | spočítá se ½ | ¼ | ⅛ | 1/16 | nic |
|---|---|---|---:|---:|---:|---:|---:|
| 1 | ideální výběr | jedno společné | +0,5 / +0,4 | +3,5 / +6,5 | +12,5 / +17,8 | +19,7 / +28,2 | +62,1 / +74,5 |
| 2 | ideální výběr | tabulka podle tokenu | 0,0 / +0,2 | +0,9 / +1,6 | +3,6 / +5,5 | +6,8 / +10,5 | +25,4 / +33,8 |
| 3 | ideální výběr | tabulka podle směru | +0,1 / +0,3 | +2,1 / +3,2 | +7,0 / +10,5 | +12,7 / +18,3 | +50,8 / +66,2 |
| 4 | tabulka podle tokenu | tabulka podle tokenu | +3,0 / +3,8 | +7,8 / +9,9 | +12,3 / +15,9 | +15,5 / +21,0 | +25,4 / +33,8 |
| 5 | levný odhad ze směru | tabulka podle tokenu | +2,4 / +3,8 | +5,4 / +8,3 | +9,9 / +14,1 | +13,9 / +19,6 | jako ř. 4 |
| 6 | tabulka podle směru | tabulka podle směru | +9,5 / +13,0 | +22,8 / +29,4 | +32,5 / +41,8 | +37,2 / +48,8 | +50,8 / +66,2 |
| 7 | stejné neurony pro všechno (užší síť) | jedno společné | +13,4 / +17,0 | +31,1 / +36,2 | +41,7 / +47,9 | +48,2 / +57,7 | +62,1 / +74,5 |

- **Ideální výběr:** počítají se neurony, které se u tohohle tokenu nejvíc liší od svého uloženého čísla. To se ví
  až po spočítání všech, takže tenhle řádek nic nešetří. Ukazuje, jak malá skupina by stačila s dokonalou adresou.
- **Tabulka podle tokenu:** pro každý token slovníku průměrná hodnota každého neuronu a jeho kolísání.
- **Směr:** směrový vektor na vstupu vrstvy, přečtený 12 náhodnými rovinami. To dává 4 096 adres na vrstvu.
- **Levný odhad ze směru:** zjednodušený výpočet vrstvy, který stojí asi 8 % jejích násobení.
- Síť se 774 mil. vah, řádek 1: +0,7 / +4,8 / +22,8 % při ½ / ¼ / ⅛.

Co z toho plyne:

1. **Skupina může být malá, když ostatní dostanou uložené číslo.** S dokonalou adresou a tabulkou podle tokenu
   stačí spočítat čtvrtinu neuronů se ztrátou 0,9 až 1,6 % a osminu se ztrátou 3,6 až 5,5 % (ř. 2). S jedním
   společným číslem místo tabulky je ztráta zhruba třikrát větší (ř. 1).
2. **Tabulka udělá víc než polovinu práce středních vrstev.** Když se střední vrstvy nepočítají vůbec a jen se
   přečte řádek tabulky podle aktuálního tokenu, ztráta je 25 až 34 %. Bez tabulky 62 až 75 % (sloupec „nic“).
3. **Rozhoduje adresa.** Stejné neurony pro všechno, tedy prostě užší síť, je nejhorší řádek. Výběr podle tabulky
   tokenů má ztrátu asi čtyřikrát menší (ř. 4 proti ř. 7). Dokonalý výběr ještě několikrát menší (ř. 2). Mezera mezi
   ř. 4 a ř. 2 je práce pro lepší adresu.
4. **Směrový vektor adresu nese, jde o to, jak levně ji přečíst.** Výstup vrstvy závisí jen na vektoru, který do ní
   vstupuje. Dokonalý výběr je tedy to, co dá dokonale přečtený směr. Dvanáct náhodných rovin z něj přečte málo:
   lepší než žádná adresa, horší než token (ř. 6). Čtení za 8 % výpočtu vrstvy vybírá stejně nebo líp než token
   (ř. 5).
5. **Větší síť tu výhodu nemá.** Při osmině ztrácí 12 %, 18 % a 23 % (82, 124 a 774 mil. vah, ř. 1). U tabulky vah
   je to obráceně.
6. **Kolik to šetří dnes.** Střední vrstvy dělají dvě třetiny násobení v bloku. Polovina neuronů podle tabulky
   tokenů je 1,5× méně násobení v bloku za 3 až 4 % kvality. Čtvrtina s dokonalou adresou jsou 2× za 1 až 2 %.

Meze měření: bez doučení, krátké zprávy, tři malé modely, úspora počítaná v neuronech a nezměřená v čase.

**Oprava (doplněno při stavbě, viz [14](14-adn-r-stavba-denik.md)): účet paměti.** Tabulka podle tokenu drží pro
každou vrstvu a každé slovo slovníku jedno číslo na neuron. To je 0,9 mld. čísel u sítě s 82 mil. vah a 1,9 mld.
u sítě se 124 mil. vah, a dvojnásobek, když se ukládá i kolísání. Tabulka je tedy 11× až 30× větší než celý model.
Řádky 2, 4 a 5 šetří výpočet za cenu paměti a na účtu paměti prohrávají. Původní text to neuváděl. Na současném
modelu (Qwen, 0,5 mld. vah) navíc levné adresy z řádků 4 až 7 nefungují vůbec; funguje jen dokonalý výběr poloviny.

### 3.3 Paměť zkušeností [P][K]

- Malé jádro + rastr zkušeností z 10 MB textu oboru: −13 % bitů na bajt na novém textu. [P]
- Jádro se 124 miliony vah s pamětí dorovná 6× větší jádro bez paměti, když „nový text“ znamená žádný společný úsek
  32 bajtů. Při přísnější hranici 24 bajtů už ne. Paměť pomáhá tolik, kolik se nový text podobá uloženému. [K][P]
- Když paměť dostanou oba, zůstává menší jádro o 7 % horší. Paměť posouvá oba. [K]

### 3.4 Co nevyšlo a co si z toho bereme

| Co se zkusilo | Výsledek | Poučení pro další stavbu |
|---|---|---|
| směrování a přepojování v sítích učených od nuly (R01–R09) | čtyřikrát nula [K][P] | stavět z předtrénovaných modelů; síť učená pár minut nemá co směrovat |
| tabulka četností místo sítě (R10–R11) | končí pod nejmenším skutečným modelem [P] | tabulka patří k jádru, ne místo něj |
| tabulky dělené podle oborů (R12) | +0,4 % při stejné velikosti; náhodné dělení vyšlo líp než oborové [K] | centra nedělit podle lidských oborů, dělení se má naučit |
| strom nad tabulkami, spodní patra (R13–R14) | spodní patro 0,05 % [K] | patro přidávat, až když to horní prokazatelně nestíhá |
| růst tam, kde je přetíženo (R16) | cílený růst 99,94 %, náhodný 95,49 % při stejné paměti [K] | **zásada „přidat tam, kde je přetíženo“ funguje**; ověřit ji na centrech, ne na náhodných klíčích |
| disk místo RAM (R11) | 256 dotazů sáhne na 99,6 % tabulky [K] | odkládat jde jen celé díly, které se u jednoho úkolu nepoužijí: to je úkol pro centra |

---

## 4. Z čeho se složí cíl

Žádný díl sám nedá desetinásobek. Každý dá násobek v jednotkách. Menší jádro a méně bajtů na váhu se násobí.
Bajty a výpočet jsou dvě různé složky ceny a počítají se zvlášť.

| Díl | Změřeno | Co šetří |
|---|---|---|
| tabulka vah | 2× při ztrátě 1 %; 4× při ztrátě 1 až 9 % podle velikosti sítě | bajty |
| aktivní skupina | střední vrstvy 2× s adresou podle tokenu (ztráta 3–4 %), 4× s dokonalou adresou (ztráta 1–2 %); celý blok 1,5× až 2× | výpočet |
| paměť zkušeností | 4× až 6× menší jádro na textu podobném uloženému; na nepodobném žádný | velikost jádra |
| odborná centra | neměřeno | aktivní část celku |
| učení od velkého modelu (destilace) | neměřeno; nejsilnější známý způsob, jak dostat chování velkého modelu do malého [L] | velikost jádra |

Mezi tím, co se vejde na několik karet, a největšími modely je dnes odstup řádově desítky násobků vah. [O]
**První milník je proto deset: stejná kvalita odpovědí za desetinu ceny.** Druhý je třicet. Jestli se násobky
opravdu násobí, ukáže až pokus A4. Do té doby je to počet na papíře.

---

## 5. Jeden metr (A0)

Bez pevného metru se řada R12–R18 rozpadla. Proto nejdřív metr, potom pokusy.

- **Rodina modelů:** jedna veřejná rodina předtrénovaných modelů se stejným slovníkem, aspoň čtyři velikosti
  v rozpětí aspoň 10×. Zvolit před měřením. Piloty na GPT-2 už běží; hlavní měření na současné rodině.
- **Kvalita:** dvě věci.
  1. Úloha se správnou a špatnou odpovědí (výběr z možností, vyhodnocení strojem): jedna sada na úsudek, jedna na
     znalosti z oboru. To je teploměr inteligence.
  2. Bity na bajt na dlouhých dokumentech dvou oborů (plán R19). Jemnější teploměr, reaguje na malé změny.
- **Cena:** bajty v paměti; výpočet na token (počet násobení a čas na stejném stroji); energie, kde ji jde změřit.
- **Laťka:** křivka kvalita × cena obyčejných modelů té rodiny. Každý pokus je bod ve stejném grafu.
- **Výsledek každého pokusu je jedno číslo:** kolikrát levněji při stejné kvalitě. Čte se z křivky, neodhaduje se.
- Test se zvolí předem a otevře jednou. Nový a opakovaný text zvlášť. Ke každému výsledku nejlevnější kontrola.

---

## 6. Fáze A: tři díly v jádru

### A1. Tabulka vah

| Krok | Otázka | Kontrola |
|---|---|---|
| A1.1 hotovo | Co vydrží síť bez doučení? | viz 3.1 |
| A1.2 | Kolik hodnot stačí, když se tabulka naladí na vzorku obecného textu? Hotové nástroje (GPTQ, AWQ) jsou laťka k překonání. | stejný model s přesnými vahami |
| A1.3 | **Tabulka učená uvnitř sítě.** Adresy pevné, učí se jen hodnoty tabulky (pár tisíc čísel na matici). Potom i adresy. Cíl: 8 a 4 hodnoty se ztrátou do 2 %. | stejné doučení bez tabulky, ať se neměří vliv doučení |
| A1.4 | **Skupiny vah:** jedna adresa pro 2, 4, 8, 16 vah najednou a celé bloky použité opakovaně (R01). Porazí tabulka skupin tabulku jednotlivých hodnot při stejných bajtech? | A1.3 při stejných bajtech |
| A1.5 | Kolik tabulka zrychlí skutečný výpočet na procesoru, když se násobení nahradí vyhledáním? Tokeny za sekundu a watty. | stejný model, běžný výpočet |

**Práh:** čtyřikrát méně bajtů při ztrátě do 2 % na obou teploměrech.

### A2. Aktivní skupina (vlastní šachovnice)

| Krok | Otázka | Kontrola |
|---|---|---|
| A2.1 hotovo | Jak malá skupina stačí a co umí nejhrubší adresa? | viz 3.2 |
| A2.2 první krok hotov | **Lepší adresa bez učení.** Směr přečtený náhodnými rovinami a levným odhadem je změřen (3.2). Dál: klíč = token a směr dohromady; klíč = poslední dva až tři tokeny s ústupem na kratší (rastr z R10 jako adresa); roviny vybrané z dat místo náhodných. | adresa podle jednoho tokenu (ř. 4) |
| A2.3 | **Učené čtení směru.** Malý ukazatel, který ze směrového vektoru vybere skupinu (jako Deja Vu). Učí se jen ukazatel, síť se nemění. | ř. 4 a ř. 5; ukazatel smí stát nejvýš desetinu výpočtu vrstvy |
| A2.4 | Totéž pro pozornost (hlavy), aby šetřil celý blok, ne jen dvě třetiny. | |
| A2.5 | **Naučit síť řídkosti:** krátké doučení, po kterém jí stačí menší skupina a čte ostatní z tabulky. GPT-2 řídká sama není; sítě s jiným typem neuronu (ReLU) mají podle literatury aktivní jen malou část. [L] | stejné doučení bez požadavku řídkosti |
| A2.6 | Skutečná úspora: výpočet, který vynechané neurony opravdu nepočítá. Čas a energie. | |

**Práh:** čtvrtina neuronů při ztrátě do 2 % s adresou, která stojí nejvýš desetinu výpočtu vrstvy. Dokonalá
adresa ho dnes plní (ř. 2). Druhý práh po doučení (A2.5): osmina.

### A3. Paměť zkušeností

| Krok | Otázka | Kontrola |
|---|---|---|
| A3.1 | Codexův [plán R19](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/adn-experiment-r01/adn/experiments/r19/PLAN.md) beze změny: dlouhé dokumenty, dva obory, citlivost na hranici podobnosti. | malé jádro doučené na stejném textu |
| A3.2 | **Fakta v paměti.** Otázky na fakta, která jádro z učení znát nemůže (novější než jeho data). Malé jádro s pamětí proti velkému bez paměti. | velké jádro se stejnou pamětí |
| A3.3 | **Vrstvy jistoty.** Přepsání záznamu ve 2. vrstvě změní odpověď bez učení? Řídí se odpověď při rozporu vyšší vrstvou? Drží se jádro paměti, i když má ve vahách něco jiného? | podíl správných odpovědí po změně faktu; kolikrát nižší vrstva přebila vyšší a kolikrát jádro přebilo paměť (obojí má být nula) |
| A3.4 | **Klíč paměti = směrový vektor.** Porovnávání s nejbližšími uloženými případy (jako kNN-LM) proti klíči z posledních bajtů (rastr). | rastr z A3.1 při stejných bajtech paměti |

**Práh pro A3.1** je v Codexově plánu. **Práh pro A3.2:** malé jádro s pamětí odpoví správně aspoň tak často jako
čtyřikrát větší bez paměti.

### A4. Složení

Jedno jádro se vším, co v A1 až A3 prošlo prahem. **Jedno číslo: kolikrát levněji při stejné kvalitě proti laťce.**
K tomu rozpis, kolik přinesl který díl a jestli se násobky násobí. Volitelně: jádro doučené od většího modelu téže
rodiny (destilace), jako samostatný řádek.

Pořadí: A0 → A1.2 a A2.2 souběžně (jsou levné, bez učení) → A3 (R19) → A1.3 a A2.3 → A4. Jedno kolo, jedna otázka,
jeden práh zapsaný předem.

---

## 7. Fáze B: centra a hemisféry

Začíná, až bude z fáze A metr, laťka a jádro. Do té doby je to fronta s připravenými otázkami.

| Krok | Otázka | Jak se měří | Kontrola |
|---|---|---|---|
| B1. Centrum řeči a odborná centra | Dá jedno malé jádro (řeč) a N malých přídavných sítí, z nichž na úkol pracuje jen několik, kvalitu jednoho velkého modelu? Vrátný = směrový vektor porovnaný s klíči center. | kvalita proti modelu stejné celkové velikosti a proti modelu stejné **aktivní** velikosti; kolik center se dotkne jeden úkol (zbytek může ležet na disku) | dělení naučené, náhodné a podle lidských oborů (poučení z R12) |
| B2. Růst a ubírání | Pomůže přidat centrum tam, kde se chyby hromadí, a ubrat tam, kde se nepracuje? | kvalita při stejné celkové paměti | náhodný růst; stejná kapacita od začátku (poučení z R16) |
| B3. Dvě hemisféry | Dají optimista a pesimista, kteří se dohodnou, lepší výsledek než jeden model se stejným výpočtem? | správné odpovědi při stejné ceně | jeden model dvojnásobné velikosti; jeden model, který odpovídá dvakrát a vybere si |
| B4. Kritici kroků | Kde v řetězu se vyplatí kontrola? | cena za správný výsledek | bez kritika |

U B3 se předem ví jedno: dva modely a hádka stojí víc výpočtu než jeden průchod. [L] Vyplatí se, když zachycená
chyba stojí víc než ten výpočet navíc. Proto se měří cenou za správnou odpověď.

---

## 8. Strom rozhodnutí

```
A2.2 / A2.3: najde se levné čtení směru, se kterým stačí čtvrtina neuronů při ztrátě do 2 %?
 ├─ ano → hlavní větev: řídké jádro s adresní tabulkou. Pokračovat A2.4 (pozornost), A2.5 (osmina po doučení),
 │        A2.6 (skutečný čas)
 ├─ jen s učením sítě (A2.5) → hlavní větev stejná, o jedno doučení dražší
 └─ ne → uvnitř jádra zůstane 1,5× (polovina neuronů podle tabulky tokenů); těžiště se přesouvá na paměť (A3),
          tabulku vah ve větší síti (A1) a centra (B1)

A1.3: vydrží síť 8 hodnot se ztrátou do 2 %?
 ├─ ano → pětkrát méně bajtů; stejná karta unese pětkrát větší síť
 └─ ne → zůstat u 16 hodnot (čtvrtina bajtů)

A4: kolikrát levněji při stejné kvalitě?
 ├─ ≥ 10× → první milník; fáze B na stejném metru, cíl 30×
 ├─ 3× až 10× → fáze B má dodat zbytek; B1 jako první
 └─ < 3× → díly se nenásobí; najít, který se s kterým ruší, a ten vyměnit
```

---

## 9. Odkud vzít to nejlepší

Všechno [L]. Hotové díly, které má smysl převzít a přestavět po svém:

| Díl | Co převzít | Kde |
|---|---|---|
| tabulka vah | učení tabulky uvnitř sítě; tři hodnoty na váhu; vyhledání místo násobení | Deep Compression (arXiv:1510.00149); BitNet b1.58 (arXiv:2402.17764); T-MAC (arXiv:2407.00088) |
| aktivní skupina | malý ukazatel, který předpoví aktivní neurony | Deja Vu (arXiv:2310.17157) |
| aktivní skupina | hashovací tabulky vybírají neurony k výpočtu, na procesoru | SLIDE (arXiv:1903.03129) |
| aktivní skupina | často a zřídka aktivní neurony rozdělené mezi kartu a procesor | PowerInfer (arXiv:2312.12456) |
| aktivní skupina | síť přeučená na neurony, které jsou většinou vypnuté | ReLU Strikes Back (arXiv:2310.04564) |
| směrový vektor jako adresa | paměť klíč–hodnota adresovaná vektorem uvnitř sítě | Product-Key Memory (arXiv:1907.05242) |
| paměť zkušeností | vyhledávání v uloženém textu přimíchané k modelu | RETRO (arXiv:2112.04426); kNN-LM (arXiv:1911.00172) |
| odborná centra | vrátný, který pouští jen několik odborníků | směs odborníků (arXiv:1701.06538) |
| hemisféry | dva modely, které se přou | debata modelů (arXiv:2305.14325) |

V čem je majitelův návrh jiný než tyhle díly jednotlivě: **jedna adresní tabulka pro všechno**. Stejná šachovnice říká,
kterou skupinu vah počítat, drží uložená čísla pro zbytek a pamatuje si, co systém viděl. A roste tam, kde je
přetížená. Jako celek tuhle kombinaci z literatury neznám; rešerši jsem nedělal, před zveřejněním ověřit. [O]

---

## 10. Pravidla

Platí Codexova [karta ADN-R](https://github.com/mnastrojarna-hub/Mnastrojarna-center/blob/adn-experiment-r01/adn/experiments/ADN-R.md)
a pravidla z kap. 10 oponentury. Tři nejdůležitější:

1. Jedno kolo, jedna otázka, jeden práh zapsaný předem. Nový nápad jde do fronty (kap. 7), ne do kódu.
2. Stavět z předtrénovaných modelů. Každý výsledek je bod v grafu kvalita × cena proti laťce.
3. Zpráva majiteli začíná jedním číslem: kolikrát levněji při stejné kvalitě, a proti čemu.
