/**
 * `nastavení …` (agent-settings.ts, vlna 24 r4 – SET*, KSET, SETA): provádí engine stejně v aplikaci i v CLI. Aplikace
 * nové nastavení použije stejně jako OK v okně Nastavení (`host.ui.settings` → applySettings v cad-app.tsx: uloží, přepne
 * jednotky, mřížku, AV…); v CLI platí do konce procesu (nový díl, nový list výkresu) a volby okna a myši tam účinek
 * nemají (ℹ ui.no-view – nikdy tiše).
 */
import type { SettingsCmd } from "../../agent-settings";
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
