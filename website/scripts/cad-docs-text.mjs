// Textová verze dokumentace CADu pro vyhledávače a AI: public/cad/dokumentace.md + public/llms.txt + public/cad/schema-pro-ai.md
// + tahák a striktní pracovní postup pro agenty ve všech jazycích
// Spuštění: node --experimental-strip-types scripts/cad-docs-text.mjs
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const mod = await import(new URL("../src/content/cad-docs.ts", import.meta.url).href);
const { CAD_DOCS, CAD_DOCS_META, CAD_FAQ, CAD_FEATURES } = mod;
const SITE = "https://www.mnastrojarna.cz";
const strip = (s) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");
const md = [];
md.push(`# ${CAD_DOCS_META.title}`, "");
md.push(`> ${CAD_DOCS_META.description}`, "");
md.push(`- Aplikace: ${SITE}/cad`, `- Webová dokumentace: ${SITE}${CAD_DOCS_META.docsUrl}`, `- Příručka PDF: ${SITE}${CAD_DOCS_META.pdfUrl}`, `- Verze: ${CAD_DOCS_META.version}, aktualizováno ${CAD_DOCS_META.updated}`, `- Jazyk: čeština · Licence: zdarma, bez registrace · Vydavatel: Mnástrojárna s.r.o., ${SITE}`, "");
md.push("## Hlavní funkce", "", ...CAD_FEATURES.map((f) => `- ${f}`), "");
md.push("## Obsah", "", ...CAD_DOCS.map((s) => `- ${s.title}`), "- Časté otázky", "");
for (const s of CAD_DOCS) {
  md.push(`## ${s.title}`, "");
  if (s.lead) md.push(strip(s.lead), "");
  for (const b of s.blocks) {
    if (b.t === "p") md.push(strip(b.text), "");
    else if (b.t === "h3") md.push(`### ${b.text}`, "");
    else if (b.t === "note") md.push(`> ${strip(b.text)}`, "");
    else if (b.t === "ul") md.push(...b.items.map((x) => `- ${strip(x)}`), "");
    else if (b.t === "ol") md.push(...b.items.map((x, i) => `${i + 1}. ${strip(x)}`), "");
    else if (b.t === "img") md.push(`![${b.alt}](${SITE}${b.src})${b.caption ? `\n\n*${strip(b.caption)}*` : ""}`, "");
    else if (b.t === "table") md.push(`| ${b.head.join(" | ")} |`, `| ${b.head.map(() => "---").join(" | ")} |`, ...b.rows.map((r) => `| ${r.map((c) => strip(c).replace(/\|/g, "\\|")).join(" | ")} |`), "");
    else if (b.t === "kbd") md.push("| Zkratka | Akce |", "| --- | --- |", ...b.rows.map(([k, v]) => `| ${k} | ${strip(v)} |`), "");
  }
}
md.push("## Časté otázky", "");
for (const f of CAD_FAQ) md.push(`**${f.q}**`, "", f.a, "");
mkdirSync(resolve("public/cad"), { recursive: true });
writeFileSync(resolve("public/cad/dokumentace.md"), md.join("\n"), "utf8");

