"use client";

import { dimLookText } from "@/cad/w27vykres/dim-look";
import { NumField, formulaCommitProps, numText } from "./w25gui18/num-field"; // kolo 18 gui: vzorce v číselných polích
import { sameName, templateText, type TitleTemplateRec } from "@/cad/title-templates";
import { OpenDesigner } from "./w28razitko/open-designer";
import { CAD_LANGS, getLang, langMeta, tr } from "@/cad/i18n";
import { LiteCacheSetting } from "./w26vykon-light";
import { CloudSetting } from "./w26-cloud";
import { wipeCloud } from "@/cad/w26cloud/browser";
import { PerfSampleSetting } from "./w26vykon-sample";
import { wipeLite } from "@/cad/w26vykon/lite-idb";
import { disableEncrypted, enableEncrypted, isUnlocked, lock, notifyVault, persistMode, unlock, VAULT_EVENT, wipeStoredDocuments } from "@/cad/vault";
import { useEffect, useState as useLocalState } from "react";
import { useRef, useState } from "react";
import { DEFAULT_SETTINGS, SHORTCUT_GROUPS, SHORTCUT_LABELS, cleanGridStep, exportSettings, keyCombo, recentLimitOf, reservedShortcut, shortcutConflict, shortcutOf, trimRecent, withStoredTemplates, type Settings } from "@/cad/settings";
import { MATERIALS } from "@/lib/mesh-metrics";
import { templateLabel, TITLE_TEMPLATES } from "@/cad/title-block";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "./cad-icons";
import type { DisplayMode, MouseScheme } from "./viewport";
import { Btn, Field, Kbd, Modal, Segmented, Toggle, inputCls, selectCls } from "./ui";
import { askConfirm, askNotice } from "./ask-dialog";
import { AutoReportInfo } from "./auto-report-info";
import dynamic from "next/dynamic";
import { loadMe } from "@/cad/w28tarify/api";
import { useBilling } from "./w28tarify/parts";
import { noteBug } from "@/cad/w28hlaseni/quiet";

const BillingTab = dynamic(() => import("./w28tarify/billing-tab").then((m) => m.BillingTab), { ssr: false });

type Tab = "general" | "billing" | "display" | "mouse" | "sketch" | "drawing" | "files" | "keys";


/** Nadpis a vysvětlení skupiny zkratek (kontextu kláves) v Nastavení → Klávesové zkratky. */
const shortcutGroupText = (id: (typeof SHORTCUT_GROUPS)[number]["id"]): { title: string; hint: string } =>
  id === "sketch"
    ? { title: tr("Skica"), hint: tr("Platí při otevřené skice – stejnou klávesu lze použít zároveň ve 3D.") }
    : { title: tr("3D model"), hint: tr("Platí v prostoru dílu a sestavy.") };

