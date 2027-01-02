"use client";
/**
 * Společný zásobník průběhů a oznámení (vlna 27, OK27-07 až 10): jedno místo pro 3D, výkres i 2D. Každá operace má svůj řádek,
 * nejnovější je nahoře, zásobník drží u spodního okraje – hotový řádek pod prstem neujede. Hotové řádky zmizí společně, až nic
 * neběží; chyba a varování zůstanou do zavření. Zdroje: průběhy (cad/w27oznameni/ops.ts), exporty 3D (appRuns), akce čekající na
 * výpočet (outputGate) a výpočet jádra. Celá aplikace se kvůli průběhu nepřekresluje.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cad, type CadProgress } from "@/cad/client";
import { cadLocale, tr } from "@/cad/i18n";
import { exportPhaseText } from "@/cad/engine/export-phases";
import { isFinal, runStateText, type RunEntry } from "@/cad/engine/run-queue";
import { onOpenProgress } from "@/cad/w26vykon/open-progress";
import { etaMs, isLive, ops, stays, type OpAction, type OpState } from "@/cad/w27oznameni/ops";
import { stackSpot, type Spot } from "@/cad/w27oznameni/spot";
import type { Box } from "@/cad/w27okna/place";
import { cn } from "@/lib/cn";
import { buildWatchNow } from "../build-watch";
import { CadIcon } from "../cad-icons";
import { progressLabel } from "../compute-chip";
import { appRuns, outputGate } from "../run-host";
import { quietExports } from "../run-chip";
import { exportFiles, exportNotes, forgetExport } from "./export-notes";
import { kernelNow, windowWork } from "../w28vazba/prubeh-okna";
import { workText } from "@/cad/w28vazba/prubeh";
import { slotRef } from "./slot";

const SHOW_AFTER = 300;
const LAZY_AFTER = 250;
const STALL = 5_000;
/** jak dlouho po konci poslední operace hotové řádky zůstanou */
const LINGER = 6_000;
const MANY = 3;

const fmts = new Map<string, Intl.NumberFormat>();
const secs = (ms: number) => {
  const d = ms < 10_000 ? 1 : 0;
  const k = `${cadLocale()}|${d}`;
  let f = fmts.get(k);
  if (!f) fmts.set(k, (f = new Intl.NumberFormat(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d })));
  return f.format(ms / 1000);
};
const kb = (b: number) => (b >= 1048576 ? `${(b / 1048576).toLocaleString(cadLocale(), { maximumFractionDigits: 1 })} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${b} B`);

/** odběr s nejvýš čtyřmi překresleními za sekundu; `now` hlásí změnu stavu hned */
function useQuarter(subscribe: (f: (now?: boolean) => void) => () => void) {
  const [, set] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    let last = 0;
    const go = () => {
      if (t) clearTimeout(t);
      t = null;
      last = Date.now();
      set((n) => n + 1);
    };
    const off = subscribe((now) => {
      if (now) go();
      else t ??= setTimeout(go, Math.max(0, 250 - (Date.now() - last)));
    });
    go();
    return () => {
      off();
      if (t) clearTimeout(t);
    };
  }, [subscribe]);
}
const onKernel = (f: (now?: boolean) => void) => {
  let had = !!kernelNow();
  const tick = () => {
    const has = !!kernelNow();
    f(has !== had && !has);
    had = has;
  };
  const a = cad.onProgress(tick);
  const b = onOpenProgress(tick);
  return () => {
    a();
    b();
  };
};
const finals = () => appRuns.list("export").filter((e) => isFinal(e.state)).length + appRuns.pending().length * 1000;
const onRuns = (f: (now?: boolean) => void) => {
  let was = finals();
  return appRuns.subscribe(() => {
    const n = finals();
    f(n !== was);
    was = n;
  });
};

type Row = {
  id: string;
  at: number;
  state: OpState;
  title: string;
  text?: React.ReactNode;
  tip?: string;
  pct?: number;
  eta?: number | null;
  ms?: number;
  cancel?: () => void;
  cancelTip?: string;
  cancelAttr?: string;
  actions?: OpAction[];
  close?: () => void;
  tall?: boolean;
  keep?: boolean;
  attrs?: Record<string, string | number | undefined>;
  /** drží se po dokončení jen do uplynutí `LINGER` */
  endedAt?: number;
};

