/**
 * `nastavení …` (agent-settings.ts, vlna 24 r4 – SET*, KSET, SETA): provádí engine stejně v aplikaci i v CLI. Aplikace
 * nové nastavení použije stejně jako OK v okně Nastavení (`host.ui.settings` → applySettings v cad-app.tsx: uloží, přepne
 * jednotky, mřížku, AV…); v CLI platí do konce procesu (nový díl, nový list výkresu) a volby okna a myši tam účinek
 * nemají (ℹ ui.no-view – nikdy tiše).
 */
import type { AgentSettingsKey } from "../../agent-api";
import type { SettingsCmd } from "../../agent-settings";
import { SNAP_MODE_LABEL, type SnapCmd, type SnapMode } from "../../agent-sketch-tools";
import { SETTINGS_IN_ENGINE, settingsStep } from "../../agent-settings";
import { tr } from "../../i18n";
import { loadSettings, saveSettings } from "../../settings";
import { runOf } from "../run-doc";
import { coded, say, type OpCtx } from "./util";

export async function settingsOp(cmd: SettingsCmd, ctx: OpCtx): Promise<void> {
  let importText: string | undefined;
  if (cmd.op === "import") {
    const names = ctx.host.inputs.list();
    const low = cmd.file.toLowerCase();
    const n = names.find((x) => x === cmd.file) ?? names.find((x) => x.toLowerCase() === low);
    if (!n) throw new Error(tr("nastavení import: soubor „{0}“ není přiložený ({1}) – konzole → Připojit soubor…, window.mncad.attach, CLI --files", cmd.file, names.join(", ") || "—"));
    importText = new TextDecoder().decode((await ctx.host.inputs.read(n)).data);
  }
  const res = settingsStep(cmd, loadSettings(), importText);
  if (res.file) {
    const data = new TextEncoder().encode(res.file.text);
    const f = await ctx.host.files.write({ name: res.file.name, mime: "application/json", data, doc: runOf(ctx).doc.name, format: "json" });
    say(ctx, tr("✓ nastavení exportováno: {0} · {1} B (načte ho Nastavení → Import nebo nastavení import \"{0}\")", f.name, data.length));
  }
  if (res.next) {
    const ui = ctx.host.ui?.settings;
    if (ui) ui(res.next);
    else saveSettings(res.next);
  }
  if (res.log.length) say(ctx, ...res.log);
  // CLI: volby okna, myši a skicáře se uloží, ale bez aplikace nemají účinek
  if (!ctx.host.ui?.settings && res.changed?.length) {
    const ui = res.changed.filter((k) => !SETTINGS_IN_ENGINE.has(k));
    if (ui.length) coded(ctx, "ui.no-view", { args: [tr("nastavení {0} (platí v aplikaci; v CLI jen do konce běhu)", ui.join(", "))] });
  }
}

/**
 * Volby zobrazení a uchopení, které jsou klíčem Nastavení (`zobraz pravoúhlá | pozadí … | myš …`, `uchopení mřížka | vazby …`),
 * bez aplikace (CLI, HTTP) – vlna 24, kolo 6 (R4O2-8): zapíšou TENTÝŽ klíč jako `nastavení …` (stejný text ✓, stejná kontrola,
 * ℹ ui.no-view „platí v aplikaci; v CLI jen do konce běhu“), ne jen ℹ bez účinku. V aplikaci je provede okno (agent-api-host.ts).
 */
export async function settingsPatchOp(patch: Partial<Record<AgentSettingsKey, unknown>>, ctx: OpCtx): Promise<void> {
  let cur = loadSettings();
  const log: string[] = [];
  const changed: AgentSettingsKey[] = [];
  for (const [k, v] of Object.entries(patch) as [AgentSettingsKey, unknown][]) {
    const st = settingsStep({ kind: "settings", op: "set", key: k, value: v }, cur);
    if (st.next) cur = st.next;
    log.push(...st.log);
    changed.push(...(st.changed ?? []));
  }
  const ui = ctx.host.ui?.settings;
  if (ui) ui(cur);
  else saveSettings(cur);
  if (log.length) say(ctx, ...log);
  const view = changed.filter((k) => !SETTINGS_IN_ENGINE.has(k));
  if (!ui && view.length) coded(ctx, "ui.no-view", { args: [tr("nastavení {0} (platí v aplikaci; v CLI jen do konce běhu)", view.join(", "))] });
}

/** uchopení, která jsou volbou Nastavení (Přichytit k mřížce, Automatické vazby); ostatní jsou stav skicáře v okně */
const SNAP_SETTINGS: Partial<Record<SnapMode, "snapGrid" | "autoConstraints">> = { grid: "snapGrid", auto: "autoConstraints" };

/** `uchopení …` bez aplikace: výpis a změna mřížky / vazeb přes Nastavení, ostatní druhy ℹ ui.no-view (R4O2-8) */
export async function snapSettingsOp(cmd: SnapCmd, ctx: OpCtx): Promise<void> {
  const s = loadSettings();
  const onOff = (v: boolean) => (v ? tr("zap") : tr("vyp"));
  const point = tr("uchopení bodů skicáře (koncový bod, střed, průsečík …) je stav okna aplikace – v textu zadejte bod odkazem: e1.b, x(e1,e2), kolmo(e3), tečně(e5), na(e3,x,y), počátek");
  if (!cmd.modes.length) {
    say(ctx, tr("= uchopení (bez okna – volby Nastavení): {0} {1} (nastavení snapGrid) · {2} {3} (nastavení autoConstraints)", tr(SNAP_MODE_LABEL.grid), onOff(s.snapGrid), tr(SNAP_MODE_LABEL.auto), onOff(s.autoConstraints)));
    return coded(ctx, "ui.no-view", { args: [point] });
  }
  const patch: Partial<Record<AgentSettingsKey, unknown>> = {};
  const rest: SnapMode[] = [];
  for (const m of cmd.modes) {
    const k = SNAP_SETTINGS[m];
    if (k) patch[k] = cmd.on ?? !s[k];
    else rest.push(m);
  }
  if (Object.keys(patch).length) await settingsPatchOp(patch, ctx);
  if (rest.length) coded(ctx, "ui.no-view", { args: [tr("uchopení {0} – {1}", rest.map((m) => tr(SNAP_MODE_LABEL[m])).join(", "), point)] });
}