export function SettingsDialog({ settings, onChange, onClose, backgrounds, onLangHandoff, start = "general" }: { settings: Settings; onChange: (s: Settings) => void; onClose: () => void; backgrounds: Record<string, { label: string }>; /** QA3-B117: předá otevřené záložky nové stránce; false = nevešly se */ onLangHandoff?: () => boolean; start?: Tab }) {
  const [picked, setTab] = useState<Tab>(start);
  const billing = useBilling();
  const tab = picked === "billing" && !billing.on ? "general" : picked; // účty mohl majitel vypnout při otevřeném okně
  const signedIn = billing.on && !!billing.email;
  useEffect(() => void (signedIn && loadMe()), [signedIn]); // čerstvý stav licence
  // QA3-U55: šablony hlavičky ukládá panel Razítko rovnou do úložiště Nastavení – stav aplikace o nich neví; bez
  // načtení by je panel neukazoval a OK by je přepsal starším stavem
  const [draft, setDraft] = useState<Settings>(() => withStoredTemplates(settings));
  const [recording, setRecording] = useState<string | null>(null);
  // pevně obsazená kombinace (Ctrl+Y = Znovu …) se nepřiřadí – hláška u zkratky místo tichého uložení nefunkční klávesy
  const [reserved, setReserved] = useState<{ id: string; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  /** šablona z okna Vzhled razítka (vlna 28): okno ji už uložilo, tady jen do rozepsaného Nastavení */
  const keepTpl = (r: { rec: TitleTemplateRec; def: boolean }) =>
    setDraft((d) => ({ ...d, titleTemplates: [...(d.titleTemplates ?? []).filter((t) => !sameName(t.name, r.rec.name)), r.rec], ...(r.def ? { titleTemplateDefault: r.rec.name } : d.titleTemplateDefault === r.rec.name ? { titleTemplateDefault: undefined } : {}) }));
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft((d) => ({ ...d, [k]: v }));
  // B50 / SETS-002 (vlna 24 r4): krok mřížky se tiše neopravuje – neplatný zápis (−5, 2000, text) zůstane v poli s hláškou
  // a platí poslední platný krok; `base` = krok, ke kterému zápis patří (Obnovit výchozí / Import ho přepíšou)
  const [gridRaw, setGridRaw] = useState<{ text: string; base: number } | null>(null);
  const gridShown = gridRaw && gridRaw.base === draft.gridStep ? gridRaw.text : String(draft.gridStep);
  // kolo 18 gui: i vzorec (10/4, 2*1,25); záporné nebo neplatné = NaN (hláška u pole)
  const gridParse = (t: string) => {
    const v = numText(t);
    return v >= 0 ? v : NaN;
  };
  const gridBad = !(gridParse(gridShown) <= 1000);
  const apply = () => {
    onChange(draft);
    // QA-3 SETF-004: menší počet nedávných souborů zkrátí seznam hned (i uložené dokumenty nad limitem)
    if (draft.recentLimit !== settings.recentLimit) void trimRecent(draft.recentLimit).then(() => notifyVault());
    onClose();
  };
  const tabs: [Tab, string, CadIconName][] = [
    ["general", tr("Obecné"), "settings"],
    ...(billing.on ? [["billing", tr("Můj účet"), "account"] as [Tab, string, CadIconName]] : []),
    ["display", tr("Zobrazení"), "shaded"],
    ["mouse", tr("Myš a ovládání"), "mouse"],
    ["sketch", tr("Skica"), "sketch"],
    ["drawing", tr("Výkres"), "drawing"],
    ["files", tr("Soubory"), "save"],
    ["keys", tr("Klávesové zkratky"), "table"],
  ];

  return (
    <Modal
      title={tr("Nastavení")}
      icon="settings"
      onClose={onClose}
      width="max-w-3xl"
      footer={
        <>
          <Btn onClick={() => setDraft({ ...DEFAULT_SETTINGS })} title={tr("Vrátit vše na výchozí hodnoty")}>
            {tr("Obnovit výchozí")}
          </Btn>
          <Btn onClick={() => download("mnastrojarna-cad-nastaveni.json", exportSettings(draft))}>{tr("Export")}</Btn>
          <Btn onClick={() => file.current?.click()}>{tr("Import")}</Btn>
          <input
            ref={file}
            type="file"
            accept=".json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                // stejná kontrola jako `nastavení import` (vlna 24, kolo 6 – R4O2-7): neplatná hodnota / vyhrazená nebo kolizní
                // zkratka = hláška s výčtem, koncept okna se nezmění
                setDraft((await import("@/cad/agent-settings")).importSettingsChecked(await f.text(), draft, f.name).next);
              } catch (err) {
                void askNotice((err as Error).message); // dialog na stránce (ne alert – automatizace by na něm uvízla)
              }
              e.target.value = "";
            }}
          />
          <span className="flex-1 max-sm:h-0 max-sm:basis-full" />
          <Btn onClick={onClose}>{tr("Storno")}</Btn>
          <Btn primary onClick={apply}>
            OK
          </Btn>
        </>
      }
    >
      <div className="-m-4 flex min-h-[460px] max-sm:-m-3 max-sm:min-h-0 max-sm:flex-col">
        <nav className="w-52 shrink-0 border-r border-[#e3e8ee] bg-[#f7f9fb] py-2 max-sm:flex max-sm:w-auto max-sm:overflow-x-auto max-sm:border-b max-sm:border-r-0 max-sm:py-0">
          {tabs.map(([t, l, i]) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={cn("flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] max-sm:w-auto max-sm:shrink-0 max-sm:flex-col max-sm:gap-0.5 max-sm:whitespace-nowrap max-sm:px-3 max-sm:text-[12px]", tab === t ? "bg-white font-semibold text-brand shadow-[inset_3px_0_0_#E03930] max-sm:shadow-[inset_0_-3px_0_#E03930]" : "text-[#3c4856] hover:bg-white/70")}>
              <CadIcon name={i} className="h-7 w-7 shrink-0" />
              {l}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 p-5">
          {tab === "general" && (
            <>
              <h3 className="mb-2 text-[13px] font-semibold">{tr("Jazyk rozhraní")}</h3>
              <Field label={tr("Jazyk")} hint={persistMode() === "none" ? tr("přepnutí znovu načte aplikaci; otevřené dokumenty se předají nové stránce (jen v této kartě, nic se neukládá)") : tr("přepnutí znovu načte aplikaci; rozpracovaná práce zůstane uložená")}>
                <Segmented
                  value={getLang()}
                  options={CAD_LANGS.map((l) => ({ v: l.id, l: l.label }))}
                  onChange={async (v) => {
                    if (v === getLang()) return;
                    // B117: bez ukládání do prohlížeče se otevřené dokumenty po novém načtení neobnoví – nejdřív se zeptat
                    // QA3-B117 (kolo 2): otevřené záložky se předají nové stránce; dotaz jen když se předávka nevejde
                    if (persistMode() === "none" && !onLangHandoff?.() && !(await askConfirm(tr("Přepnout jazyk a znovu načíst aplikaci?"), { body: tr("Otevřené dokumenty se nepodařilo předat nové stránce (jsou příliš velké pro dočasné úložiště karty). V režimu Neukládat se po přepnutí jazyka neobnoví – neuložené změny nejdřív uložte do souboru (Ctrl+S)."), ok: tr("Přepnout a zahodit"), danger: true }))) return;
                    try {
                      localStorage.setItem("mn-cad-lang", v);
                    } catch (bug0) {
                      noteBug(bug0, "settings-dialog.SettingsDialog");
                      /* bez úložiště */
                    }
                    if (v !== getLang()) window.location.assign(langMeta(v).path + window.location.search); // ?agent=1 zůstane
                  }}
                />
              </Field>
              <h3 className="mb-2 mt-5 text-[13px] font-semibold">{tr("Jednotky a přesnost")}</h3>
              <Field label={tr("Délkové jednotky")}>
                <Segmented value={draft.units} options={[{ v: "mm", l: tr("Milimetry (mm)") }, { v: "inch", l: tr("Palce (in)") }]} onChange={(v) => set("units", v)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={tr("Desetinná místa (délky)")}>
                  <Segmented value={draft.decimals} options={[1, 2, 3, 4].map((n) => ({ v: n as Settings["decimals"], l: String(n) }))} onChange={(v) => set("decimals", v)} />
                </Field>
                <Field label={tr("Desetinná místa (úhly)")}>
                  <Segmented value={draft.angleDecimals} options={[0, 1, 2].map((n) => ({ v: n as Settings["angleDecimals"], l: String(n) }))} onChange={(v) => set("angleDecimals", v)} />
                </Field>
              </div>
              <h3 className="mb-1 mt-5 text-[13px] font-semibold">{tr("Chování")}</h3>
              <Toggle label={tr("Potvrzovat mazání prvků a komponent")} checked={draft.confirmDelete} onChange={(v) => set("confirmDelete", v)} />
              <Toggle label={tr("Přepisovat zastaralé soubory (STEP, PDF, DXF) samo")} hint={tr("Po uložení nebo po chvíli klidu, když to prohlížeč dovolí. Vydaný výkres se nepřepíše nikdy.")} checked={draft.familyAuto === true} onChange={(v) => set("familyAuto", v)} />
              <Toggle label={tr("Převzít změny dílů do sestavy samo")} hint={tr("Při přechodu na sestavu; vypnuto = program to jen nabídne")} checked={draft.familyParts === true} onChange={(v) => set("familyParts", v)} />
              <Toggle label={tr("Mikronávody u ikon")} hint={tr("Po najetí myší (na dotyku dlouhým stiskem) ukáže u ikony pásu karet krátký návod: co dělá, kdy ji použít, co vybrat a jak postupovat")} checked={draft.microTips} onChange={(v) => set("microTips", v)} />
              <Toggle label={tr("Po dokončení skici rovnou nabídnout vysunutí")} hint={tr("Vypnuto = skicu nebo její křivky nejdřív vyberete a operaci spustíte sami")} checked={draft.autoExtrude} onChange={(v) => set("autoExtrude", v)} />
              <Toggle label={tr("Úvodní obrazovka při spuštění")} hint={tr("Nedávné soubory, šablony a ukázky")} checked={draft.startScreen} onChange={(v) => set("startScreen", v)} />
              <AutoReportInfo />
              <Field label={tr("Výchozí materiál nového dílu")}>
                <select value={draft.defaultMaterial} onChange={(e) => set("defaultMaterial", e.target.value)} className={selectCls}>
                  {MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}

          {tab === "billing" && <BillingTab />}

          {tab === "display" && (
            <>
              {/* kolo 16 GUI16-05: tmavý / světlý motiv panelů, pásu karet a dialogů (výkres zůstává na bílém papíře) */}
              <Field label={tr("Motiv aplikace")} hint={tr("tmavý motiv: panely, pás karet a dialogy; výkres zůstává na bílém papíře")}>
                <Segmented value={draft.theme ?? "system"} options={[{ v: "system", l: tr("Podle systému") }, { v: "light", l: tr("Světlý") }, { v: "dark", l: tr("Tmavý") }]} onChange={(v) => set("theme", v)} />
              </Field>
              <Field label={tr("Velikost ikon")} hint={tr("pás karet a nabídky; co se do šířky nevejde, posune se kolečkem, tažením nebo šipkami na krajích")}>
                <Segmented value={draft.iconSize ?? "normal"} options={[{ v: "normal", l: tr("Velké") }, { v: "large", l: tr("Větší") }, { v: "huge", l: tr("Největší") }]} onChange={(v) => set("iconSize", v)} />
              </Field>
              <Field label={tr("Výchozí styl zobrazení")}>
                <select value={draft.display} onChange={(e) => set("display", e.target.value as DisplayMode)} className={selectCls}>
                  <option value="shadedEdges">{tr("Stínovaný s hranami")}</option>
                  <option value="shaded">{tr("Stínovaný")}</option>
                  <option value="wireframe">{tr("Drátový")}</option>
                  <option value="hiddenLine">{tr("Skryté hrany")}</option>
                  <option value="xray">{tr("Průhledný")}</option>
                </select>
              </Field>
              <Field label={tr("Pozadí pracovní plochy")}>
                <select value={draft.bg} onChange={(e) => set("bg", e.target.value)} className={selectCls}>
                  {Object.entries(backgrounds).map(([k, b]) => (
                    <option key={k} value={k}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={tr("Kvalita sítě (přesnost zobrazení)")} hint={tr("jemnější = pomalejší přepočet")}>
                <Segmented value={draft.meshQuality} options={[{ v: "draft", l: tr("Hrubá") }, { v: "normal", l: tr("Normální") }, { v: "fine", l: tr("Jemná") }]} onChange={(v) => set("meshQuality", v)} />
              </Field>
              <Field label={tr("Tloušťka hran")}>
                <Segmented value={draft.edgeWidth} options={[{ v: 1, l: tr("Tenké") }, { v: 2, l: tr("Silné") }]} onChange={(v) => set("edgeWidth", v as 1 | 2)} />
              </Field>
              <Toggle label={tr("Pravoúhlé promítání jako výchozí")} checked={draft.ortho} onChange={(v) => set("ortho", v)} />
              <Toggle label={tr("Mřížka a osy")} checked={draft.showGrid} onChange={(v) => set("showGrid", v)} />
              <Toggle label={tr("Navigační krychle (ViewCube)")} checked={draft.showViewCube} onChange={(v) => set("showViewCube", v)} />
              <Toggle label={tr("Osový kříž vlevo dole")} checked={draft.showTriad} onChange={(v) => set("showTriad", v)} />
              <Toggle label={tr("Informační štítky (rozměry, hmotnost)")} checked={draft.showChips} onChange={(v) => set("showChips", v)} />
              <PerfSampleSetting />
            </>
          )}

          {tab === "mouse" && (
            <>
              <Field label={tr("Schéma myši")}>
                <div className="space-y-1.5">
                  {(
                    [
                      ["zw3d", "ZW3D", tr("pravé tlačítko otáčí · prostřední posouvá · kolečko zoom · pravý klik (bez tahu) = nabídka")],
                      ["solidworks", "SolidWorks / Inventor", tr("prostřední otáčí · Ctrl+prostřední posouvá · kolečko zoom")],
                      ["simple", "Touchpad / jednoduché", draft.leftDrag === "orbit" ? tr("levé otáčí · pravé posouvá · kolečko zoom") : tr("pravé otáčí · prostřední posouvá · kolečko zoom · levé = výběr oknem")],
                    ] as [MouseScheme, string, string][]
                  ).map(([v, l, d]) => (
                    <label key={v} className={cn("flex cursor-pointer items-start gap-3 rounded-md border p-2.5", draft.mouse === v ? "border-brand bg-brand/5" : "border-[#e3e8ee] hover:bg-[#f7f9fb]")}>
                      <input type="radio" name="mouse" checked={draft.mouse === v} onChange={() => set("mouse", v)} className="mt-0.5 accent-[#E03930]" />
                      <span className="text-[12.5px]">
                        <span className="font-semibold">{l}</span>
                        <span className="block text-[11px] text-[#6b7785]">{d}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </Field>
              <Field label={tr("Levé tlačítko táhne")} hint={tr("okno: zleva doprava celé uvnitř, zprava doleva i protnuté")}>
                <Segmented value={draft.leftDrag ?? "window"} options={[{ v: "window", l: tr("Výběr oknem") }, { v: "orbit", l: tr("Otáčení") }]} onChange={(v) => set("leftDrag", v)} />
              </Field>
              <Toggle label={tr("Přiblížení ke kurzoru")} hint={tr("kolečko přibližuje k místu pod kurzorem, ne do středu")} checked={draft.zoomToCursor} onChange={(v) => set("zoomToCursor", v)} />
              <Toggle label={tr("Obrátit směr kolečka")} checked={draft.invertZoom} onChange={(v) => set("invertZoom", v)} />
            </>
          )}

          {tab === "sketch" && (
            <>
              <Toggle label={tr("Přichytávat k mřížce")} checked={draft.snapGrid} onChange={(v) => set("snapGrid", v)} />
              <Field label={tr("Krok mřížky [mm]")} hint={tr("0 = automaticky podle přiblížení")}>
                <input
                  inputMode="decimal"
                  data-settings-grid-step
                  value={gridShown}
                  aria-invalid={gridBad}
                  {...formulaCommitProps(gridShown, (t) => setGridRaw({ text: t, base: draft.gridStep }))}
                  onChange={(e) => {
                    const t = e.target.value;
                    const v = gridParse(t);
                    const okv = v <= 1000 ? cleanGridStep(v) : null;
                    if (okv != null) set("gridStep", okv);
                    setGridRaw({ text: t, base: okv ?? draft.gridStep });
                  }}
                  className={inputCls}
                />
                {gridBad && <p data-settings-grid-invalid role="alert" className="mt-1 text-[11.5px] text-brand">{tr("Zadejte 0 (automaticky) nebo kladné číslo do 1000 mm – „{0}“ neplatí, zůstává {1}.", gridShown, draft.gridStep ? `${draft.gridStep} mm` : tr("automaticky"))}</p>}
              </Field>
              <Toggle label={tr("Automatické vazby při kreslení")} hint={tr("vodorovně/svisle/totožnost/tečně se přidají při přichycení")} checked={draft.autoConstraints} onChange={(v) => set("autoConstraints", v)} />
              <Toggle label={tr("Zobrazovat značky vazeb")} checked={draft.showConstraints} onChange={(v) => set("showConstraints", v)} />
            </>
          )}

          {tab === "drawing" && (
            <>
              <Field label={tr("Kreslil (do razítka)")}>
                <input value={draft.author} onChange={(e) => set("author", e.target.value)} placeholder={tr("Jméno a příjmení")} className={inputCls} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={tr("Výchozí formát listu")}>
                  <select value={draft.sheet} onChange={(e) => set("sheet", e.target.value as Settings["sheet"])} className={selectCls}>
                    {["auto", "A4", "A3", "A2", "A1", "A0"].map((s) => (
                      <option key={s} value={s}>
                        {s === "auto" ? tr("Automaticky") : s}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={tr("Promítání")}>
                  <Segmented value={draft.projection} options={[{ v: "E", l: tr("ISO E (Evropa)") }, { v: "A", l: tr("ISO A (USA)") }]} onChange={(v) => set("projection", v)} />
                </Field>
              </div>
              <Toggle label={tr("Přepočítávat výkres automaticky po změně modelu")} hint={tr("vypnuto = nad listem vyskočí výrazné tlačítko „Přepočítat výkres“; kóty dostanou nové hodnoty, tolerance a styl zůstanou")} checked={!!draft.autoRecompute} onChange={(v) => set("autoRecompute", v)} />
              <Field label={tr("Nepředepsané tolerance")} hint={tr("délky, úhly a geometrie – např. ISO 2768-mK, ISO 2768-m / ISO 22081")}>
                <input value={draft.tolerance} onChange={(e) => set("tolerance", e.target.value)} className={inputCls} aria-label={tr("Nepředepsané tolerance")} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={tr("Obecná drsnost")}>
                  <input value={draft.roughness ?? ""} onChange={(e) => set("roughness", e.target.value)} className={inputCls} aria-label={tr("Obecná drsnost")} placeholder="Ra 3,2" />
                </Field>
                <Field label={tr("Hrany")}>
                  <input value={draft.edges ?? ""} onChange={(e) => set("edges", e.target.value)} className={inputCls} aria-label={tr("Hrany")} placeholder="ISO 13715 -0,3" />
                </Field>
              </div>
              <Field label={tr("Šablona razítka nových listů")} hint={tr("pro nové listy – každý list jde změnit zvlášť")}>
                <select value={draft.titleTemplate ?? "iso7200"} onChange={(e) => set("titleTemplate", e.target.value as NonNullable<Settings["titleTemplate"]>)} className={selectCls} aria-label={tr("Šablona razítka nových listů")}>
                  {TITLE_TEMPLATES.map((t) => (
                    <option key={t} value={t}>
                      {templateLabel(t)}
                    </option>
                  ))}
                </select>
              </Field>
              {/* pojmenované šablony hlavičky s logem (vlna 22, bod 22j): výchozí pro nové listy, smazat */}
              <Field label={tr("Šablony hlavičky (logo, firma, druh razítka)")} hint={tr("ukládají se z panelu Razítko ve výkrese nebo příkazem výkres hlavička uložit")}>
                <div className="space-y-1" data-settings-title-tpls>
                  <select value={draft.titleTemplateDefault ?? ""} onChange={(e) => set("titleTemplateDefault", e.target.value || undefined)} className={selectCls} aria-label={tr("Výchozí šablona hlavičky nových listů")} data-settings-title-tpl-default>
                    <option value="">{tr("bez výchozí šablony hlavičky")}</option>
                    {(draft.titleTemplates ?? []).map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {(draft.titleTemplates ?? []).map((t) => (
                    <div key={t.name} className="flex items-center justify-between gap-2 text-[12px]" data-settings-title-tpl={t.name}>
                      <span className="min-w-0 flex-1 truncate">{templateText(t)}</span>
                      <OpenDesigner mark="edit" className="min-h-0 px-1.5 text-[11px]" only="template" meta={{ ...t.fields, template: t.template, layout: t.layout, logo: t.logo, tolTable: t.tolTable, titleTpl: t.name }} flash={() => {}} onApply={(_, r) => r && keepTpl(r)}>
                        {tr("Vzhled…")}
                      </OpenDesigner>
                      <button type="button" className="rounded border border-ink-700/15 px-1.5 text-[11px] hover:bg-steel-100" onClick={() => setDraft((d) => ({ ...d, titleTemplates: (d.titleTemplates ?? []).filter((x) => x.name !== t.name), ...(d.titleTemplateDefault === t.name ? { titleTemplateDefault: undefined } : {}) }))}>
                        {tr("Smazat")}
                      </button>
                    </div>
                  ))}
                  <OpenDesigner mark="new" only="template" meta={{ template: draft.titleTemplate }} flash={() => {}} onApply={(_, r) => r && keepTpl(r)}>
                    {tr("Nové vlastní razítko…")}
                  </OpenDesigner>
                </div>
              </Field>
              {/* uložené styly kót (vlna 27): výchozí pro nové listy, smazat */}
              <Field label={tr("Styl kót (písmo, šipky, desetinná místa)")} hint={tr("ukládá se z okna Vzhled kót ve výkresu nebo příkazem výkres styl kót uložit")}>
                <div className="space-y-1" data-settings-dim-looks>
                  <select value={draft.dimLookDefault ?? ""} onChange={(e) => set("dimLookDefault", e.target.value || undefined)} className={selectCls} aria-label={tr("Výchozí styl kót nových listů")} data-settings-dim-look-default>
                    <option value="">{tr("podle norem")}</option>
                    {(draft.dimLooks ?? []).map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {(draft.dimLooks ?? []).map((t) => (
                    <div key={t.name} className="flex items-center justify-between gap-2 text-[12px]" data-settings-dim-look={t.name}>
                      <span className="truncate" title={dimLookText(t.look)}>{t.name}</span>
                      <button type="button" className="rounded border border-ink-700/15 px-1.5 text-[11px] hover:bg-steel-100" onClick={() => setDraft((d) => ({ ...d, dimLooks: (d.dimLooks ?? []).filter((x) => x.name !== t.name), ...(d.dimLookDefault === t.name ? { dimLookDefault: undefined } : {}) }))}>
                        {tr("Smazat")}
                      </button>
                    </div>
                  ))}
                </div>
              </Field>
            </>
          )}

          {tab === "files" && (
            <>
              <Toggle
                label={tr("Při ukládání a exportu se zeptat na místo a název souboru")}
                checked={draft.askWhereToSave}
                onChange={(v) => setDraft({ ...draft, askWhereToSave: v })}
                hint={tr("Vypnuto = soubory se rovnou stáhnou pod výchozím názvem do složky Stažené (bez dialogu) – vhodné pro automatizaci a AI agenty.")}
              />
              <StorageSettings />
              <Field label={tr("Počet nedávných souborů")}>
                <NumField min={1} max={30} integer data-settings-recent-limit value={draft.recentLimit} onValue={(v) => set("recentLimit", v)} aria-invalid={recentLimitOf(draft.recentLimit) !== draft.recentLimit} className={inputCls} />
                {recentLimitOf(draft.recentLimit) !== draft.recentLimit && <p data-settings-recent-invalid className="mt-1 text-[11.5px] text-brand">{tr("Zadejte celé číslo 1–30 – jinak platí výchozích 12.")}</p>}
              </Field>
              <p className="mt-4 rounded bg-[#eef2f6] p-3 text-[12px] leading-relaxed text-[#4a5664]">
                {tr("Modely se ukládají jako soubory")}{" "}<code>.mcad</code> {tr("(otevřený JSON) do vašeho počítače. Pro výměnu s jinými CAD použijte STEP AP214 – otevře ho ZW3D, SolidWorks, Inventor, CATIA, NX, Creo i SolidEdge.")}
              </p>
            </>
          )}

          {tab === "keys" && (
            <>
              <p className="mb-2 text-[12px] text-[#6b7785]">{tr("Klikněte na zkratku a stiskněte novou kombinaci. Esc zruší záznam.")}</p>
              {/* každá skupina = jeden kontext kláves: stejná klávesa smí být jednou ve 3D a jednou ve skice */}
              {SHORTCUT_GROUPS.map((g) => (
                <section key={g.id} data-shortcut-group={g.id} className="mb-4 last:mb-0">
                  <h3 className="mb-0.5 text-[13px] font-semibold">{shortcutGroupText(g.id).title}</h3>
                  <p className="mb-1.5 text-[11px] text-[#6b7785]">{shortcutGroupText(g.id).hint}</p>
                  <div className="divide-y divide-[#edf1f5] rounded border border-[#e3e8ee]">
                    {Object.keys(g.defaults).map((id) => (
                      <div key={id} data-shortcut={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-[12.5px]">
                        <span className="flex-1">{tr(SHORTCUT_LABELS[id] ?? id)}</span>
                        <button
                          type="button"
                          onClick={() => (setRecording(id), setReserved(null))}
                          onKeyDown={async (e) => {
                            if (recording !== id) return;
                            e.preventDefault();
                            e.stopPropagation(); // zaznamenávaná klávesa nesmí zároveň spustit příkaz v aplikaci (ani Esc zavřít okno)
                            if (e.key === "Escape") return setRecording(null);
                            if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
                            const combo = keyCombo(e.nativeEvent);
                            setRecording(null);
                            const fixed = reservedShortcut(id, combo);
                            setReserved(fixed ? { id, text: tr("Kombinace {0} je v aplikaci pevně obsazená („{1}“) – zůstává {2}. Zvolte jinou.", combo, fixed, shortcutOf(draft.shortcuts, id) || tr("bez klávesy")) } : null);
                            if (fixed) return;
                            // QA3-U54: klávesa už patří jinému příkazu téže skupiny – výslovně přeřadit, nebo nechat
                            const other = shortcutConflict(draft.shortcuts, g.id, id, combo);
                            if (other) {
                              const ok = await askConfirm(tr("Klávesa {0} už patří příkazu „{1}“", combo, tr(SHORTCUT_LABELS[other] ?? other)), { body: tr("Přeřadit ji na „{0}“? Příkaz „{1}“ pak zůstane bez klávesy (přiřaďte mu jinou).", tr(SHORTCUT_LABELS[id] ?? id), tr(SHORTCUT_LABELS[other] ?? other)), ok: tr("Přeřadit") });
                              if (!ok) return;
                              setDraft((d) => ({ ...d, shortcuts: { ...d.shortcuts, [id]: combo, [other]: "" } }));
                              return;
                            }
                            set("shortcuts", { ...draft.shortcuts, [id]: combo });
                          }}
                          onBlur={() => recording === id && setRecording(null)}
                          className={cn("min-w-[90px] rounded border px-2 py-0.5 text-right", recording === id ? "border-brand bg-brand/5 text-brand" : "border-transparent hover:border-[#cfd6de]")}
                        >
                          {recording === id ? tr("stiskněte…") : shortcutOf(draft.shortcuts, id) ? <Kbd k={shortcutOf(draft.shortcuts, id)} /> : <span className="text-[#8a95a3]">{tr("bez klávesy")}</span>}
                        </button>
                        {shortcutOf(draft.shortcuts, id) !== g.defaults[id] && (
                          <button type="button" title={tr("Výchozí")} onClick={() => set("shortcuts", { ...draft.shortcuts, [id]: g.defaults[id] })} className="text-[#8a95a3] hover:text-brand">
                            <CadIcon name="undo" className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {reserved?.id === id && (
                          <p data-shortcut-reserved role="alert" className="basis-full text-[11.5px] text-[#b42318]">
                            {reserved.text}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Režim ukládání rozpracované práce (ochrana dokumentace / NDA) – mění se okamžitě, nezávisle na tlačítku OK. */
function StorageSettings() {
  const [mode, setMode] = useLocalState<"none" | "encrypted">("none");
  const [unlocked, setUnlocked] = useLocalState(false);
  const [pass, setPass] = useLocalState("");
  const [pass2, setPass2] = useLocalState("");
  const [msg, setMsg] = useLocalState<string | null>(null);
  const refresh = () => {
    setMode(persistMode());
    setUnlocked(isUnlocked());
  };
  useEffect(() => {
    refresh();
    window.addEventListener(VAULT_EVENT, refresh);
    return () => window.removeEventListener(VAULT_EVENT, refresh);
  }, []);
  const enable = async () => {
    if (pass.length < 4) return setMsg(tr("Heslo musí mít alespoň 4 znaky."));
    if (pass !== pass2) return setMsg(tr("Hesla se neshodují."));
    await enableEncrypted(pass);
    setPass("");
    setPass2("");
    setMsg(tr("Šifrované úložiště je zapnuté a odemčené. Heslo si zapamatujte – bez něj data nelze obnovit."));
    notifyVault();
  };
  const disable = async () => {
    if (!(await askConfirm(tr("Vypnout úložiště a smazat všechny dokumenty uložené v tomto prohlížeči?"), { danger: true }))) return;
    disableEncrypted();
    setMsg(tr("Úložiště vypnuto, uložené dokumenty smazány."));
    notifyVault();
  };
  const tryUnlock = async () => {
    if (await unlock(pass)) {
      setPass("");
      setMsg(null);
      notifyVault();
    } else setMsg(tr("Nesprávné heslo."));
  };
  const wipe = async () => {
    if (!(await askConfirm(tr("Smazat všechny dokumenty uložené v tomto prohlížeči? Nastavení zůstane."), { danger: true }))) return;
    wipeStoredDocuments();
    void wipeCloud(); // i sestavy uložené v cloudu (vlna 26, C1)
    void wipeLite(); // i mezipaměť zobrazovacích sítí (vlna 26, A1)
    setMsg(tr("Uložené dokumenty byly smazány."));
    notifyVault();
  };
  return (
    <div className="space-y-3 rounded-lg border border-[#d5dbe2] bg-white p-3">
      <p className="text-[12px] font-semibold uppercase tracking-wider text-[#6b7785]">{tr("Rozpracovaná práce v prohlížeči (ochrana dokumentace)")}</p>
      <p className="text-[12px] leading-relaxed text-[#4a5664]">
        <strong>{tr("Výchozí: neukládat.")}</strong> {tr("Modely a výkresy zůstávají jen v otevřené kartě a v souborech, které si sami uložíte do počítače. Po zavření karty v prohlížeči nic nezůstane – vhodné pro dokumentaci pod NDA i na sdílených počítačích.")}
      </p>
      {mode === "none" ? (
        <div className="space-y-2">
          <p className="text-[12px] text-[#4a5664]">{tr("Volitelně lze zapnout")}{" "}<strong>{tr("šifrované úložiště s heslem")}</strong> {tr("(AES-256): nedávné soubory, záložky a rozpracovaný model se uloží v tomto prohlížeči tak, že je bez hesla nikdo nepřečte.")}</p>
          <div className="grid grid-cols-2 gap-2">
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={tr("Nové heslo (min. 4 znaky)")} aria-label={tr("Nové heslo")} className="rounded border border-[#cfd6de] px-2 py-1.5 text-[13px] outline-none focus:border-brand" />
            <input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} placeholder={tr("Heslo znovu")} aria-label={tr("Heslo znovu")} className="rounded border border-[#cfd6de] px-2 py-1.5 text-[13px] outline-none focus:border-brand" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void enable()} className="rounded bg-brand px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-brand-600">
              {tr("Zapnout šifrované úložiště")}
            </button>
            <button type="button" onClick={wipe} className="rounded border border-[#cfd6de] px-3 py-1.5 text-[12.5px] hover:bg-[#f3f6f9]">
              {tr("Vymazat vše uložené v prohlížeči")}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[12px] text-[#4a5664]">
            {tr("Šifrované úložiště je")}{" "}<strong>{tr("zapnuté")}</strong> · {unlocked ? tr("odemčeno pro tuto kartu") : tr("zamčeno")}.
          </p>
          {!unlocked && (
            <div className="flex gap-2">
              <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void tryUnlock()} placeholder={tr("Heslo úložiště")} aria-label={tr("Heslo úložiště")} className="min-w-0 flex-1 rounded border border-[#cfd6de] px-2 py-1.5 text-[13px] outline-none focus:border-brand" />
              <button type="button" onClick={() => void tryUnlock()} className="rounded bg-brand px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-brand-600">
                {tr("Odemknout")}
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {unlocked && (
              <button type="button" onClick={() => { lock(); notifyVault(); }} className="rounded border border-[#cfd6de] px-3 py-1.5 text-[12.5px] hover:bg-[#f3f6f9]">
                {tr("Zamknout (do zavření karty)")}
              </button>
            )}
            <button type="button" onClick={disable} className="rounded border border-brand/40 px-3 py-1.5 text-[12.5px] text-brand hover:bg-brand/5">
              {tr("Vypnout a smazat uložené")}
            </button>
          </div>
        </div>
      )}
      {msg && <p className="text-[12px] text-[#1f2933]">{msg}</p>}
      <LiteCacheSetting />
      <CloudSetting />
    </div>
  );
}