/* ── zdroje řádků ── */
const PART: Record<string, [number, number]> = { model: [0, 10], convert: [10, 60], verify: [70, 25], write: [95, 5] };
const exportOps = ["export", "exportStats", "validity", "check", "build", "asmParts"];

/** text a procenta výpočtu jádra */
function kernelView(p: CadProgress, now: number) {
  const total = now - p.startedAt;
  const done = p.phase === "feature" && p.total > 0 ? Math.min(p.total, Math.max(0, p.index + 1)) : 0;
  const pct = p.phase === "feature" && p.total > 0 ? Math.round((done / p.total) * 100) : undefined;
  const step = Math.max(0, now - p.featureAt);
  // ZV28-03: zbývající čas jen z naměřených posunů (w28vazba), jinak neznámo
  const work = windowWork(now);
  return { total, pct, eta: work?.left != null ? work.left * 1000 : null, tip: work ? workText(work) : undefined, stall: step > STALL ? step : 0 };
}
const Kernel = ({ p, pct }: { p: CadProgress; pct?: number }) => (
  <span data-compute={p.phase} data-compute-pct={pct}>
    <span data-compute-label>{progressLabel(p)}</span>
  </span>
);

/** export, který napřed čekal na výpočet, drží místo svého čekajícího řádku (pořadí se pod prstem nezmění) */
const waited = new Map<string, number>();
const places = new Map<string, number>();
function placeOf(e: RunEntry): number {
  let at = places.get(e.id);
  if (at === undefined) {
    const w = waited.get(e.label);
    at = w !== undefined && e.queuedAt >= w ? w : e.queuedAt;
    waited.delete(e.label);
    places.set(e.id, at);
    if (places.size > 200) places.delete(places.keys().next().value!);
  }
  return at;
}

function exportRow(e: RunEntry, now: number, k: CadProgress | null): Row {
  const r = e.result ?? {};
  const note = exportNotes.get(e.id);
  const live = !isFinal(e.state);
  const kv = k && e.state === "running" && e.phase !== "write" ? kernelView(k, now) : null;
  const part = PART[e.phase ?? ""];
  const inner = e.phase !== "write" && e.progress && e.progress.total > 0 ? Math.min(1, (e.progress.index + 1) / e.progress.total) : 0;
  const pct = e.state === "running" && part ? Math.round(part[0] + part[1] * inner) : undefined;
  const ms = e.ms ?? (e.startedAt !== undefined ? now - e.startedAt : 0);
  const chk = r.check ? (r.check.ok ? (r.check.note ? "unchecked" : "ok") : "fail") : "none";
  const level = note?.level ?? (chk === "fail" ? "warn" : null);
  const state: OpState = live ? (e.state === "running" ? "run" : "wait") : e.state === "done" ? (level === "error" || level === "warn" ? level : "done") : e.state === "error" ? "error" : "cancelled";
  const text = live
    ? e.state === "queued"
      ? tr("čeká na dokončení předchozí úlohy")
      : kv
        ? <Kernel p={k!} pct={kv.pct} />
        : e.phase
          ? exportPhaseText(e.phase, r.format ?? "")
          : tr("Připravuji export…")
    : note
      ? note.text
      : [r.bytes !== undefined && r.written !== false ? kb(r.bytes) : "", r.check?.text ?? "", r.note ?? "", e.error ?? ""].filter(Boolean).join(" · ") || runStateText(e.state);
  const file = exportFiles.get(e.id);
  return {
    id: e.id,
    at: placeOf(e),
    state,
    title: e.label,
    text: note && !live ? <div data-export-check={note.level} data-export-format={note.format}>{note.text}</div> : text,
    ...(typeof text === "string" ? { tip: text } : {}),
    // ukazatel jde podle fází exportu; čas se z nich odhadnout nedá, jen z naměřeného kroku jádra
    ...(pct !== undefined ? { pct, eta: kv?.eta ?? null } : {}),
    ms,
    ...(live ? { cancel: () => void appRuns.cancel(e.id), cancelAttr: "data-export-cancel" } : { close: () => forgetExport(e.id), endedAt: e.endedAt ?? now }),
    ...(file && !live ? { actions: file } : {}),
    attrs: { "data-export-job": e.id, "data-export-state": e.state, "data-export-phase": e.phase ?? "", "data-export-rev": r.modelRev ?? "", "data-export-check": chk, "data-export-file": r.file ?? "" },
  };
}

