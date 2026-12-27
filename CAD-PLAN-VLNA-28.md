# MNCAD – vlna 28: tarify, platby a výpočetní server

Zadání majitele 27. 12. 2026: připravit kompletní kód a dokumentaci pro tarify, vědět, kdo platí a kdo ne, a neplatícím
placené věci vypnout. **Server se zatím neobjednává.** Plugin do ChatGPT (placený, nebo veřejný) se rozhodne až potom.
Ceny a obchodní úvahy sem nepatří, repozitář je veřejný. Ceny zadá majitel ve správě tarifů.

## Zásady
1. **O právech rozhoduje server, stránka je jen ukazuje.** Program běží u uživatele, takže co hlídá jen stránka, jde obejít.
   Prodáváme proto to, co běží nebo leží u nás: výpočet, firemní úložiště, dlouhé a neomezené sdílení, podpora.
2. **Zdarma zůstane, co je zdarma dnes** (modely, výkresy, výstupy, kontroly v prohlížeči).
3. **Neplatič o data nepřijde.** Po konci období běží odklad s upozorněním, potom se vypnou placené věci. Data jde dál stáhnout.
4. **Stav se nikde neukládá, počítá se ze zaplaceného období.** Vypnutí ani zapnutí nečeká na žádnou úlohu.
5. **Vše je vypnuté, dokud to majitel nezapne** (`settings.enabled = false`).
6. Hlášení chyb do Supabase funguje ve všech tarifech stejně, i pro výpočet na serveru.

## Stavy firmy
| Stav | Kdy | Co platí |
| --- | --- | --- |
| zdarma | bez firmy nebo tarif Zdarma | základ |
| zkouška | do konce zkušební doby | objednaný tarif |
| zaplaceno | do konce zaplaceného období | objednaný tarif |
| odklad | 14 dní po konci období | objednaný tarif + upozornění s platbou |
| nezaplaceno | po odkladu | tarif Zdarma, data zůstávají |
| zablokováno | ručně správcem s důvodem | tarif Zdarma |

## Body
| Bod | Co | Hotovo, když | Stav |
| --- | --- | --- | --- |
| TA28-01 | Databáze: firmy, lidé, tarify, výzvy k platbě, párování plateb, limity, blokování, záznam změn | `test_cad_billing.sql` projde | **hotovo**, nenasazeno |
| TA28-02 | Přihlášení firem e-mailem (kód, bez hesla), odhlášení, pozvání kolegy | klik PC + telefon proti místní databázi | |
| TA28-03 | Karta „Tarif“ v aplikaci: stav, do kdy, spotřeba, platba s QR kódem, lidé | všech 6 stavů vyfocených PC + telefon | |
| TA28-04 | Správa pro majitele: kdo platí a kdo ne, nová firma, výzva, zaplaceno, blokovat, ceny, zapnutí | celý oběh klikáním | |
| TA28-05 | Nahrání výpisu z banky (CSV, GPC), párování podle symbolu a částky, nespárované k ručnímu přiřazení | výpisy několika bank (umělá data) | |
| TA28-06 | Upozornění e-mailem: výzva, 3 dny před koncem, odklad, vypnuto | nic se nepošle dvakrát; potřebuje poštovní účet od majitele | |
| TA28-07 | Napojení práv: délka a velikost sdílení, firemní úložiště | odmítne server, i když se stránka upraví | |
| TA28-08 | Veřejná stránka s tarify a obchodní podmínky | text schválí majitel (a právník) před zveřejněním | |
| TA28-09 | Platba kartou (Stripe) | až po ručním pilotu, na souhlas majitele | |
| SV28-01 | Výpočetní program s nativním jádrem v balíčku (kontejner), spustitelný i na běžném počítači | sestava 318 MB: otevření, sítě, STEP | |
| SV28-02 | Fronta úloh, práva a minuty (`cad_billing_take_compute`), souběžné relace oddělené, limit paměti na úlohu, zrušení | 30 úloh najednou, jedna spadlá neshodí ostatní | |
| SV28-03 | Rozdělení STEP po dílech na jádra a rozklad na sítě po úrovních (hrubé hned, jemné podle pohledu) | sestava 1 GB bez načtení celá do paměti | |
| SV28-04 | Web: „Spočítat na serveru“, průběh, postupné přibývání modelu | otáčení se nezastaví během stahování | |
| SV28-05 | Úplný MCP: model spočítá server, asistent dostane obrázky, protokol a soubory | stejné zadání přes běžný chat a přes CLI = stejný STEP a výkres | |
| SV28-06 | Shoda jader: paritní sada web × CLI × server | shodné objemy, počty děr, kóty | |
| SV28-07 | Zátěžová zkouška 1 → 3 → 10 GB a výběr stroje podle výsledku | změřené časy a paměť u každé velikosti | |
| SV28-08 | Bezpečnost: data šifrovaně, mazání po dokončení, oddělené firmy, zálohy, GDPR | samostatná kontrola útočníkem | |
| LI28-01 | Uzavření zdrojového kódu a licence (jádro OpenCascade LGPL 2.1: uvést, dát možnost výměny) | před prvním prodejem; rozhodne majitel | |

Pořadí: TA28-02 až 05, potom SV28-01 až 03 (jdou postavit a změřit bez objednání serveru), TA28-07, SV28-04 a 05.

## Co víme o velikosti (změřeno 27. 12. 2026)
Nativní OpenCascade 8.0.1, jeden proces, vývojový stroj se 4 jádry a souběžnou zátěží, umělé sestavy:

| Soubor STEP | Čtení + převod | Sítě | Celkem | Nejvyšší paměť |
| --- | --- | --- | --- | --- |
| 78 MB, 1 402 dílů | 19 s | 6 s | 24 s | 0,9 GB |
| 318 MB, 5 608 dílů | 64 s | 19 s | 83 s | 2,5 GB |

- Čas i paměť rostou zhruba přímo s velikostí. **Odhad, ne měření:** 10 GB v jednom procesu asi 45 minut a 80 GB paměti.
  Zkrátit to mají SV28-03 (víc jader) a uložený výsledek (podruhé se nepočítá znovu).
- Jádro v prohlížeči má strop 4 GB paměti, proto velké sestavy patří na server.
- **Server zrychlí otevření, kolize a výstupy. Plynulé otáčení drží zařízení uživatele**: stránka smí dostat jen tolik
  trojúhelníků, kolik zvládne, a zbytek podle pohledu. Slib „10 GB bez sekání“ se smí dát až po SV28-07.
- Kdyby ani to na slabých počítačích nestačilo, zbývá kreslit na serveru s grafickou kartou a posílat obraz.

## Zapnutí (až to majitel řekne)
1. SQL Editor projektu `qoquknfrhhahlmwznvff`: jednou spustit `supabase-cad/migrations/20261228090000_cad_billing.sql`.
2. Přihlásit se v MNCADu svým e-mailem a v SQL Editoru se zapsat jako správce:
   `insert into cad_billing_private.admins select id from auth.users where email = 'VÁŠ E-MAIL';`
3. Ve správě tarifů zadat ceny, založit první firmu a teprve potom tarify zapnout.
