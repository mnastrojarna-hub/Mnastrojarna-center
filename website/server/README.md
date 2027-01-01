# Výpočetní server MCADu

Počítá modely, výkresy a výrobní balíky stejným programem jako příkaz `mcad`, takže výsledek je stejný jako na webu.
Každá úloha běží ve vlastním uzavřeném procesu. Server sám nikam nevolá kromě databáze účtů MCADu a příjmu hlášení chyb.

## Zkusit na vlastním počítači (Linux, asi 5 minut)

Potřebujete Node.js 22. Ve složce `website/`:

```bash
npm ci
node scripts/cad-cli-build.mjs && node scripts/cad-server-build.mjs
export MCAD_SERVER_AUTH=mistni
node server/dist/server.mjs uzivatel --firma zkouska --jmeno jana   # ukáže klíč uživatele, jen jednou
node server/dist/server.mjs                                         # běží na http://127.0.0.1:8790
```

V druhém okně (místo `KLIC` vložte klíč):

```bash
curl -H "Authorization: Bearer KLIC" -H "Content-Type: application/json" http://127.0.0.1:8790/v1/jobs \
  -d '{"script":"nový díl \"Deska\"\nkvádr 100 60 12\ndíra 9 skrz v 12 12","formats":"step,pdf,dxf"}'
curl -H "Authorization: Bearer KLIC" "http://127.0.0.1:8790/v1/jobs/ČÍSLO?wait=30"
```

Na Windows a macOS nejde úlohy oddělit jádrem systému. Jen pro vlastní zadání na vlastním počítači jde server spustit
s `MCAD_SERVER_WEAK_ISOLATION=ano` a `MCAD_SERVER_PLAIN_WORK=ano`; jinam než na 127.0.0.1 se v tomto režimu nespustí.
Ubuntu 24.04 a novější oddělení obyčejným uživatelům zakazuje. Povolí ho správce stroje:
`sudo sysctl kernel.apparmor_restrict_unprivileged_userns=0` (natrvalo v `/etc/sysctl.d/`).

## Kontejner

```bash
docker build -t mcad-server -f server/Dockerfile server/dist
```

Spuštění je v `compose.yml`. Čtyři volby, bez kterých se server odmítne spustit nebo bude mít málo místa:

| Volba | Proč |
| --- | --- |
| `seccomp=seccomp.json` | výchozí pravidla Dockeru zakazují oddělit úlohu; náš soubor to povolí a zakáže nebezpečná volání jádra |
| `systempaths=unconfined` | každá úloha potřebuje vlastní `/proc`; server sám běží bez práv správce |
| `apparmor=unconfined` | jen na strojích s AppArmorem (Ubuntu, Debian), jinak zakáže připojení složek |
| `shm_size` | rozdělané úlohy leží jen v paměti; počítejte 1 GB na úlohu běžící naráz |

Kontejner běží pod obyčejným uživatelem a bez zvláštních práv. Nikdy mu nedávejte `--privileged` ani přístup k Dockeru.

## Spuštění naostro

1. Databáze: po `20261228090000_cad_billing.sql` spusťte `supabase-cad/migrations/20270101090000_cad_server.sql`, potom
   `select cad_billing_private.new_server_key('vypocet-1');`. Klíč se ukáže jen jednou; uložte ho do `tajne/db-klic`.
2. Šifrovací klíč: `docker run --rm mcad-server node /opt/mcad-server/server.mjs novy-klic > tajne/klic`. Zálohujte ho
   mimo server. **Bez něj nejde rozdělané ani hotové úlohy přečíst.**
3. Oba soubory: `chmod 400`, vlastník uživatel 1000. Do repozitáře ani do zprávy nepatří.
4. V `.env` nastavte `MCAD_SERVER_PUBLIC_URL`, `MCAD_SERVER_LOAD_KEY` a `MCAD_SERVER_BEHIND_PROXY=ano`.
5. Před server dejte HTTPS bránu, která posílá hlavičku `X-Forwarded-For` a pustí tělo do 300 MB a čekání na odpověď 90 s.
6. Tarify musí být v CRM zapnuté. Dokud nejsou, server každému odpoví, že výpočet zatím není k dispozici.

Aktualizace: nový obraz, `docker compose up -d`. Rozdělané úlohy po startu pokračují od posledního uloženého bodu; i po tvrdém pádu se
znovu počítá nejvýš asi posledních 15 s. Nad jednou složkou dat smí
běžet jen jeden server.

## Nastavení (proměnné prostředí)

Ke každému klíči jde místo hodnoty dát cestu k souboru: `…_KEY_FILE`.

