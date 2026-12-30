# Plán experimentu ADN — návrh k probrání

> **Stav: UZAVŘENÁ VĚTEV — plán se neprovádí.** Žádná etapa neproběhla a žádná se nechystá.
> Platný směr: [08-zrcadlo-virtualni-laborator.md](08-zrcadlo-virtualni-laborator.md).

> **Nic z tohoto neběželo.** Byl to návrh k probrání před prvním řádkem modelu. Vychází
> z [oponentury](01-oponentura.md); odkazy „kap.“ bez dalšího míří tam.

## 1. Co chceme zjistit

Po dohledání literatury je otázka užší než v zadání. Že konstrukce „směry skládané ze sdílené
báze + router 2 z 8“ jde natrénovat a jako velká MoE funguje, už je publikováno (IntBMoE, 2026;
kap. 4). Nezodpovězené zůstávají tři věci, v tomto pořadí:

| | Otázka | Hypotézy ze zadání |
| --- | --- | --- |
| **Q1** | Je směrování *funkční* — naučí se router něco, bez čeho je model horší? | H2 |
| **Q2** | Je ADN lepší než obyčejný Transformer **se stejným počtem parametrů a stejným výpočtem**? | H1, H3, H5 |
| **Q3** | Je to díky „směrům“ a sdílené bázi, nebo stačí jednodušší známá věc? | H2, H4 |

H5 (menší jazykový model se stejnými schopnostmi) se dá doopravdy testovat až na reálném textu
(etapa D). H6–H8 (škálování počtu směrů, ADE) jsou odložené — viz kap. 6 oponentury.

## 2. Jedna definice: ADN v0

Tři části zadání popisují tři různé konfigurace. Navrhuji tuto jedinou výchozí; všechno ostatní
je ablace vůči ní. Značení jako v oponentuře.

Pro každou vrstvu, vstup `x` (po normalizaci):

1. **Router.** Skóre směru s je `cos(x, e_s) / τ`, kde `e_s` je naučený klíč směru. Vybere se
   hlavní směr `a` a vedlejší směr `b`; jejich váhy `p_a`, `p_b` dá softmax přes tyto dva.
2. **Matice směru.** `W₁(s) = W₁ + Σ_k α₁[s,k] · U₁ₖ·V₁ₖᵀ` a stejně `W₂(s)` — vzorec ze zadání
   s nízkorozměrnými bázemi.
3. **Výstup** (místo FFN): `y = p_a · W₂(a)·σ(W₁(a)·x) + p_b · W₂(b)·σ(W₁(b)·x)`.

Výchozí hodnoty: **D = 8 směrů, K = 4 báze, r = 8, hlavní + vedlejší směr.** Každá vrstva má
vlastní klíče, koeficienty i báze (lokální generátor podle zadání).

To je doslovné čtení zadání: dvě větve, „vážené sloučení výsledků“. Vedle toho poběží levnější
sestra **ADN-w**, která směry slučuje už ve vahách (`c = αᵀ·p`, pak jediný průchod blokem).
V té se směry zhroutí na K čísel (kap. 3.2), ale jako jediná jde vyrovnat s Transformerem
v parametrech i výpočtu zároveň.

Kolik si která může dovolit (kap. 3.1; Transformer má FFN o 512 neuronech):

| Varianta | Při stejných parametrech | Při stejném výpočtu |
| --- | --- | --- |
| ADN-v0 (dvě větve) | 381 neuronů, výpočet 1,59× | 230 neuronů, parametry 0,63× |
| ADN-w (sloučení ve vahách) | 381 neuronů, výpočet 1,00× | 380 neuronů, parametry 1,00× |

ADN-v0 se proto trénuje dvakrát: jednou vyrovnaná na parametry, jednou na výpočet.

## 3. Co se bude porovnávat

Všechny varianty mají stejné embeddingy, attention, normalizaci i výstup. Liší se **jen blokem
na místě FFN**. Každá se trénuje ve třech velikostech; šířka bloku se nastaví tak, aby seděl
počet parametrů (± 2 %), u variant se dvěma větvemi navíc i tak, aby seděl výpočet.

