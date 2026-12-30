# Účty a licence MCADu: zapnutí krok za krokem

Návod pro majitele. Dokud v CRM nepřepnete hlavní vypínač (krok 6), nikdo v MCADu nic nového neuvidí. Vypnout jde kdykoli
a nic se tím nesmaže. Web i CRM s touto větví musí být nejdřív nasazené.

Projekt Supabase: **qoquknfrhhahlmwznvff** (samostatný projekt MCADu, ne databáze CRM).

## 1. Databáze (jednou, asi 2 minuty)

1. Otevřete [SQL Editor](https://supabase.com/dashboard/project/qoquknfrhhahlmwznvff/sql/new).
2. Zkopírujte celý soubor [20261228090000_cad_billing.sql](migrations/20261228090000_cad_billing.sql), vložte ho a dejte **Run**.
3. Má se objevit `Success. No rows returned`. Druhé spuštění skončí chybou, že schéma už existuje. To je v pořádku.

## 2. Klíč správy pro CRM (jednou)

1. Ve stejném SQL Editoru spusťte:
   ```sql
   select cad_billing_private.new_admin_key('CRM');
   ```
   Ukáže se klíč `mncad_admin_…`. Podruhé ho nikdo nezobrazí; když ho ztratíte, spusťte příkaz znovu, starý tím přestane platit.
2. Ve Vercelu u projektu CRM otevřete **Settings → Environment Variables**, přidejte `MNCAD_ADMIN_KEY` a vložte klíč. Zaškrtněte
   *Sensitive* a jen prostředí *Production*. Potom dejte **Redeploy**.
3. Klíč nikomu neposílejte, ani Claudovi, a nedávejte ho do repozitáře. Otevírá jen firmy, platby a vypínač, k modelům zákazníků nevede.

Po přihlášení do CRM jako super admin přibude v části Správa záložka **MCAD**. Obchodník ani zaměstnanec ji nevidí.

## 3. Přihlašování zákazníků (jednou)

V Supabase projektu MCADu:

1. **Authentication → URL Configuration:** *Site URL* `https://www.mnastrojarna.cz/cad?ucet=1`, do *Redirect URLs* přidejte
   `https://www.mnastrojarna.cz/cad?ucet=1`, `https://www.mnastrojarna.cz/en/cad?ucet=1` a `https://www.mnastrojarna.cz/de/cad?ucet=1`.
2. **Authentication → Sign In / Providers → Email:** zapnuto, *Allow new users to sign up* zapnuto, *Minimum password length* 10.
3. **Pošta.** Supabase bez vaší schránky posílá zprávy jen lidem z projektu. Vyberte jedno:
   - **S poštou (doporučeno):** **Authentication → Emails → SMTP Settings → Custom SMTP** a údaje schránky. Nechte zapnuté
     *Confirm email*. Funguje potvrzení účtu i zapomenuté heslo.
   - **Zatím bez pošty:** *Confirm email* vypněte. Registrace a přihlášení fungují, zapomenuté heslo ne.

## 4. Účet, ceny a vaše vlastní licence

V CRM na záložce **MCAD** (hlavní vypínač zůstává vypnutý):

1. **Ceny:** číslo účtu pro platby a ceny tarifů za měsíc bez DPH. Sazbu DPH určí účetní; předvyplněných 21 % jde u každé výzvy přepsat.
2. **Firmy → Nová licence:** vaše firma, tarif **Bez omezení**, platnost **bez konce, bez platby**. Klíč si uložte, podruhé se neukáže.

## Kdo MCAD používá (počítadlo)

Karta **MCAD → Kdo používá** ukazuje lidi a agenty, kteří v MCADu něco udělali, po dnech, týdnech a měsících. Potřebuje ve Vercelu
proměnnou `MCAD_POCITADLO_KLIC` s klíčem přehledu (stačí i celý tajný odkaz) a **Redeploy**.

## 5. Kdy se to dá vyzkoušet

Zákaznická část se ukáže, až je vypínač zapnutý, a to všem. Vyzkoušejte ji proto hned po zapnutí a při potížích zase vypněte.

## 6. Zapnutí

Záložka **MCAD → Zapnout…** Do minuty se v MCADu objeví v Nastavení karta **Můj účet**, i na otevřených stránkách. Potom:

1. Otevřete <https://www.mnastrojarna.cz/cad?ucet=1>, dejte **Nemám účet**, vyplňte e-mail, heslo a svůj firemní klíč.
   Má se ukázat „Platí bez časového omezení“.
2. Založte zkušební firmu s druhým e-mailem, vystavte jí výzvu, připojte se jejím klíčem v jiném prohlížeči a v CRM ho označte jako
   **kontakt pro platby**. Uvidí QR kód: naskenujte ho bankou a zkontrolujte účet, částku a symbol; platit nemusíte. Výzvu pak zrušte.

## Nový zákazník

1. **Nová licence** (firma, e-mail, tarif, počet lidí, platnost) a **Kopírovat klíč s návodem**; pošlete ho firmě svou poštou.
2. Každý z firmy si založí účet a klíč jednou zadá. Potom se přihlašuje e-mailem a heslem.
3. U člověka, který má platit, zaškrtněte **kontakt pro platby**. Jen on uvidí výzvu a QR kód, ostatní se dočtou, na koho se obrátit.

## Co děláte každý měsíc

1. **Vystavit výzvu** firmám, kterým končí období. **Kopírovat pro e-mail** připraví text, pošlete ho svou poštou (program zatím
   e-maily sám neposílá, bod TA28-06). Výzva není daňový doklad, fakturu vystaví účetnictví.
2. **Platby → Vybrat výpis…:** pohyby z banky (CSV nebo GPC/ABO). Program předvybere platby licencí; ostatní se nikam neposílají.
   Stejný výpis jde nahrát víckrát.
3. **Nespárované platby:** přiřadit k výzvě, nebo označit **Nepatří sem**. Spletené přiřazení opraví
   **Přiřazené platby → Vrátit…** (vždy od nejnovější platby firmy).

Kdo nezaplatí, tomu se po 14 dnech odkladu placené věci vypnou samy a po zaplacení se samy zapnou. **Zablokovat** je jen pro výjimky;
důvod firma uvidí. Odejde-li z firmy člověk, odeberte ho a vydejte **Nový klíč**; ostatní zůstanou připojení.

## Když něco nejde

| Co se děje | Co s tím |
| --- | --- |
| záložka MCAD píše, že chybí klíč správy | krok 2; po přidání proměnné je potřeba Redeploy |
| „Klíč správy MCADu neplatí“ | ve Vercelu je starý klíč, vydejte nový (krok 2) |
| „je v MNCAD_ADMIN_KEY něco jiného než klíč“ | klíč se nezkopíroval celý; vložte ho znovu a dejte Redeploy |
| „ještě není migrace licencí“ | chybí krok 1 |
| zákazníkovi nepřišel e-mail | krok 3, spam, v Supabase Authentication → Logs |
| odkaz z e-mailu otevře jinou stránku | krok 3, bod 1 |
| výpis nejde přečíst | zkuste z banky druhý formát (CSV nebo GPC); vzorek bez osobních údajů pošlete Claudovi |
| u firmy není QR kód | chybí číslo účtu (krok 4) nebo nikdo není kontakt pro platby |

## Vypnutí

Záložka **MCAD → Vypnout…** Do minuty zmizí přihlášení všem a placený výpočet se zastaví i firmám, které mají zaplaceno. Firmy,
platby i ceny zůstanou uložené, po zapnutí se nikdo nemusí znovu registrovat. Nouzově v SQL Editoru:
`update cad_billing_private.settings set enabled = false;`

Zneplatnění klíče správy: `delete from cad_billing_private.admin_keys;`. Kdo co kdy změnil, je v části **Záznam**.

## Pro vývoj

- Databáze: `supabase-cad/tests/run-billing.sh` (jednorázová místní databáze PostgreSQL 16, i souběh dvou lidí na poslední místo).
- MCAD klikáním: `website/e2e/cad-w28-tarify.e2e.cjs`; bránu nad místní databází dělá `website/e2e/lib/fake-billing.cjs`. Aplikaci na ni
  přepne `window.__mcadBilling = "http://127.0.0.1:…"`, jiná než místní adresa neplatí.
- CRM klikáním: `tools/e2e/mcad.cjs`. Jinou databázi licencí nastaví `MNCAD_DB_URL` (výchozí je projekt výše).
