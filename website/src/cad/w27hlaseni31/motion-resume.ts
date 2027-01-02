/**
 * Vlna 27: kolize dlouhého pohybu přežijí přerušený běh a běh včas řekne, jak dlouho a s jakou pamětí poběží.
 *  - `resumeClashes`: dvojice (obsah dílů + vzájemná poloha) hotové v dřívějším běhu si jádro vezme z uložených, nové se ukládají
 *    po každé poloze; stejná poloha při jiném počtu kroků se tak také nepočítá znovu;
 *  - `MotionEstimate`: po prvních polohách odhad zbývajícího času a paměti na konci, jednou za výpočet.
 */
import type { AsmEnv } from "../asm-agent";
import type { ClashDetail, ClashPair } from "../clash-class";
import type { PairStore } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { tr } from "../i18n";
import type { CadDoc } from "../types";

export type ResumeCount = { /** převzaté dvojice */ seeded: number };

type Env = Required<Pick<AsmEnv, "interference" | "clashDetail">>;
const idOf = (p: ClashPair) => `${(p.aPath ?? [p.a]).join("/")}|${(p.bPath ?? [p.b]).join("/")}`;

/** kontrola a zařazení kolizí s úložištěm; `count` sčítá, kolik výsledků se převzalo */
export function resumeClashes(kernel: Pick<KernelApi, "interference" | "clashDetail" | "generation">, pairs: PairStore, count: ResumeCount): Env {
  // uložené dvojice se jádru předají jednou (drží si je), po restartu jádra znovu
  let given: number | null = null;
  /** klíče dvojic poslední kontroly – zařazení se ptá hned po ní na tutéž polohu */
  let keys = new Map<string, string>();
  let cls: Record<string, unknown> | null = null;
  return {
    interference: async (doc) => {
      const gen = kernel.generation();
      const res = await kernel.interference(doc, { fresh: true, ...(given === gen ? {} : { seed: pairs.load() }) });
      given = gen;
      const st = res.stats;
      keys = new Map(res.map((p, i) => [idOf(p), st?.keys?.[i] ?? ""]));
      if (st?.fresh) (pairs.append ?? pairs.save)(st.fresh);
      count.seeded += st?.seeded ?? 0;
      // výsledek studie to nenese
      delete st?.fresh;
      delete st?.keys;
      return res;
    },
    clashDetail: async (doc, list) => {
      const store = pairs.classes;
      if (!store) return kernel.clashDetail(doc, list);
      cls ??= store.load();
      return storedDetail(kernel, doc, list, list.map((p) => keys.get(idOf(p)) ?? ""), cls, store);
    },
  };
}

/** zařazení dvojic s uloženými výsledky: `at` = klíč dvojice (obsah dílů + vzájemná poloha), do jádra jdou jen dvojice bez výsledku */
async function storedDetail(kernel: Pick<KernelApi, "clashDetail">, doc: CadDoc, list: ClashPair[], at: readonly string[], cls: Record<string, unknown>, store: NonNullable<PairStore["classes"]>): Promise<ClashDetail[]> {
  const need = list.filter((_p, i) => !at[i] || !cls[at[i]]);
  const got = need.length ? await kernel.clashDetail(doc, need) : [];
  const fresh: Record<string, unknown> = {};
  let n = 0;
  const out = list.map((p, i): ClashDetail => {
    const base: ClashPair = { a: p.a, b: p.b, volume: p.volume, ...(p.aPath ? { aPath: p.aPath } : {}), ...(p.bPath ? { bPath: p.bPath } : {}) };
    const old = at[i] ? cls[at[i]] : undefined;
    if (old) return { ...base, ...(old as Pick<ClashDetail, "cls" | "why">) };
    const x = got[n++];
    // co jádro nezařadilo, se zkusí příště znovu
    if (at[i] && x.why !== "missing-component" && x.why !== "no-geometry" && x.why !== "kernel-failed") {
      const rest: Record<string, unknown> = { ...x };
      for (const k of ["a", "b", "volume", "aPath", "bPath"]) delete rest[k];
      fresh[at[i]] = rest;
    }
    return x;
  });
  Object.assign(cls, fresh);
  if (Object.keys(fresh).length) store.append(fresh);
  return out;
}