| Kód | Co to je | K čemu slouží |
| --- | --- | --- |
| **T-GELU** | standardní Transformer | základní kontrolní skupina |
| **T-SwiGLU** | Transformer s hradlovanou FFN (hradlo na každý neuron) | moderní kontrolní skupina |
| **MoE-8/2** | 8 nezávislých úzkých FFN, router vybírá 2 | známý stav techniky; „osm nezávislých matic“ ze zadání |
| **ADN-v0** | podle kap. 2, dvě větve | testovaná věc |
| **ADN-w** | podle kap. 2, sloučení ve vahách | levnější podoba téhož |
| **ADN-spojitá** | stejná stavba jako ADN-v0, ale router vydá koeficienty obou větví přímo, bez tabulky směrů | test T1: mají „směry“ smysl? |
| **ADN-statická** | bez routeru: jedna pevná naučená kombinace bází | má smysl router? (v zadání „bez dynamického routeru“) |
| **ADN-hash** | směr určí pevný hash tokenu | je potřeba směrování *učit*? |
| **ADN-plná** | báze plné hodnosti, matice směrů sestavené jednou na dávku | nízkorozměrné proti plným bázím; při stejných parametrech má blok jen 101 neuronů |
| **ADN-G** | báze sdílené všemi vrstvami | protinávrh z kap. 9: jediná varianta s vestavěnou úsporou parametrů |

Ablace nad ADN-v0 (jedna velikost): počet směrů D ∈ {4, 8, 16}; aktivní směry ∈ {1, 2, 4};
počet bází K ∈ {2, 4, 8}.

Diagnostika bez dalšího tréninku: vyhodnocení ADN-v0 s náhodně zaměněným směrováním (test T2).

## 4. Úlohy

Jeden smíšený dataset; každá sekvence začíná tokenem úlohy.

| # | Úloha | Co zkouší (bod zadání) |
| --- | --- | --- |
| 1 | kopie a obrácení sekvence | paměť |
| 2 | vyhledání hodnoty podle klíče na dálku | vztahy mezi vzdálenými tokeny |
| 3 | modulární aritmetika | jednoduché logické transformace |
| 4 | řetězení přiřazení (`a=3, b=a, c=b, c=?`) | kombinování více informací |
| 5 | počítání a parita s podmínkou | několik současných vztahů |
| 6 | přepínání pravidel: stejná data, jiná operace podle tokenu úlohy | sem míří směrování nejpříměji (kap. 3.5) |
| 7 | zapamatování náhodné tabulky → bity na parametr | kapacita (test T4, hypotéza H3) |

- Obtížnost se nastaví **jen podle T-GELU** tak, aby končil mezi 60 a 90 %, a pak se zmrazí.
  Jinak hrozí, že všechno skončí na 100 % a není co porovnávat.
- Trénovací, validační a testovací sada z různých seedů. Testovací sada má navíc část s delšími
  sekvencemi, než byly v tréninku (zobecnění).
- Reálný text přijde až v etapě D.

## 5. Jak se bude měřit

- **Hlavní metrika:** testovací loss, průměr přes úlohy 1–6. Vedlejší: přesnost po úlohách,
  rychlost učení (kroky do 90 % přesnosti), zobecnění na delší sekvence.
- **Parametry:** přesný počet. **Výpočet:** násobení na token spočtená analyticky, ověřená
  profilerem.
- **Čas a tokeny za sekundu:** uvedu, ale jen orientačně (sdílený procesor bez GPU). VRAM tu
  měřit nejde.
- **Ladění:** každá varianta dostane stejnou mřížku learning rate (3 hodnoty, 1 seed, výběr na
  validaci). Teprve potom 5 seedů s vybranou hodnotou.
- **Seedy párově:** stejná data a stejné pořadí dávek pro všechny varianty.
- **Jeden tréninkový skript** pro všechny varianty; varianta se volí konfigurací.
- **Router:** efektivní počet směrů (exponenciála entropie průměrného vytížení), entropie na
  token, podobnost řádků α a klíčů, vzájemná informace mezi směrem a úlohou, test záměnou.

## 6. Kritéria předem

