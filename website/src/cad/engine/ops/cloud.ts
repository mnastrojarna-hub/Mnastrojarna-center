/** `mezipaměť …` (agent-cloud.ts, vlna 26 C1): totéž co karta „Rychlé znovuotevření sestavy“ a Nastavení → Soubory. */
import { tr } from "../../i18n";
import type { BuildResult } from "../../types";
import { MNCAD_VERSION } from "../../w25gui18/app-version";
import { findSaved, partsOf, saveAsm } from "../../w26cloud/asm";
import { cloudLink, deleteSet } from "../../w26cloud/cloud";
import { cloudConfig } from "../../w26cloud/config";
import { isViewDoc } from "../../w26cloud/format";
import { cloudHost } from "../../w26cloud/host";
import { cloudState, dropRecord } from "../../w26cloud/state";
import { coded, sayKv, type OpHandler } from "./util";
import { quiet } from "../../w28hlaseni/quiet";

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const mb = (n: number) => (n / 1048576).toFixed(2);

export const cloudOp: OpHandler<"cloud"> = async (op, ctx) => {
  const c = op.cmd;
  const host = cloudHost();
  const doc = ctx.run.doc;
  const fail = (why: string) => coded(ctx, "cloud.failed", { args: [why] });
  if (c.op === "status") {
    const s = cloudState();
    const room = host?.localOn?.() ? await host.localRoom?.().catch((bug0) => quiet(bug0, "cloud.room", null)) : null;
    return sayKv(
      ctx,
      `cloud=${!cloudConfig() ? "unavailable" : host?.allowed() ? "on" : "off"} local=${host?.localOn?.() ? "on" : "off"} days=${host?.days() ?? s.days} saved=${s.sets.length}${room ? ` local_mb=${mb(room.bytes)}` : ""}`,
      !cloudConfig() ? tr("Cloud: zatím není k dispozici.") : host?.allowed() ? tr("Cloud: zapnutý, data se smažou po {0} dnech.", host.days()) : tr("Cloud: vypnutý."),
      room ? tr("Tento počítač: zapnuto, uloženo {0} dílů, {1} MB, volno {2} GB.", room.count, mb(room.bytes), room.free === null ? "?" : (room.free / 1073741824).toFixed(1)) : host?.localOn?.() ? tr("Tento počítač: zapnuto.") : tr("Tento počítač: vypnuto."),
      ...s.sets.map((r) => tr("V cloudu: sestava z {0}, {1} dílů, {2} MB, platí do {3}.", iso(r.at), r.parts, mb(r.bytes), iso(r.exp))),
    );
  }
  if (c.op === "delete" && c.local) {
    if (!host?.wipeLocal) return fail(tr("v příkazovém řádku smažte složku zadanou přepínačem --cache"));
    const n = await host.wipeLocal();
    return sayKv(ctx, `local=deleted parts=${n.count} mb=${mb(n.bytes)}`, tr("✓ Z počítače smazáno: {0} dílů, {1} MB.", n.count, mb(n.bytes)));
  }
  if (c.op === "delete" && c.all) {
    let n = 0;
    try {
      for (const r of cloudState().sets) {
        if (await deleteSet(r)) n++;
        dropRecord(r.id);
      }
    } catch (e) {
      return fail((e as Error).message);
    }
    return coded(ctx, "cloud.deleted", { args: [n] });
  }
  if (!doc || doc.kind !== "assembly" || !partsOf(doc).length) return fail(tr("nejdřív otevřete sestavu"));
  if (isViewDoc(doc)) return fail(tr("tohle je náhled z cloudu – uložte sestavu otevřenou z původního souboru"));
  if (c.op === "save" && c.to === "local") {
    if (!host?.local) return fail(tr("v příkazovém řádku uloží sestavu do počítače přepínač --cache SLOŽKA"));
    await host.local(doc);
    return coded(ctx, "cloud.local");
  }
  if (c.op === "save") {
    if (!cloudConfig()) return fail(tr("ukládání do cloudu zatím není k dispozici"));
    if (!host?.allowed()) {
      if (host?.ask) {
        host.ask();
        return coded(ctx, "cloud.asked");
      }
      return fail(tr("do cloudu se ukládá jen s přepínačem --cloud (nebo MNCAD_CLOUD=1)"));
    }
    const signal = (ctx.opts as { signal?: AbortSignal } | undefined)?.signal;
    try {
      const parts = partsOf(doc);
      const got = new Map<string, BuildResult>();
      for (const p of parts) {
        const r = host.resultOf?.(p.key);
        if (r) got.set(p.key, r);
      }
      const rest = parts.filter((p) => !got.has(p.key));
      if (rest.length) for (const r of await ctx.host.kernel.asmParts(rest, 0, rest.length, true)) got.set(r.key, r.result);
      const rec = await saveAsm(doc, (k) => got.get(k), MNCAD_VERSION, { days: c.days ?? host.days(), signal });
      return coded(ctx, "cloud.saved", { args: [rec.parts, mb(rec.bytes), iso(rec.exp)], data: { parts: rec.parts, bytes: rec.bytes, expires: iso(rec.exp) } });
    } catch (e) {
      if (signal?.aborted) throw e;
      return fail((e as Error).message);
    }
  }
  const f = await findSaved(partsOf(doc), MNCAD_VERSION);
  if (!f) return fail(tr("tato sestava v cloudu uložená není – mezipaměť uložit cloud"));
  if (c.op === "link") return sayKv(ctx, `link url=${cloudLink(f.rec)} expires=${iso(f.rec.exp)}`, tr("Odkaz pro jiné zařízení (platí do {0}): {1}", iso(f.rec.exp), cloudLink(f.rec)), tr("Klíč k sestavě je součástí odkazu. Kdo odkaz dostane, sestavu uvidí – posílejte ho jen tomu, komu ji chcete ukázat."));
  try {
    const del = await deleteSet(f.rec);
    dropRecord(f.rec.id);
    coded(ctx, "cloud.deleted", { args: [del ? 1 : 0] });
  } catch (e) {
    fail((e as Error).message);
  }
};