| Proměnná | Výchozí | Význam |
| --- | --- | --- |
| `MCAD_SERVER_AUTH` | `supabase` | `supabase` = účty MCADu, `mistni` = soubor uživatelů |
| `MCAD_SERVER_HOST`, `_PORT` | 127.0.0.1, 8790 | kde poslouchá |
| `MCAD_SERVER_PUBLIC_URL` | podle adresy | adresa v odkazech ke stažení |
| `MCAD_SERVER_ORIGINS` | web MCADu | které weby smějí server volat z prohlížeče |
| `MCAD_SERVER_KEY` | místně se vytvoří | šifrovací klíč, 32 bajtů v base64 |
| `MCAD_SERVER_DB_KEY` | | klíč serveru z databáze; bez něj se nevyužité minuty nevracejí |
| `MCAD_SERVER_LOAD_KEY` | | klíč k `/v1/load`; bez něj měření po síti nejde číst |
| `MCAD_SERVER_HOME`, `_DATA` | `~/.mcad-server` | nastavení a šifrovaná data |
| `MCAD_SERVER_WORK` | `/dev/shm/mcad-server` | pracovní složka v paměti |
| `MCAD_SERVER_SLOTS`, `_FIRM_SLOTS` | počet jader, polovina | úloh naráz celkem a na firmu |
| `MCAD_SERVER_QUEUE` | 100 | čekajících úloh na firmu |
| `MCAD_SERVER_MEMORY_MB`, `_JOB_MB` | paměť bez 1 GB, 4096 | paměť pro úlohy celkem a strop jedné |
| `MCAD_SERVER_JOB_MINUTES` | 15 | nejdelší výpočet |
| `MCAD_SERVER_JOB_OUT_MB`, `_UPLOAD_MB` | 1024, 300 | největší výstup úlohy a nahraný soubor |
| `MCAD_SERVER_KEEP_HOURS` | 24 | za jak dlouho po dokončení se úloha smaže |
| `MCAD_SERVER_SNAP_S` | 10 | jak často se ukládá rozdělaný výpočet |
| `MCAD_SERVER_MCP` | vypnuto | `ano` zapne úplné MCP na `/mcp` |

## Volání

| Volání | Co dělá |
| --- | --- |
| `POST /v1/uploads` | nahraje soubor (hlavička `X-File-Name`), vrátí číslo `N-…` |
| `POST /v1/jobs` | `script` nebo `tool` + `input`; dále `files`, `after` (navázat na úlohu), `formats`, `minutes` |
| `GET /v1/jobs/ČÍSLO?wait=30` | stav a průběh; `wait` počká na konec, nejdéle 60 s |
| `GET /v1/jobs/ČÍSLO/files/N`, `/preview`, `/protocol` | stažení souboru, obrázku a protokolu |
| `POST /v1/jobs/ČÍSLO/cancel`, `DELETE /v1/jobs/ČÍSLO` | zrušení, smazání hned |
| `GET /v1/me`, `GET /v1/load`, `GET /healthz` | zbývající minuty, zatížení, je server živý |

Úplné MCP (`MCAD_SERVER_MCP=ano`) nabízí tytéž nástroje jako veřejné MCP, jen místo zadání pro prohlížeč vrátí hotový model:
obrázek, protokol a odkazy ke stažení platné 15 minut. Přidává `run` (vlastní skript) a `stav` (dokončení delší úlohy).

## Co server s daty dělá

- Na disku je vše šifrované, každá úloha má vlastní klíč a každá firma svou složku bez názvu. Smazání úlohy začíná klíčem.
- V záznamu provozu, v měření i v hlášeních chyb jsou jen čísla úloh, časy a druhy operací.
- Úloha nevidí disk serveru, ostatní úlohy, síť ani klíče.
- Zálohovat stačí šifrovací klíč a nastavení. Výsledky jsou dočasné, trvalé uložení je projekt uživatele.

## Jaký stroj

Naměřeno 1. 1. 2027. Klidný stroj = GitHub, 4 jádra a 16 GB; zatížený = zkušební stroj se 4 jádry, kde zároveň běžela jiná práce.

| Měření | Klidný | Zatížený |
| --- | --- | --- |
| malý díl s výkresem, od odeslání po výsledek | 2–3,3 s | 4–8 s |
| paměť jedné malé úlohy | 600 MB | 590–640 MB |
| 30 úloh naráz, 4 místa | 34 s do poslední, paměť úloh 2,0 GB | 55 s, 2,1 GB |
| sám server | 80 MB | 70 MB |
| STEP 25 MB (316 ploch), otevření a úplná kontrola exportu | neměřeno | 77 s, 1,0 GB |

Odhad pro 10 až 15 lidí pracujících zároveň: **8 jader, 32 GB paměti, 200 GB rychlého disku**. Běží na něm 8 úloh naráz, takže
když všech 15 pošle malou úlohu v jednu chvíli, poslední má výsledek asi do 10 s; paměť stačí na 6 velkých úloh po 4 GB.
Nejmenší rozumný stroj jsou 4 jádra a 16 GB: totéž asi do 20 s a nejvýš 3 velké úlohy naráz. Je to výpočet z malých dílů;
skutečnou skladbu práce ukáže `/v1/load` po prvním týdnu.

Nativní jádro zatím není. Totéž čtení 25MB STEPu přímo v jádru: dnešní 7,4 s, nativní 3,7–4,0 s; objem 0,7 × 0,5 s, síť 3,4 × 2,6 až
3,2 s, objem stejný na 11 číslic. U malého dílu je jádro méně než pětina času. Nativní jádro má proto smysl kvůli sestavám
nad 4 GB paměti a víc jádrům najednou, ne kvůli běžným dílům.

## Zkoušky

```bash
bash scripts/zkouska.sh npx vitest run src/cad/w28server/server.test.ts
node scripts/cad-server-zkouska.mjs                # celý server: úlohy, 30 naráz, pád, restart, cizí data, MCP
bash ../supabase-cad/tests/run-billing.sh          # databáze (PostgreSQL 16)
```