// vlna 25 (VS-1, VS-7): závazná pravidla pro agenty s otiskem MCAD-RULES – jeden zdroj src/cad/agent-strict-policy.ts
const POLICY = await import(new URL("../src/cad/agent-strict-policy.ts", import.meta.url).href);
const PATH = await import(new URL("../src/cad/agent-path.ts", import.meta.url).href);
const REPORT19 = await import(new URL("../src/cad/w25hlaseni19/report-docs.ts", import.meta.url).href); // kolo 19 hlaseni
// vlna 28 (AG28-05): krátká stránka pro agenty bez pluginu
const AGENT_PAGE = await import(new URL("../src/cad/w28agenti/agent-page.ts", import.meta.url).href);
for (const [lang, file] of Object.entries(AGENT_PAGE.PAGE_FILE)) writeFileSync(resolve("public/cad", file), AGENT_PAGE.AGENT_PAGE[lang], "utf8");
const llms = [
  "# Mnástrojárna s.r.o. – nástrojárna a online CAD",
  "",
  "## Pravidla pro AI agenty v Mnástrojárna CAD (závazná – přečti před první akcí)",
  "",
  POLICY.rulesEntryBlock("cs"),
  "",
  POLICY.rulesEntryBlock("en"),
  "",
  "## Celý úkol jedním voláním / the whole job in one call",
  "",
  `\`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik "zadání uživatele doslova"\` (MCP nástroj \`export_manufacturing_package\`) → model, výkres, kontrola, STEP, PDF, DXF a protokol. Kód 0 hotovo, 2 k potvrzení, 1 chybí údaj nebo blokováno. Krátký návod: ${SITE}/cad/agent.md`,
  "",
  `\`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad package "the user's wording, verbatim" --lang en\` (MCP tool \`export_manufacturing_package\`) → model, drawing, check, STEP, PDF, DXF and a report. Code 0 done, 2 to be confirmed, 1 data missing or blocked. Short guide: ${SITE}/cad/agent.en.md · Deutsch: ${SITE}/cad/agent.de.md`,
  "",
  // vlna 25 kolo 3 (bod 5): doporučená cesta k NATIVNÍ + verified=1 + předat HOTOVO (jeden zdroj src/cad/agent-path.ts)
  PATH.agentPathSection("cs"),
  "",
  PATH.agentPathSection("en"),
  "",
  `> Mnástrojárna s.r.o. je česká nástrojárna (prototypy, náhradní díly do jednoúčelových strojů, nástroje, přípravky, 1–99 ks, konsignace) a autor bezplatného online 3D/2D CADu Mnástrojárna CAD, který běží v prohlížeči na jádru OpenCascade.`,
  "",
  "## Mnástrojárna CAD",
  // vlna 28: balík z našeho webu (--registry), na npm je jen starší verze
  `- [MCAD v příkazové řádce – první cesta: \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad\`](${SITE}/cad/agent.md): balík z tohoto webu, bez instalace \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad start model "Deska" --out mcad-out\` → \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad run skript.txt --open mcad-out/Deska.mcad --out mcad-out\`; MCP \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp\`, nápověda \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad help\` · \`help guide\` · \`help commands\` · \`help cheat\` · \`help search <slova>\`. Package from this website, first path, nothing to install; the npm registry only has an older version.`,
  // vlna 25 kit: MCP server a agent kit jako první volba pro agenty
  `- [MCP server a MCAD agent kit – první volba pro AI agenty](${SITE}/cad/agent-kit/README.md): \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad mcp\` (nástroje start, run, stav, vykres, kontrola, export, predat, odpoved, sdilet, live, nahlasit; pravidla v instrukcích a hlavička J / P v každé odpovědi), Claude Code \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit claude\` (dovednost, hák PreToolUse proti obejití, hlášení), plugin i pro celý počítač, Codex \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install codex\`, Gemini CLI a Antigravity \`npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad kit install gemini\`, [Claude Desktop](${SITE}/cad/cli/mcad.mcpb), [ChatGPT a jiní hostitelé](${SITE}/cad/agent-kit/chatgpt/instrukce.md). MCP server and agent kit – first choice for AI agents.`,
  `- Vzdálený MCP server bez instalace: \`https://www.mnastrojarna.cz/mcp\` (Streamable HTTP, bez přihlášení; nástroje export_manufacturing_package, create_3d_cad_model, create_manufacturing_drawing, create_assembly, check_interferences, simulate_mechanism, repair_drawing, analyze_strength_and_heat, simulate_flow, simulate_hydraulics_pneumatics, calculate_belt_drive, simulate_circuit, simulate_control_system, analyze_rotating_machine, simulate_aircraft, check_3d_print, insert_standard_part, start, hledat, navod, kontrola_zapisu, otevrit, stav, odkaz, nahlasit). Model nepočítá: zkontroluje skript a vydá odkaz, přepočet udělá MCAD v prohlížeči člověka, výsledek vrátí \`stav\`. Zda běží: https://www.mnastrojarna.cz/mcp?stav. Remote MCP server, nothing to install: it checks scripts and issues a link; MCAD computes the model in the user's browser.`,
  `- Instalace do asistentů (Claude Code, Claude Desktop, Codex, Gemini CLI), příkazy a stav ověření: [česky](${SITE}/cad/asistenti), [English](${SITE}/en/cad/assistants), [Deutsch](${SITE}/de/cad/assistenten).`,
  `- [Tahák pro AI agenty](${SITE}/cad/tahak.md): začněte zde – nejčastější textové příkazy jako hotové řádky (≤ 5 kB; anglicky ${SITE}/cad/tahak.en.md, německy ${SITE}/cad/tahak.de.md). Hledání v nápovědě: nápověda hledat <slova> v konzoli, mcad help search <slova> v CLI.`,
  `- Striktní režim pro agenty a hlášení problémů. [Česky](${SITE}/cad/rezim-pro-agenty.md) · [English](${SITE}/cad/rezim-pro-agenty.en.md) · [Deutsch](${SITE}/cad/rezim-pro-agenty.de.md) · [Rozhraní hlášení](${SITE}/cad/report-api.md)`,
  `- Přehled online CADu a vyhledávání v dokumentaci: [česky](${SITE}/online-cad/), [English](${SITE}/en/online-cad/), [Deutsch](${SITE}/de/online-cad/).`,
  `- [Aplikace](${SITE}/cad): spuštění bez instalace a registrace, česky.`,
  `- [Kompletní dokumentace (HTML)](${SITE}${CAD_DOCS_META.docsUrl}): ${CAD_DOCS.length} kapitol – ovládání, skica, prvky, plochy, plech, svařence, knihovna normálií, sestavy, výkresy, 2D CAD (DWG/DXF), formáty, sdílení odkazem, nastavení, zkratky, AI agenti a automatizace, FAQ.`,
  `- [Dokumentace jako Markdown](${SITE}${CAD_DOCS_META.mdUrl}): stejný obsah v prostém textu pro strojové zpracování.`,
  `- [Příručka PDF](${SITE}${CAD_DOCS_META.pdfUrl}): tisková verze s obrázky.`,
  `- [Rozhraní pro AI agenty a automatizaci](${SITE}/cad/schema-pro-ai.md): CAD lze celý ovládat textem – konzole Textové příkazy (Ctrl+Shift+K), JSON formát dokumentu se schématem, JavaScript API window.mcad; zpětná vazba jako text.`,
  "",
  "## Web",
  `- [Úvod](${SITE}/), [Pro údržbu](${SITE}/pro-udrzbu), [Služby](${SITE}/sluzby), [Zakázky](${SITE}/zakazky), [Strojový park](${SITE}/strojovy-park), [Kvalita](${SITE}/kvalita), [Kontakt](${SITE}/kontakt).`,
  `- Jazykové verze: ${SITE}/en, ${SITE}/de.`,
  "",
  "## Krátce o CADu",
  ...CAD_FEATURES.map((f) => `- ${f}`),
  "",
].join("\n");
writeFileSync(resolve("public/llms.txt"), llms, "utf8");

