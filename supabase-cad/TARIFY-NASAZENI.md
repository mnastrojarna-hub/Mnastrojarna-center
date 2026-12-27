# Tarify MNCADu: zapnutí krok za krokem

> **Rozpracováno, zatím nepoužívejte.** Přihlášení se mění z kódu na heslo a firemní klíč (CAD-PLAN-VLNA-28.md, Změna zadání).

Návod pro majitele. Dokud neuděláte krok 6, nikdo jiný nic nového neuvidí. Vypnout jde kdykoli (poslední kapitola)
a nic se tím nesmaže. Web s tarify musí být nejdřív nasazený (větev sloučená a nahraná jako obvykle).

Projekt Supabase: **qoquknfrhhahlmwznvff** (samostatný projekt MNCADu, ne CRM).

## 1. Databáze (jednou, asi 2 minuty)

1. Otevřete [SQL Editor](https://supabase.com/dashboard/project/qoquknfrhhahlmwznvff/sql/new).
2. Zkopírujte celý soubor [20261228090000_cad_billing.sql](migrations/20261228090000_cad_billing.sql), vložte ho a dejte **Run**.
3. Má se objevit `Success. No rows returned`. Druhé spuštění skončí chybou, že schéma už existuje. To je v pořádku.

## 2. Pošta s kódem (jednou)

Přihlašuje se kódem z e-mailu. Supabase posílá výchozí poštou jen pár zpráv za hodinu a jen lidem z vašeho projektu, proto
potřebuje vaši schránku. Bez tohoto kroku se firmy nepřihlásí.

1. **Authentication → Emails → SMTP Settings:** zapněte *Custom SMTP* a vyplňte schránku od svého poskytovatele (server, port,
   jméno, heslo, adresa a jméno odesílatele). Heslo zadejte jen tam, nikomu ho neposílejte.
2. **Authentication → Emails → Templates:** v šablonách **Magic Link** i **Confirm signup** nahraďte text tímto
   (první přihlášení posílá jednu, další druhou):
   ```html
   <h2>MNCAD: kód pro přihlášení</h2>
   <p>Váš kód: <strong style="font-size:24px">{{ .Token }}</strong></p>
   <p>Opište ho do programu. Nikomu ho neposílejte. Pokud jste se nepřihlašovali, zprávu smažte.</p>
   ```
   Předmět: `Kód pro přihlášení do MNCADu`. Důležité je `{{ .Token }}`; výchozí šablona ho nemá a přišel by jen odkaz.
3. **Authentication → Sign In / Providers → Email:** má být zapnutý, kód 6 číslic, platnost 3600 s nebo méně.
   Povolená musí zůstat registrace nových uživatelů (*Allow new users to sign up*).

## 3. Vaše přihlášení a správa

1. Otevřete <https://www.mnastrojarna.cz/cad?tarif=1>, napište svůj e-mail, opište kód. Tahle adresa funguje i při vypnutých tarifech.
2. V SQL Editoru se zapište jako správce (e-mail malými písmeny):
   ```sql
   insert into cad_billing_private.admins select id from auth.users where email = 'VÁŠ E-MAIL';
   ```
   Má vypsat `INSERT 0 1`, nebo `Success`. Když nic nepřidá, ještě jste se nepřihlásili (bod 1).
3. Stránku znovu načtěte. Na kartě **Tarif** je tlačítko **Správa tarifů…**.

## 4. Účet a ceny

**Správa tarifů → Ceny a zapnutí:** zadejte číslo účtu (`předčíslí-číslo/banka`, překlep program pozná) a ceny za měsíc bez DPH.
Sazbu DPH určí účetní; u každé výzvy ji jde přepsat, předvyplněno je 21 %.

## 5. Zkouška na sobě

1. **Firmy → Nová firma** se svým druhým e-mailem, zkušební doba 0, a **Vystavit výzvu**.
2. **Ceny a zapnutí → Tarify jsou vypnuté** přepněte a potvrďte. Od této chvíle vidí tarify jen přihlášení a ti, kdo přijdou adresou
   s `?tarif=1`; v programu to ostatním nic neukáže, dokud se neudělá krok 6.
3. V jiném prohlížeči se přihlaste druhým e-mailem. Uvidíte „Nezaplaceno“ a QR kód. Naskenujte ho bankou a zkontrolujte účet, částku
   a symbol; platit nemusíte.
4. Výzvu ve správě zrušte.

## 6. Zapnutí pro všechny

Napište Claudovi: **„zapni tarify v MNCADu“**. Změní `BILLING_READY` v `website/src/cad/w28tarify/config.ts` na `true`, doplní otázku
níž do nápovědy, sestaví a nasadí web. Karta Tarif se pak ukáže v Nastavení každému. První firmy můžete zkusit i bez tohoto kroku,
stačí jim poslat adresu s `?tarif=1`.

Text do Častých otázek (`CAD_FAQ` v `website/src/content/cad-docs.ts`):
> **K čemu je v Nastavení karta Tarif?** Co je v programu zdarma, zůstává zdarma i bez přihlášení. Tarif je pro firmy a přidává věci,
> které běží na našem serveru. Přihlásíte se e-mailem a kódem, bez hesla. Na kartě vidíte, do kdy je zaplaceno, co je k úhradě
> (s QR kódem) a kdo do firmy patří. Po konci období program upozorní a teprve potom vypne placené věci; data zůstanou.

## Co děláte každý měsíc

1. **Vystavit výzvu** firmám, kterým končí období. Tlačítko **Kopírovat pro e-mail** připraví text s údaji, pošlete ho svou poštou
   (program zatím e-maily sám neposílá, bod TA28-06). Výzva není daňový doklad, fakturu vystaví účetnictví.
2. Z banky stáhnout pohyby (CSV nebo GPC/ABO) a nahrát je v části **Platby**. Program předvybere platby tarifů; ostatní platby se
   nikam neposílají. Stejný výpis jde nahrát víckrát.
3. Zkontrolovat **Nespárované platby**: přiřadit k výzvě, nebo označit **Nepatří sem**. Přiřazení nejde vzít zpět.

Nahoře ve správě je vidět, kolik firem platí, dluží, zkouší nebo stojí. Kdo nezaplatí, tomu se po 14 dnech odkladu placené věci vypnou
samy a po zaplacení se samy zapnou. **Zablokovat** je jen pro výjimky; důvod firma uvidí.

## Když něco nejde

| Co se děje | Co s tím |
| --- | --- |
| „Tarify na serveru ještě nejsou připravené“ | chybí krok 1 |
| kód nepřišel | krok 2, spam, Authentication → Logs |
| v e-mailu je jen odkaz bez kódu | v šabloně chybí `{{ .Token }}` (krok 2) |
| nevidím Správu tarifů | krok 3; e-mail v příkazu musí být stejný a malými písmeny |
| výpis nejde přečíst | zkuste z banky druhý formát (CSV ↔ GPC); vzorek bez osobních údajů pošlete Claudovi |
| u firmy není účet ani QR kód | krok 4 |

## Vypnutí

**Správa tarifů → Ceny a zapnutí →** přepínač. Tarify zmizí všem a placené věci se zastaví i těm, kdo mají zaplaceno. Firmy, platby
i ceny zůstanou uložené. Nouzově v SQL Editoru: `update cad_billing_private.settings set enabled = false;`

Kdo co kdy změnil: `select at, what, data from cad_billing_private.log order by id desc limit 50;`

## Pro vývoj

Zkouška databáze: `supabase-cad/tests/test_cad_billing.sql` na PostgreSQL 16 (role `anon`, `authenticated`, `service_role`, schéma `auth`
s `users` a `auth.uid()`). Celý oběh klikáním: `website/e2e/cad-w28-tarify.e2e.cjs`; bránu nad místní databází dělá
`website/e2e/lib/fake-billing.cjs`. Aplikaci na ni přepne `window.__mncadBilling = "http://127.0.0.1:…"`, jiná než místní adresa neplatí.