Návrh čísel. Smysl je v tom, že budou zapsaná a commitnutá **před** prvním během — datum commitu
je doklad, že se neupravovala podle výsledku.

| Test | Projde, když… | Padá, když… |
| --- | --- | --- |
| **T1 Směry** | ADN-v0 je lepší než ADN-spojitá o víc než 2 směrodatné chyby rozdílu | ADN-spojitá je stejná nebo lepší |
| **T2 Směrování** | záměna směrování zhorší loss aspoň o 5 % **a** ADN-v0 je lepší než ADN-statická o víc než 2 směrodatné chyby | záměna zhorší loss o méně než 1 % |
| **T3 Efektivita** | ADN (v0 nebo w) proti *lepší z* T-GELU a T-SwiGLU: ve srovnání při stejných parametrech **i** při stejném výpočtu neprohraje (rozdíl do 1 %) a aspoň v jednom z nich vyhraje o 3 % a víc než 2 směrodatné chyby — a to aspoň ve 2 ze 3 velikostí | v obou srovnáních je rozdíl pod 1 % nebo v neprospěch ADN |
| **T4 Kapacita** | ADN-v0 uloží aspoň o 10 % víc bitů na parametr než T-GELU | rozdíl je pod 5 % |

Cokoli mezi „projde“ a „padá“ je **nelze rozhodnout**. Zpráva použije kategorie ze zadání:
potvrzeno / nepotvrzeno / vyvráceno / nelze rozhodnout — pro každý test zvlášť.

Poctivá poznámka: pět seedů a práh dvou směrodatných chyb je úroveň průzkumu, ne publikace.
Stačí na rozhodnutí „pokračovat, nebo ne“.

## 7. Etapy a brány

| Etapa | Obsah | Rozsah | Brána k další etapě |
| --- | --- | --- | --- |
| **0** | probrat tento plán; zapsat a commitnout kritéria | — | shoda na plánu |
| **A** | kontrolní model, úlohy, počítadla parametrů a výpočtu, testy správnosti; změřit rychlost; nastavit obtížnost | asi 10 krátkých běhů | kontrolní model se učí, testy procházejí |
| **B** | **rozhodovací minimum:** T-GELU, T-SwiGLU, ADN-v0 (vyrovnaná na parametry i na výpočet), ADN-w, ADN-spojitá, ADN-statická × 1 velikost × 5 seedů; test záměnou | 35 běhů + asi 20 na ladění | projde T2, nebo je ADN aspoň na úrovni kontrolní skupiny |
| **C** | plná matice: všechny varianty × 3 velikosti × 5 seedů; ablace; T4 | 200–250 běhů | T3 |
| **D** | malý reálný text (znakový nebo malý slovník) | podle hardwaru | — |
| **E** | odloženo: škálování počtu směrů, ADE | — | jen po úspěchu C nebo D |

- **Pravidlo zastavení:** když v etapě B padne T2 a ADN-v0 je zároveň horší než kontrolní
  skupina, etapa C se nespouští. Sepíše se závěr a tím to končí.
- Po každé etapě krátká zpráva do `docs/` a výsledky (tabulky, grafy) do repozitáře.
- **Testy správnosti v etapě A:** ADN s α = 0 dává stejný výstup jako Transformer; rychlý
  nízkorozměrný výpočet dává stejný výsledek jako explicitně sestavená matice `W(s)`; počítadla
  parametrů a výpočtu sedí s tabulkami v kap. 3.1; každý model se umí přeučit na jednu dávku.

## 8. Hardware

Zjištěno 30. 12. 2026 v tomto prostředí:

| | |
| --- | --- |
| Procesor | 4 jádra (Xeon 2,3 GHz) |
| Paměť | 15 GB |
| GPU | žádné |
| Python | 3.13; numpy je, PyTorch není nainstalovaný, ale verze pro procesor jde stáhnout |

- **Co tu jde:** modely řádu 0,1–2 mil. parametrů (šířka 64–192, 2–4 vrstvy), syntetické úlohy,
  etapy A–C. Rychlost zatím neznám — změřím ji v etapě A a teprve pak dám odhad v hodinách.