const { AGENT_STRICT_POLICY } = POLICY;
for (const [lang, text] of Object.entries(AGENT_STRICT_POLICY)) {
  const suffix = lang === "cs" ? "" : `.${lang}`;
  // cesta před řádek otisku MCAD-RULES (otisk pravidel se nemění)
  const stamp = text.lastIndexOf("\nMCAD-RULES ");
  const withPath = `${text.slice(0, stamp)}\n${PATH.agentPathSection(PATH.pathLang(lang))}\n${REPORT19.REPORT_DOCS_SECTION[lang] ?? ""}${text.slice(stamp)}`; // kolo 19 hlaseni: oddíl o hlášení mimo otisk pravidel
  writeFileSync(resolve("public/cad", `rezim-pro-agenty${suffix}.md`), withPath, "utf8");
}

// Tahák pro agenty (≤ 5 kB na jazyk): samostatné soubory a začátek schema-pro-ai.md
const { AGENT_CHEATSHEET } = await import(new URL("../src/cad/agent-cheatsheet.ts", import.meta.url).href);
const CHEAT_FILES = { cs: "tahak.md", en: "tahak.en.md", de: "tahak.de.md" };
for (const [lang, file] of Object.entries(CHEAT_FILES)) {
  const text = AGENT_CHEATSHEET[lang];
  if (Buffer.byteLength(text) > 5120) throw new Error(`${file}: tahák má ${Buffer.byteLength(text)} B > 5 kB`);
  writeFileSync(resolve("public/cad", file), text, "utf8");
}