function useRows(now: number, onCancel: () => void): Row[] {
  useQuarter(ops.subscribe as (f: (now?: boolean) => void) => () => void);
  useQuarter(onKernel);
  useQuarter(onRuns);
  useSyncExternalStore((f) => outputGate.subscribe(f), () => outputGate.version, () => 0);
  useSyncExternalStore(exportNotes.subscribe, exportNotes.version, () => 0);
  const k = kernelNow();
  const rows: Row[] = [];
  const exports = appRuns.list("export").filter((e) => !exportNotes.gone(e.id) && (!quietExports.has(e.id) || (isFinal(e.state) && e.state !== "done")));
  const running = appRuns.list("export").find((e) => e.state === "running");
  let owned = !!k && !!running && !quietExports.has(running.id) && exportOps.includes(k.op) && running.phase !== "write";
  for (const e of exports) rows.push(exportRow(e, now, owned && e === running ? k : null));
  for (const w of outputGate.list()) {
    waited.set(w.label, w.since);
    rows.push({ id: w.id, at: w.since, state: "wait", title: w.label, text: tr("Čekám na dokončení výpočtu…"), ms: now - w.since, cancel: w.cancel, cancelTip: tr("Akce se neprovede; výpočet poběží dál"), cancelAttr: "data-run-wait-cancel", attrs: { "data-run-wait": w.what } });
  }
  for (const o of ops.list()) {
    const mine = !!k && !owned && o.state === "run" && !!o.kernel?.includes(k.op);
    if (o.lazy && o.state === "run" && now - o.at < LAZY_AFTER) continue;
    if (mine) owned = true;
    const kv = mine ? kernelView(k!, now) : null;
    const ms = (o.endedAt ?? now) - (o.startedAt ?? o.at);
    const pct = o.pct ?? kv?.pct;
    rows.push({ id: o.id, at: o.at, state: o.state, title: o.title, text: o.state === "wait" ? tr("čeká na dokončení předchozí úlohy") : mine ? <Kernel p={k!} pct={kv!.pct} /> : (o.text ?? (o.state === "run" ? tr("pracuji…") : o.state === "cancelled" ? tr("zrušeno – soubor nevznikl") : tr("hotovo"))), ...(o.text ? { tip: o.text } : {}), ...(pct !== undefined && o.state === "run" ? { pct, eta: etaMs(pct, ms) } : {}), ms, ...(o.cancel && isLive(o.state) ? { cancel: o.cancel, cancelAttr: o.cancelAttr ?? "data-op-cancel" } : {}), ...(isLive(o.state) ? {} : { close: () => ops.dismiss(o.id), endedAt: o.endedAt }), ...(o.actions ? { actions: o.actions } : {}), ...(o.tall ? { tall: true } : {}), ...(o.keep ? { keep: true } : {}), attrs: { "data-op": o.id, "data-op-state": o.state, ...o.attrs } });
  }
  const nth = new Map(rows.map((r, i) => [r.id, i]));
  rows.sort((a, b) => b.at - a.at || nth.get(b.id)! - nth.get(a.id)!);
  if (k && !owned && now - k.startedAt >= SHOW_AFTER) {
    const v = kernelView(k, now);
    const rev = k.op === "build" ? buildWatchNow()?.state(now)?.rev : undefined;
    rows.unshift({ id: "compute", at: k.startedAt, state: "run", title: progressLabel(k), text: `${tr("celkem {0} s", secs(v.total))}${v.stall ? ` · ${tr("bez průběhu {0} s", secs(v.stall))}` : ""}`, tip: v.tip ?? tr("čas od posledního hlášení průběhu – výpočet dál běží"), ...(v.pct !== undefined ? { pct: v.pct, eta: v.eta } : {}), cancel: onCancel, cancelTip: tr("Ukončí výpočet a vrátí dokument do stavu před ním"), cancelAttr: "data-compute-cancel", attrs: { "data-compute": k.phase, "data-compute-pct": v.pct, "data-compute-rev": rev, "data-compute-stall": v.stall ? Math.round(v.stall / 1000) : undefined } });
  }
  return rows;
}