/** KT28-21: zařazení dvojic jedné kontroly (`kolize`) – po změně dílu se zařazují jen jeho dvojice; `keys` = `stats.keys` kontroly */
export function resumeDetail(kernel: Pick<KernelApi, "clashDetail">, pairs: PairStore | undefined, keys: readonly string[] | undefined): Pick<KernelApi, "clashDetail"> {
  const store = pairs?.classes;
  if (!store || !keys?.length) return { clashDetail: (d, l) => kernel.clashDetail(d, l) };
  return { clashDetail: (d, l) => storedDetail(kernel, d, l, keys.length === l.length ? keys : [], store.load(), store) };
}

export type EstimateInput = { rssMB: number; freeMB: number; maxMB: number; /** halda jádra a mez, nad kterou se jádro vymění (w27hlaseni31/kernel-renew.ts) */ kernelMB?: number; renewMB?: number; /** čas kontroly mezi polohami dosud a její mez [ms] – nad mezí už nepřibývá */ refineMs?: number; refineMaxMs?: number };
/** nejdřív po tolika polohách a po tolika ms */
const FROM = 4;
const AFTER_MS = 15_000;
/** kratší zbytek nestojí za řádek */
const WORTH_S = 60;

const dur = (s: number) => (s < 90 ? tr("{0} s", Math.round(s)) : s < 5400 ? tr("{0} min", Math.round(s / 60)) : tr("{0} h", (Math.round(s / 360) / 10).toString().replace(".", ",")));

export class MotionEstimate {
  private t0 = 0;
  private rss0 = 0;
  private ref0 = 0;
  private k0 = -1;
  private said = false;
  private warned = false;
  /** hotová poloha `k` z `n` (0…n); null = není co říct */
  step(k: number, n: number, now: number, m: EstimateInput): string | null {
    if (this.k0 < 0 || k < this.k0) {
      [this.t0, this.rss0, this.ref0, this.k0, this.said, this.warned] = [now, m.rssMB, m.refineMs ?? 0, k, false, false];
      return null;
    }
    const did = k - this.k0;
    const rest = n - k;
    if (did < FROM || rest <= 0 || now - this.t0 < AFTER_MS) return null;
    const ref = Math.max(0, (m.refineMs ?? 0) - this.ref0);
    const refRest = Math.min((ref / did) * rest, Math.max(0, (m.refineMaxMs ?? Infinity) - (m.refineMs ?? 0)));
    const restS = (((now - this.t0 - ref) / did) * rest + refRest) / 1000;
    // halda jádra roste nejvýš k mezi výměny jádra
    const cap = m.kernelMB !== undefined && m.renewMB ? m.rssMB + Math.max(0, m.renewMB - m.kernelMB) : Infinity;
    const end = Math.round(Math.min(cap, m.rssMB + (Math.max(0, m.rssMB - this.rss0) / did) * rest));
    const can = Math.min(m.maxMB > 0 ? m.maxMB : Infinity, m.rssMB + m.freeMB);
    const tight = end > can * 0.9;
    if (this.said && (!tight || this.warned)) return null;
    if (!tight && restS < WORTH_S) return null;
    this.said = true;
    this.warned = tight;
    const head = tr("pohyb s kolizemi: hotovo {0} z {1} poloh, zbývá asi {2}; paměť běhu {3} MB, na konci asi {4} MB", k + 1, n + 1, dur(restS), Math.round(m.rssMB), end);
    const kernel = m.kernelMB !== undefined && m.renewMB ? `; ${tr("jádro CAD má z toho {0} MB (jeho strop 4096 MB je pevný, --max-mem ho nezvýší; od {1} MB se samo obnoví)", m.kernelMB, m.renewMB)}` : "";
    const keep = tr("hotové dvojice se průběžně ukládají do výstupní složky – po přerušení pusťte stejný příkaz se stejným --out, pokračuje, kde skončil");
    return tight ? `⚠ ${head}${kernel}; ${tr("k dispozici je asi {0} MB, běh nemusí doběhnout: pouštějte výpočty po jednom, případně jen skupinu dílů (pohyb skupina \"A\" \"B\")", Math.round(can))}; ${keep}` : `ℹ ${head}${kernel}; ${keep}`;
  }
}