- **Co tu nejde:** jazykové benchmarky, perplexita na velkém korpusu, měření VRAM a rychlosti
  na GPU, cokoli nad jednotky milionů parametrů.
- Prostředí se po nečinnosti ruší. Běhy proto musí být krátké a výsledky se ukládají do gitu
  průběžně.
- S grafickou kartou (vlastní počítač nebo pronajatá) by etapa D šla v rozumné velikosti —
  desítky milionů parametrů na malém textovém korpusu.

## 9. Struktura projektu

    adn/
      README.md
      docs/           zadání, oponentura, plán, později zprávy z etap
      tools/          overeni_identit.py (ověření matematiky z oponentury)
      adn/            balíček v Pythonu
        models/       transformer.py, bloky.py (všechny varianty bloku na místě FFN)
        data/         ulohy.py (generátory úloh se seedy)
        train.py      jeden tréninkový skript pro všechny varianty
        eval/         benchmark.py, routing_analysis.py, ablation.py
      configs/        jedna konfigurace na variantu a velikost
      tests/          testy správnosti z etapy A
      results/        tabulky (CSV/JSON) — v repozitáři
      plots/          grafy — v repozitáři
      checkpoints/    váhy — mimo repozitář

Odchylky od struktury v zadání a proč:

- složka `adn/` místo `ADN_EXPERIMENT/` — krátký název ve stylu ostatních složek repozitáře;
- **jeden** `train.py` místo `train_transformer.py` a `train_adn.py` — dva skripty jsou dvě
  místa, kde se obě větve mohou nepozorovaně rozejít (kap. 5, bod 7);
- váhy modelů se do gitu neukládají.

Projekt je samostatný: nic z něj nepoužívá CRM ani web a nic se z něj nenasazuje. Později ho jde
vyčlenit do vlastního repozitáře i s historií (`git subtree split --prefix=adn`).

## 10. Co teď není v rozsahu

- hypotézy H6–H8, „Adaptive Direction Scaling“ a ADE;
- 64 až 400 směrů (kromě ablace 4 / 8 / 16);
- hlavní + čtyři vedlejší větve jako výchozí nastavení (v ablaci 1 / 2 / 4 aktivní směry jsou);
- optimalizace inference na GPU;
- jazykové benchmarky.

Nic z toho nezahazuji. Jen to nemá smysl stavět, dokud neprojde etapa B.

## 11. Co bylo potřeba rozhodnout

> **Stav 30. 12. 2026:** otázky 1 a 2 autor zodpověděl. Původní představa a její rozbor jsou
> v [03-puvodni-myslenka.md](03-puvodni-myslenka.md); cíl je „něco nového s dramatickým úspěchem,
> jinak nic“. Z rozboru plyne doporučení do ADN neinvestovat a autor poté rozhodl jinak postavit
> celý projekt (dokument 08). Etapy A–E se neprovádějí; zbylé otázky jsou bezpředmětné.

1. **Co sis pod „směrem“ představoval původně** — než to GPT přeložilo do vzorce? Věta „směry
   nejsou pevně definované geometrickým útvarem“ naznačuje prostorovou představu. Oponentura
   kritizuje ten překlad; jestli byla původní myšlenka jiná, popiš ji vlastními slovy a rozbor
   udělám znovu nad ní.
2. **Cíl.** Rychlá odpověď „má to cenu?“, učební projekt, nebo ambice publikovat či chránit?
   Podle toho se liší nutná přísnost i rozsah. Pro publikaci je po IntBMoE laťka novosti vysoko.
3. **Rozsah prvního kola.** Doporučuji etapy A + B (rozhodovací minimum) a o etapě C rozhodnout
   až podle výsledku.
4. **Kritéria v kap. 6.** Souhlasíš s prahy, nebo je chceš přísnější či volnější? Po prvním běhu
   se už měnit nemají.
5. **Protinávrh ADN-G** (báze sdílené mezi vrstvami) — zařadit do etapy C?
6. **Hardware.** Zůstat tady na procesoru, nebo je k dispozici počítač s grafickou kartou pro
   etapu D?