const ICON: Record<OpState, string> = { wait: "…", run: "", done: "✓", warn: "!", error: "!", cancelled: "–" };
const word = (s: OpState) => (s === "wait" ? tr("čeká") : s === "run" ? tr("počítá") : s === "done" ? tr("dokončeno") : s === "warn" ? tr("varování") : s === "error" ? tr("chyba") : tr("zrušeno"));

/** krátké jméno pro tlačítka: jen soubor, ne i formát */
const krat = (title: string) => title.split(" · ").pop()!;
/** poslední pohyb ukazatele nad zásobníkem (klik do tlačítka, které se pod prstem právě vyměnilo, se nepočítá) */
let moved = 0;
function RowView({ r, slot }: { r: Row; /** sbalený zásobník: v témž místě se střídají operace */ slot?: boolean }) {
  const [open, setOpen] = useState(false);
  const sig = `${r.id}|${isLive(r.state)}`;
  const swap = useRef({ sig, at: 0 });
  if (swap.current.sig !== sig) swap.current = { sig, at: Date.now() };
  const safe = (f?: () => void) => () => {
    const { at } = swap.current;
    if (at && Date.now() - at < 500 && moved <= at) return;
    f?.();
  };
  const pc = isLive(r.state) ? [r.pct !== undefined ? `${r.pct} %` : "", r.eta != null ? tr("zbývá ~{0} s", secs(r.eta)) : r.ms !== undefined && r.state === "run" && r.ms > 1000 ? `${secs(r.ms)} s${r.ms > 10_000 ? `, ${tr("kolik zbývá: neznámo")}` : ""}` : ""].filter(Boolean).join(" · ") : "";
  const long = stays(r.state) && !!r.tip && r.tip.length > 46;
  return (
    <li className={cn("cad-zas-radek", open && "je-cely")} data-stav={r.state} data-slot={slot || undefined} {...r.attrs}>
      <span className="cad-zas-znak" aria-hidden>
        {ICON[r.state]}
      </span>
      <div className="cad-zas-text">
        <p className="cad-zas-nazev" title={r.title}>
          {r.id === "compute" ? <span data-compute-label>{r.title}</span> : r.title}
          <span className="sr-only">, {word(r.state)}</span>
        </p>
        <div className="cad-zas-krok" title={r.tip}>
          {pc && <b>{pc}</b>}
          <div>{r.text}</div>
        </div>
        {r.tall && <div className="cad-zas-akce">{r.actions?.map((a) => <button key={a.id} type="button" data-op-action={a.id} className={cn("cad-zas-tl", a.danger && "je-smazat")} onClick={safe(a.run)}>{a.label}</button>)}</div>}
      </div>
      <div className="cad-zas-prave">
        {r.cancel ? (
          <button type="button" {...{ [r.cancelAttr ?? "data-op-cancel"]: "" }} onClick={safe(r.cancel)} title={r.cancelTip} aria-label={`${tr("Zrušit")}: ${krat(r.title)}`} className="cad-zas-tl">
            {tr("Zrušit")}
          </button>
        ) : (
          <>
            {long && (
              <button type="button" data-op-more aria-expanded={open} onClick={() => setOpen((v) => !v)} className="cad-zas-tl">
                {tr("Podrobnosti")}
              </button>
            )}
            {!r.tall && !long && r.actions?.slice(0, 1).map((a) => (
              <button key={a.id} type="button" data-op-action={a.id} onClick={safe(a.run)} aria-label={`${a.label}: ${krat(r.title)}`} className="cad-zas-tl">
                {a.label}
              </button>
            ))}
            {r.close && (
              <button type="button" data-op-close onClick={safe(r.close)} aria-label={`${tr("Zavřít")}: ${krat(r.title)}`} className="cad-zas-x">
                <CadIcon name="x" className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}
      </div>
      {isLive(r.state) && (
        <span className={cn("cad-zas-pruh", r.pct === undefined && r.state === "run" && "je-neznamy")} role="progressbar" aria-label={r.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct}>
          <i style={{ transform: `scaleX(${(r.pct ?? 0) / 100})` }} />
        </span>
      )}
    </li>
  );
}

/* ── místo na obrazovce ── */
/** co zásobník nesmí zakrýt ve 3D, ve výkresu ani ve 2D */
const PEVNE = "[data-okno-panel], [data-viewcube], [data-visbar], [data-command-window], [data-okno-pevne], [data-motion-player], [data-zoom-bar], [data-drawing-zoom], [data-drawing-status] > *, [data-panel-open], [data-draft-props], [data-info-chips] > *, [data-chips-values] > *, [data-soft-note], [data-insert-stale], [data-outputs-panel], [data-cad-menu], #cad-microtip, .cad-okno, .cad-panel, .cad-pruh, [data-measure-label], [data-pick-tip]";
const workArea = (): HTMLElement | null => document.querySelector<HTMLElement>("[data-draft-main]") ?? document.querySelector<HTMLElement>("main[data-sheet]") ?? [...document.querySelectorAll<HTMLElement>("main")].find((m) => m.querySelector(":scope > .cad-obraz")) ?? null;

function usePlace(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let spot: Spot | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    // když se seznam nevejde, stojí u spodního okraje (tam je, co právě běží), dokud si ho člověk neposune jinam
    let dole = true;
    const list = () => el.querySelector<HTMLElement>(".cad-zas-seznam");
    const onScroll = (e: Event) => {
      const l = e.target as HTMLElement;
      if (l === list()) dole = l.scrollHeight - l.clientHeight - l.scrollTop < 3;
    };
    el.addEventListener("scroll", onScroll, true);
    /** co rozhoduje o místě: okno, překážky a obsah zásobníku */
    const state = (o: DOMRect, taken: Box[]) => JSON.stringify([window.innerWidth, window.innerHeight, o.x, o.y, o.width, o.height, taken, el.offsetHeight, list()?.scrollHeight]);
    let last = "";
    /** `look` = pravidelná obhlídka: když se nic nepohnulo, nezapisuje styly – každý zápis nutil stránku znovu rozložit i při otáčení modelu */
    const put = (look = false) => {
      if (!el.offsetHeight) return void (spot = null);
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const main = workArea()?.getBoundingClientRect();
      let o = main && main.width > 120 && main.height > 120 ? main : new DOMRect(0, 0, vw, vh);
      const phone = vw < 640;
      // spodní list (formulář, vybraný díl) bývá větší než 60 % obrazu a jako překážka by se níže přeskočil: stojí se jen nad ním
      const sheetTop = phone ? Math.min(vh, ...[...document.querySelectorAll("[data-bottom-sheet]")].map((x) => x.getBoundingClientRect()).filter((r) => r.height > 0 && r.top < vh).map((r) => r.top)) : vh;
      if (sheetTop < o.bottom && sheetTop >= 70) o = sheetTop - o.top >= 70 ? new DOMRect(o.left, o.top, o.width, sheetTop - o.top) : new DOMRect(0, 0, vw, sheetTop);
      const taken: Box[] = [];
      const add = (x: Element) => {
        if (el.contains(x) || x.contains(el)) return;
        const r = x.getBoundingClientRect();
        if (!r.width || !r.height || r.width * r.height > 0.6 * o.width * o.height || r.right <= o.left || r.left >= o.right || r.bottom <= o.top || r.top >= o.bottom) return;
        const c = getComputedStyle(x);
        if (c.visibility === "hidden" || c.opacity === "0" || c.display === "contents") return;
        taken.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
      };
      const view = workArea();
      // vedle zásobníku je místa dost: údaje o dílu uhnou jemu (stack.css), ne on jim
      const vedle = !phone && o.width >= 720;
      for (const x of document.querySelectorAll(PEVNE)) if (!vedle || !x.closest("[data-info-chips]")) add(x);
      if (view?.querySelector(":scope > .cad-obraz")) for (const x of view.children) if (!x.matches(".cad-obraz, [data-info-chips]")) add(x);
      if (look && state(o, taken) === last) return;
      const cap = phone ? vh / 3 : 0.6 * o.height;
      let best: { s: Spot; w: number } | null = null;
      for (const w of [340, 280, 220]) {
        const width = Math.min(w, o.width - 16);
        el.style.width = `${width}px`;
        el.style.maxHeight = "none";
        const want = Math.min(el.offsetHeight, cap);
        const s = stackSpot({ w: o.width, h: o.height }, { w: width, h: want }, taken, spot);
        if (!best || (s.h >= want && best.s.h < want) || s.h > best.s.h * 1.5) best = { s, w: width };
        if (s.h >= want) break;
      }
      spot = best!.s;
      el.style.width = `${best!.w}px`;
      el.style.maxHeight = `${Math.floor(Math.min(cap, spot.h))}px`;
      el.style.right = `${Math.round(vw - o.right + spot.right)}px`;
      el.style.bottom = `${Math.round(vh - o.bottom + spot.bottom)}px`;
      el.style.visibility = "visible";
      document.documentElement.toggleAttribute("data-zas-vpravo", vedle && spot.right + spot.bottom < 60);
      const l = list();
      if (l && dole && l.scrollHeight > l.clientHeight) l.scrollTop = l.scrollHeight;
      last = state(o, taken);
    };
    // okno kolem se změnilo (otevřený list, panel): místo se hledá jednou v příštím snímku, ne uvnitř překreslení okna
    let asked = 0;
    const soon = () => void (asked ||= requestAnimationFrame(() => ((asked = 0), put())));
    const watch = new ResizeObserver(() => put());
    let seen: HTMLElement | null = null;
    const near = new ResizeObserver(soon);
    const mo = new MutationObserver(() => {
      follow(true);
      soon();
    });
    const follow = (force = false) => {
      const a = workArea();
      if (a === seen && !force) return;
      seen = a;
      near.disconnect();
      mo.disconnect();
      if (!a) return;
      near.observe(a);
      for (const x of a.children) near.observe(x);
      mo.observe(a, { childList: true });
      if (a.parentElement) mo.observe(a.parentElement, { childList: true });
    };
    // prázdný zásobník nic nehlídá ani neměří
    const mine = new ResizeObserver(() => {
      if (el.offsetHeight && !timer) {
        follow(true);
        timer = setInterval(() => {
          follow();
          put(true);
        }, 150);
      } else if (!el.offsetHeight && timer) {
        clearInterval(timer);
        timer = null;
        near.disconnect();
        mo.disconnect();
        seen = null;
        spot = null;
        dole = true;
        document.documentElement.removeAttribute("data-zas-vpravo");
        el.style.visibility = "hidden"; // první snímek příště rovnou na svém místě
        return;
      }
      put();
    });
    mine.observe(el);
    watch.observe(document.documentElement);
    return () => {
      el.removeEventListener("scroll", onScroll, true);
      document.documentElement.removeAttribute("data-zas-vpravo");
      mine.disconnect();
      watch.disconnect();
      near.disconnect();
      mo.disconnect();
      cancelAnimationFrame(asked);
      if (timer) clearInterval(timer);
    };
  }, [ref]);
}

export function TaskStack({ onCancel }: { /** Zrušit u výpočtu jádra */ onCancel: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const rows = useRows(Date.now(), onCancel);
  const live = rows.filter((r) => isLive(r.state));
  const kernel = !!kernelNow();
  const [user, setUser] = useState<boolean | null>(null);
  const [over, setOver] = useState(false);
  usePlace(box);

  // ozdobné animace za výpočtu stojí (globals.css) – kreslila by se kvůli nim celá stránka 60× za sekundu
  useEffect(() => {
    document.documentElement.toggleAttribute("data-mcad-busy", kernel);
    return () => document.documentElement.removeAttribute("data-mcad-busy");
  }, [kernel]);
  const tick = live.length > 0 || kernel || ops.list().some((o) => o.lazy && isLive(o.state));
  useEffect(() => {
    if (!tick) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [tick]);
  void now;

  // hotové řádky zmizí společně, až poslední operace skončí a ukazatel ani klávesnice na nich nestojí
  const ended = rows.filter((r) => r.endedAt !== undefined && !r.keep && !stays(r.state));
  const key = ended.map((r) => r.id).join();
  const drop = useRef<Row[]>([]);
  drop.current = ended;
  const jobs = live.some((r) => r.id !== "compute");
  useEffect(() => {
    if (!key || jobs || over) return;
    const t = setTimeout(() => drop.current.forEach((r) => r.close?.()), LINGER);
    return () => clearTimeout(t);
  }, [key, jobs, over]);
  const none = !rows.length;
  useEffect(() => {
    if (none) {
      setUser(null);
      setOver(false);
    }
  }, [none]);

  // čtečka: začátek a konec operace, ne každé procento
  const [say, setSay] = useState("");
  const was = useRef(new Map<string, OpState>());
  const states = rows.map((r) => `${r.id}:${r.state}`).join();
  useEffect(() => {
    const next = new Map<string, OpState>();
    const out: string[] = [];
    for (const r of rows) {
      next.set(r.id, r.state);
      const old = was.current.get(r.id);
      if (r.id !== "compute" && (old ? isLive(old) && !isLive(r.state) : true)) out.push(`${r.title}, ${word(r.state)}`);
    }
    was.current = next;
    if (out.length) setSay(out.join(". "));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- jen při změně stavu, ne při každém procentu
  }, [states]);

  const errors = rows.filter((r) => r.state === "error").length;
  const many = rows.length > MANY;
  const open = user ?? !many;
  const first = live.find((r) => r.state === "run") ?? live[live.length - 1] ?? rows[0];
  const shown = open ? rows : user === false || !first ? [] : [first];
  const head = rows.length > 1 || user !== null;
  const title = live.length > 4 ? tr("Běží {0} úloh", live.length) : live.length > 1 ? tr("Běží {0} úlohy", live.length) : live.length ? tr("Běží 1 úloha") : errors ? tr("Hotovo, s chybou") : tr("Hotovo");
  const exp = rows.some((r) => r.attrs?.["data-export-job"]);
  return (
    <>
      <div
        ref={box}
        data-task-stack={rows.length}
        role="region"
        aria-label={tr("Průběhy a oznámení")}
        className="cad-zasobnik"
        onPointerMove={() => (moved = Date.now())}
        onPointerEnter={(e) => e.pointerType === "mouse" && setOver(true)}
        onPointerLeave={() => setOver(false)}
        onFocus={(e) => e.target.matches(":focus-visible") && setOver(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(false)}
      >
        <div ref={slotRef.toast} className="cad-zas-misto" data-stack-slot="toast" />
        <div ref={slotRef.question} className="cad-zas-misto cad-zas-otazka" data-stack-slot="question" />
        <div ref={slotRef.question2} className="cad-zas-misto cad-zas-otazka" data-stack-slot="question" />
        <div ref={slotRef.note} className="cad-zas-misto" data-stack-slot="note" />
        {rows.length > 0 && (
          <div className="cad-zas-karta" data-zas-open={open || undefined} {...(exp ? { "data-export-list": "" } : {})}>
            {head && (
              <div className="cad-zas-hlava">
                <button type="button" data-stack-toggle aria-expanded={open} onClick={() => setUser(!open)} className="cad-zas-shrnuti">
                  <CadIcon name="chevronRight" className={cn("h-3 w-3 transition-transform", open && "rotate-90")} />
                  <span>{title}</span>
                  {errors > 0 && <em>{tr("chyb: {0}", errors)}</em>}
                </button>
                {rows.some((r) => r.close) && (
                  <button type="button" data-export-list-close data-stack-clear onClick={() => rows.forEach((r) => r.close?.())} className="cad-zas-tl">
                    {tr("Zavřít hotové")}
                  </button>
                )}
              </div>
            )}
            {shown.length > 0 && (
              <ul className="cad-zas-seznam">
                {shown.map((r) => (
                  <RowView key={open ? r.id : "slot"} r={r} slot={!open} />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {say}
      </p>
    </>
  );
}