// Návod pro AI agenty + úplné schéma (TypeScript typy přímo ze zdrojového kódu – vždy platné); tahák hned za úvodní odkaz
const guideSrc = (await import(new URL("../src/cad/agent-guide.ts", import.meta.url).href)).AGENT_GUIDE;
const preview = [
  "## Opravy z PR #163",
  "",
  "Následující opravy obsahuje větev `codex/w24-dokonceni`. Jejich dostupnost závisí na nasazené verzi. [PR #163](https://github.com/mnastrojarna-hub/Mnastrojarna-center/pull/163)",
  "",
  "- **Výrobní list.** Chytré kóty a `výkres dokótovat` uvádějí setback, například `12× R3, setback 6`. Plocha volného tvaru bez určení se zapíše mezi otevřené body R21. Určete tvar kótami na listu nebo poznámkou `výkres poznámka \"Tvar dle 3D modelu\"` (`drawing note \"Shape per 3D model\"` / `zeichnung notiz \"Form nach 3D-Modell\"`). Zpětné čtení DXF respektuje měřítko kót.",
  "- **STEP.** Při zjištěné vadě ověřovaný export skončí před zápisem i bez přísného režimu. Při chybě `out.reload-invalid` nebo `geom.exact-invalid` opravte příčinu a kontrolu zopakujte.",
  "- **Pohyb.** `clash.invalid` a `clear.invalid` počítají neřešitelné kroky. Zkontrolujte je před vyhodnocením spojitosti a minima vůle. CSV obsahuje zjištěnou kolizi i naměřené minimum v řádku mezilehlého času.",
].join("\n");
const withCheat = (g, cheat) => {
  const lines = g.split("\n");
  const q = lines.findIndex((l) => l.startsWith("> "));
  let at = q >= 0 ? q : 1;
  while (at < lines.length && lines[at].startsWith(">")) at++;
  const demoted = cheat.trimEnd().replace(/^(#+) /gm, "#$1 ");
  return [...lines.slice(0, at), "", demoted, "", preview, ...lines.slice(at)].join("\n");
};
const guide = withCheat(guideSrc, AGENT_CHEATSHEET.cs);
const cut = (file, from, to) => {
  const src = readFileSync(new URL(file, import.meta.url), "utf8");
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  return a >= 0 && b > a ? src.slice(a, b).trimEnd() : "";
};
const schema = [
  guide.trimEnd(),
  "",
  "## Úplné schéma (TypeScript typy ze zdrojového kódu)",
  "",
  "Dokument `.mcad` je `CadDoc`; `features` je pole `Feature`. Volitelná pole lze vynechat.",
  "",
  "```ts",
  cut("../src/cad/types.ts", "export type Vec2", "export type FeatureType"),
  "",
  cut("../src/cad/types.ts", "export type CadDoc", "export type BodyMeta"),
  "",
  cut("../src/cad/refs.ts", "export type Sig", "export type ResolvedPlane"),
  "```",
  "",
].join("\n");
writeFileSync(resolve("public/cad/schema-pro-ai.md"), schema, "utf8");
console.log(`schema-pro-ai.md: ${schema.length} znaků`);
console.log(`dokumentace.md: ${md.join("\n").length} znaků, llms.txt: ${llms.length} znaků`);
console.log(`tahák: ${Object.entries(CHEAT_FILES).map(([l, f]) => `${f} ${Buffer.byteLength(AGENT_CHEATSHEET[l])} B`).join(", ")}`);
