# Zapnutí vzdáleného MCP serveru MCADu

Server je program `mcad-mcp`, který běží ve vašem Supabase projektu MCADu. Web na adrese `https://www.mnastrojarna.cz/mcp`
mu jen předává dotazy asistentů. Dokud ho nezapnete, stránka „MCAD pro AI asistenty“ ukazuje, že vzdálený server neběží,
a všechno ostatní funguje dál.

Vyberte **jednu** cestu. Doporučená je A: uděláte ji jednou a každá další verze se pak nasadí sama.

## Cesta A – jednou vložit klíč do GitHubu (asi 5 minut)

1. Otevřete <https://supabase.com/dashboard/account/tokens> a přihlaste se účtem, ve kterém vidíte projekt MCADu.
2. Klikněte na **Generate new token**, do jména napište `MCAD MCP`. Přístup omezte na projekt `qoquknfrhhahlmwznvff` a
   zapněte jediné oprávnění: ve skupině **Application services** řádek **Edge Functions** = **Read and write**. Volbu
   „Full access“ nepoužívejte. Potvrďte.
3. Zobrazený text (začíná `sbp_`) zkopírujte. Supabase ho podruhé neukáže. Nikomu ho neposílejte, ani do chatu.
4. Otevřete <https://github.com/mnastrojarna-hub/mnastrojarna-center/settings/secrets/actions/new>.
5. Do pole **Name** napište přesně `SUPABASE_CAD_ACCESS_TOKEN`, do pole **Secret** vložte zkopírovaný text a klikněte na
   **Add secret**.
6. Otevřete <https://github.com/mnastrojarna-hub/mnastrojarna-center/actions/workflows/mcad-mcp-deploy.yml>, vpravo klikněte
   na **Run workflow** a v okénku ještě jednou na zelené **Run workflow**.
7. Do pěti minut má být u běhu zelená fajfka. Pak udělejte [kontrolu](#kontrola).

Takto omezený klíč umí jen nahrát, změnit nebo smazat funkce v tomto projektu (starý typ „Legacy“ má práva celého účtu). Je uložený jen v GitHubu a úloha ho použije jen k nasazení této jedné funkce.
Zrušit ho můžete kdykoli na stránce z kroku 1.

## Cesta B – vložit program ručně (bez klíče, při každé nové verzi znovu)

1. Otevřete <https://www.mnastrojarna.cz/cad/mcp/vlozit.txt>, označte všechno (Ctrl+A) a zkopírujte (Ctrl+C).
2. Otevřete <https://supabase.com/dashboard/project/qoquknfrhhahlmwznvff/functions>.
3. Klikněte na **Deploy a new function** a zvolte **Via Editor**.
4. Do jména funkce napište přesně `mcad-mcp`.
5. V okně s programem smažte ukázku (Ctrl+A, Delete), vložte zkopírovaný text (Ctrl+V) a klikněte na **Deploy function**.
6. Otevřete funkci `mcad-mcp`, kartu **Details** (nebo **Settings**), vypněte **Verify JWT** a uložte. Bez toho by server
   každého odmítl.
7. Udělejte kontrolu.

## Kontrola

Otevřete <https://www.mnastrojarna.cz/mcp?stav>. Správně je tam `"ok":true` a číslo verze.

| Co stránka ukáže | Co to znamená | Co udělat |
| --- | --- | --- |
| `"ok":true` | běží | nic |
| `"error":"http-404"` | funkce v Supabase není nebo se jmenuje jinak | zkontrolujte jméno `mcad-mcp` |
| `"error":"http-401"` | je zapnuté „Verify JWT“ | vypněte ho (cesta B, krok 6) |
| `"error":"curl-…"` | hosting se na Supabase nedovolal | za chvíli zkuste znovu; pokud to trvá, pošlete ten text správci |
| stránka 404 | na webu ještě není nová verze | počkejte na nasazení webu |

## Vypnutí

Na stránce funkcí v Supabase otevřete `mcad-mcp` a dejte **Delete function**. Asistenti dostanou odpověď, že server teď
neběží. Uložená data tím nezmizí, server žádná nemá.
