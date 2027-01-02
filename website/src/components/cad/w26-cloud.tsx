"use client";
/**
 * Cloudová mezipaměť velkých sestav v okně (vlna 26, C1).
 *
 *  - karta v rohu se u velké sestavy jednou zeptá, kam ji uložit pro rychlé znovuotevření; práci neblokuje a bez odpovědi se
 *    nic neodešle. Dokud server funkci nemá, nabízí jen „tento počítač“;
 *  - odkaz a QR pro jiné zařízení, pruh sestavy otevřené odkazem, volby v Nastavení → Soubory.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import type { BuildResult, CadDoc } from "@/cad/types";
import { MCAD_VERSION } from "@/cad/w25gui18/app-version";
import { hasShape } from "@/cad/w28rychlost/file-shapes";
import { findSaved, partsOf, saveAsm } from "@/cad/w26cloud/asm";
import { isServed, keepView, removeSaved, type CloudView } from "@/cad/w26cloud/browser";
import { cloudLink, type CloudLink, type SaveProgress } from "@/cad/w26cloud/cloud";
import { CLOUD_DAYS_MAX, cloudConfig } from "@/cad/w26cloud/config";
import { isViewDoc } from "@/cad/w26cloud/format";
import { setCloudHost } from "@/cad/w26cloud/host";
import { CloudError } from "@/cad/w26cloud/net";
import { clampDays, cloudState, onCloudState, updateCloudState, type CloudRecord, type CloudState } from "@/cad/w26cloud/state";
import { isBigAsm } from "@/cad/w26vykon/asm-jobs";
import { diskHelps } from "@/cad/w26vykon/disk-helps";
import { diskRoom, liteEnabled, saveLiteNow, wipeLite, type DiskRoom } from "@/cad/w26vykon/lite-idb";
import { askConfirm } from "./ask-dialog";
import { CadIcon } from "./cad-icons";
import { scriptOwnsBuild } from "./gui-auto-report-browser";
import { reportGuiError } from "./gui-error-report";
import { ShareQr } from "./share-qr";
import { Num } from "./props";
import { Btn, Modal } from "./ui";
import { beginOp, isLive, ops, type OpHandle } from "@/cad/w27oznameni/ops";
import { InfoBar } from "./w27oznameni/info-bars";
import { StackSlot } from "./w27oznameni/slot";
import { quiet as quietly } from "@/cad/w28hlaseni/quiet";

const day = (t: number) => new Date(t).toLocaleDateString(cadLocale());
const mb = (n: number) => (n / 1048576).toLocaleString(cadLocale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
/** volné místo bývá v gigabajtech */
const size = (n: number) => (n >= 1e9 ? `${(n / 1073741824).toLocaleString(cadLocale(), { maximumFractionDigits: 0 })} GB` : `${mb(n)} MB`);
/** chyba přenosu nebo dat se nahlásí; strop, vypnutý cloud a zrušení jsou stav, ne chyba */
const isFault = (e: unknown) => !(e instanceof CloudError) || ["network", "damaged", "incomplete"].includes(e.reason);
const pageUrl = () => (typeof location !== "undefined" && location.protocol.startsWith("http") ? location.href.split(/[?#]/)[0] : undefined);

/** volby cloudu – překreslí se po každé změně */
export function useCloudState(): CloudState {
  const [s, set] = useState<CloudState>(() => ({ ask: true, auto: false, days: 10, sets: [] }));
  useEffect(() => {
    const f = () => set(cloudState());
    f();
    return onCloudState(f);
  }, []);
  return s;
}

/** Odkaz a QR kód: sestava na jiném zařízení. Klíč je jen v odkazu. */
export function CloudLinkDialog({ rec, onClose }: { rec: CloudLink & { exp: number }; onClose: () => void }) {
  const url = cloudLink(rec, pageUrl());
  const [note, setNote] = useState<string | null>(null);
  const copy = () => navigator.clipboard.writeText(url).then(() => setNote(tr("Odkaz zkopírován ✓")), () => setNote(tr("Označte odkaz a zkopírujte ho ručně.")));
  return (
    <Modal title={tr("Otevřít sestavu na jiném zařízení")} icon="share" tone="file" onClose={onClose} width="max-w-lg" footer={<Btn onClick={onClose}>{tr("Zavřít")}</Btn>}>
      <div className="space-y-3 text-[12.5px] leading-relaxed text-[#3c4856]" data-cloud-link>
        <p>{tr("Na druhém zařízení naskenujte kód nebo otevřete odkaz. Platí do {0}.", day(rec.exp))}</p>
        <div className="flex gap-2">
          <input readOnly value={url} aria-label={tr("Odkaz na sestavu")} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded border border-[#cfd6de] px-2 py-1.5 font-mono text-[12px]" />
          <Btn primary onClick={() => void copy()}>{tr("Kopírovat")}</Btn>
        </div>
        {note && <p role="status">{note}</p>}
        <p className="rounded border border-[#f1d9a7] bg-[#fff8e6] px-2 py-1.5 text-[#7a5600]">{tr("Klíč k sestavě je součástí odkazu. Kdo odkaz dostane, sestavu uvidí – posílejte ho jen tomu, komu ji chcete ukázat.")}</p>
        <ShareQr url={url} name="sestava" />
      </div>
    </Modal>
  );
}

type Card = { k: "ask"; asked?: boolean } | { k: "busy"; p: SaveProgress | null; local?: number } | { k: "done"; rec: CloudRecord | null; text: string } | { k: "fail"; text: string };
/** „Rychlé znovuotevření sestavy…“ v nabídce Soubor, v paletě i z textového příkazu otevře kartu */
let openCard: (() => void) | null = null;
export const showCloudCard = () => openCard?.();

const AUTO_IDLE = 20_000;
const AUTO_GAP = 600_000;

export function CloudCard({ doc, docKey, ready, resultOf }: { doc: CadDoc; docKey: string; /** celá sestava je načtená a nic se nepočítá */ ready: boolean; resultOf: (key: string) => BuildResult | undefined }) {
  const st = useCloudState();
  const [card, setCard] = useState<Card | null>(null);
  const [never, setNever] = useState(false);
  const [disk, setDisk] = useState<{ doc: string; room: DiskRoom } | null>(null);
  const [link, setLink] = useState<CloudRecord | null>(null);
  const asked = useRef(new Set<string>());
  const last = useRef(new Map<string, { id: string; at: number }>());
  const ctl = useRef<AbortController | null>(null);
  const cur = useRef({ doc, docKey, resultOf });
  cur.current = { doc, docKey, resultOf };
  const big = useMemo(() => ready && doc.kind === "assembly" && !isViewDoc(doc) && isBigAsm(doc), [ready, doc]);

  const helps = useCallback((d: CadDoc) => diskHelps(partsOf(d).map((p) => p.key), (k) => cur.current.resultOf(k)), []);
  const toLocal = useCallback(async (d: CadDoc) => {
    const parts = partsOf(d);
    const get = (k: string) => cur.current.resultOf(k);
    const r = await diskRoom(parts, get);
    if (r.free !== null && r.need > r.free) throw new Error(tr("na disku není dost místa: je potřeba asi {0} MB, prohlížeč má volných {1} MB", mb(r.need), mb(r.free)));
    await saveLiteNow(parts, get, { signal: ctl.current?.signal, onStep: (n, all) => ctl.current && setCard({ k: "busy", p: null, local: Math.round((100 * n) / Math.max(1, all)) }) });
  }, []);
  const save = useCallback(async (where: "cloud" | "local", quiet = false) => {
    if (ctl.current) return;
    const { doc: d, docKey: key } = cur.current;
    const c = (ctl.current = new AbortController());
    let rec: CloudRecord | null = null;
    let text = "";
    let failed = false;
    if (where === "cloud") {
      setCard({ k: "busy", p: null });
      try {
        rec = await saveAsm(d, (k) => cur.current.resultOf(k), MCAD_VERSION, { days: cloudState().days, signal: c.signal, onProgress: (p) => setCard({ k: "busy", p }) });
        text = tr("Sestava je uložená v cloudu do {0} ({1} MB).", day(rec.exp), mb(rec.bytes));
        // novější podoba téže sestavy nahradí starší
        const old = cloudState().sets.find((x) => x.id === last.current.get(key)?.id && x.id !== rec!.id);
        if (old) void removeSaved(old).catch((bug0) => quietly(bug0, "w26-cloud.save", undefined));
        last.current.set(key, { id: rec.id, at: Date.now() });
      } catch (e) {
        last.current.set(key, { id: last.current.get(key)?.id ?? "", at: Date.now() });
        if (c.signal.aborted) {
          ctl.current = null;
          return setCard(quiet ? null : { k: "done", rec: null, text: tr("Ukládání zrušeno. V cloudu nic nezůstalo.") });
        }
        failed = true;
        text = (e as Error).message;
        if (isFault(e)) reportGuiError("share.cloud", e);
      }
    }
    // „Ano“ ukládá i do tohoto počítače: další otevření pak cloud nepotřebuje a při plném cloudu zůstane aspoň tady
    if (!quiet || failed) {
      try {
        setCard({ k: "busy", p: null, local: 0 });
        await toLocal(d);
        text += (text ? " " : "") + (where === "local" ? (helps(d) ? tr("Sestava je uložená v tomto zařízení. Příště se stejný soubor otevře mnohem rychleji.") : tr("Sestava je uložená v tomto zařízení.")) : failed ? tr("Zůstala uložená jen v tomto zařízení.") : "");
      } catch (e) {
        if (c.signal.aborted) {
          ctl.current = null;
          return setCard({ k: "done", rec, text: `${text} ${tr("Ukládání do zařízení zrušeno.")}`.trim() });
        }
        failed = true;
        text = `${text} ${tr("Do tohoto zařízení se sestavu nepodařilo uložit: {0}", (e as Error).message)}`.trim();
        reportGuiError("share.cloud", e);
      }
    }
    ctl.current = null;
    setCard(quiet && !failed ? null : failed ? { k: "fail", text } : { k: "done", rec, text: text.trim() });
  }, [toLocal, helps]);

  // dotaz: jednou pro každou sestavu, jen člověku (sestavu postavenou skriptem nebo agentem nechá být)
  useEffect(() => {
    if (!big || asked.current.has(docKey)) return;
    if (scriptOwnsBuild()) return void asked.current.add(docKey);
    const s = cloudState();
    // ukládání do počítače je zapnuté = člověk už jednou odpověděl a sestavy se ukládají samy; záznam cloudu platí jen pro jednu verzi
    // programu, takže by se po každém nasazení (a u volby „jen do počítače“ po každém obnovení stránky) ptal znovu na totéž
    if (!s.ask || s.auto || liteEnabled() || partsOf(doc).some((p) => isServed(p.key)) || !helps(doc)) return;
    if (partsOf(doc).every((p) => hasShape(p.key))) return; // soubor nebo odkaz nese hotové tvary – rychle se otevře i příště (VE28-17)
    let live = true;
    const t = setTimeout(() => {
      void findSaved(partsOf(doc), MCAD_VERSION).catch((bug0) => quietly(bug0, "w26-cloud.t", null)).then((f) => {
        if (!live || asked.current.has(docKey)) return;
        asked.current.add(docKey);
        if (!f) setCard((c) => c ?? { k: "ask", asked: true });
      });
    }, 4000); // až zmizí hláška o otevření, ať se nepřekrývají
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [big, doc, docKey, helps]);

  // „ukládat bez ptaní“: až se sestava 20 s nemění, nejvýš jednou za 10 minut
  useEffect(() => {
    if (!big || !st.auto || !cloudConfig() || scriptOwnsBuild()) return;
    const wait = Math.max(AUTO_IDLE, AUTO_GAP - (Date.now() - (last.current.get(docKey)?.at ?? 0)));
    const t = setTimeout(() => {
      void findSaved(partsOf(doc), MCAD_VERSION).catch((bug0) => quietly(bug0, "w26-cloud.t.2", null)).then((f) => {
        if (!f && !ctl.current && cur.current.doc === doc) void save("cloud", true);
      });
    }, last.current.has(docKey) ? wait : AUTO_IDLE);
    return () => clearTimeout(t);
  }, [big, doc, docKey, st.auto, save]);

  // karta patří sestavě, u které vznikla
  useEffect(() => setCard((c) => (c?.k === "ask" || c?.k === "done" ? null : c)), [docKey]);
  useEffect(() => {
    openCard = () => {
      if (!ctl.current) setCard({ k: "ask" });
    };
    setCloudHost({
      allowed: () => cloudState().auto,
      days: () => cloudState().days,
      ask: () => openCard?.(),
      resultOf: (k) => cur.current.resultOf(k),
      local: toLocal,
      localOn: liteEnabled,
      localRoom: async () => {
        const r = await diskRoom([], () => null);
        return { ...r.saved, free: r.free };
      },
      wipeLocal: async () => {
        const { saved } = await diskRoom([], () => null);
        await wipeLite();
        return saved;
      },
    });
    return () => {
      openCard = null;
      setCloudHost(null);
    };
  }, [toLocal]);

  // velikost a volné místo u otázky na uložení
  const asking = card?.k === "ask";
  useEffect(() => {
    if (!asking || !ready) return;
    let live = true;
    const key = cur.current.docKey;
    void diskRoom(partsOf(cur.current.doc), (k) => cur.current.resultOf(k)).then((room) => live && setDisk({ doc: key, room }), (bug0) => quietly(bug0, "w26-cloud.CloudCard", undefined));
    return () => void (live = false);
  }, [asking, ready]);

  // průběh a výsledek ukládání = řádek společného zásobníku (OK27-07)
  const row = useRef<OpHandle | null>(null);
  const shut = useCallback(() => {
    row.current?.remove();
    row.current = null;
  }, []);
  useEffect(() => shut, [shut]);
  useEffect(() => {
    if (!card || card.k === "ask") return shut();
    if (card.k === "busy") {
      const p = card.p ? Math.round((100 * card.p.done) / Math.max(1, card.p.total)) : 0;
      const here = card.local !== undefined;
      const [pct, text] = here ? [card.local!, tr("Ukládám do tohoto zařízení…")] : card.p?.phase === "send" ? [Math.round(40 + p * 0.6), tr("Posílám do cloudu…")] : [Math.round(p * 0.4), tr("Připravuji a šifruji…")];
      if (!row.current || !isLive(ops.list().find((o) => o.id === row.current!.id)?.state ?? "done")) {
        shut();
        row.current = beginOp({ title: tr("Uložení sestavy pro rychlé otevření"), text, pct, tall: true, attrs: { "data-cloud-card": "busy" }, cancel: () => ctl.current?.abort(new Error("stop")) });
      } else row.current.step(pct, text);
      return;
    }
    const h = (row.current ??= beginOp({ title: tr("Uložení sestavy pro rychlé otevření"), tall: true }));
    if (card.k === "fail") return h.fail(card.text, { attrs: { "data-cloud-card": "fail" } });
    const rec = card.rec;
    const actions = rec
      ? [
          { id: "link", label: tr("Otevřít na jiném zařízení…"), run: () => (setLink(rec), setCard(null)) },
          { id: "del", label: tr("Smazat z cloudu"), danger: true, run: () => void removeSaved(rec).then(() => setCard({ k: "done", rec: null, text: tr("Smazáno z cloudu.") }), (e) => { reportGuiError("share.cloud", e); setCard({ k: "fail", text: (e as Error).message }); }) },
        ]
      : [];
    if (isLive(ops.list().find((o) => o.id === h.id)?.state ?? "done")) h.done({ text: card.text, actions, keep: !!rec, attrs: { "data-cloud-card": "done" } });
    else h.set({ state: "done", text: card.text, actions, keep: false });
  }, [card, shut]);

  // jednou pro tuto sestavu – karta se překresluje i s každým výběrem dílu a rozklad velké sestavy by se procházel pokaždé
  const can = useMemo(() => doc.kind === "assembly" && !isViewDoc(doc) && !!doc.components?.length, [doc]);
  const little = useMemo(() => card?.k === "ask" && ready && can && !helps(doc), [card?.k, ready, can, helps, doc]);
  const dialog = link && <CloudLinkDialog rec={link} onClose={() => setLink(null)} />;
  if (card?.k !== "ask") return dialog;
  const cloud = !!cloudConfig();
  const answer = (a: "cloud" | "local" | "no") => {
    asked.current.add(cur.current.docKey);
    if (never) updateCloudState((s) => ({ ...s, ask: false, auto: a === "cloud" }));
    setNever(false);
    if (a === "no") setCard(null);
    else void save(a);
  };
  const room = disk && disk.doc === docKey ? disk.room : null;
  return (
    <>
      {dialog}
      <StackSlot name="question">
        <div data-cloud-card="ask" role="status" className="cad-okno-telo cad-male rounded-lg border border-[#d5dbe2] bg-white p-3 text-[12.5px] leading-relaxed text-[#26303b] shadow-xl">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{tr("Otevírat tuto sestavu příště rychleji?")}</p>
              <p className="mt-1 text-[12px] text-[#4a5664]">
                {cloud
                  ? tr("Program může uložit její zobrazení. Do cloudu jde zašifrované, bez názvů a čísel výkresů, a po {0} dnech se samo smaže. Klíč zůstane jen u vás.", st.days)
                  : tr("Program může uložit její zobrazení v tomto zařízení. Je zašifrované a bez názvů. Nikam se neposílá.")}
              </p>
              {little && (
                <p data-disk-nohelp className="mt-1 text-[12px] font-semibold text-[#8a5a00]">
                  {tr("Tuto sestavu to skoro nezrychlí: má jen {0} různých dílů a čas zabere vykreslení všech kusů.", partsOf(doc).length)}
                </p>
              )}
              {room && (
                <p data-disk-need={room.need} className="mt-1 text-[12px] text-[#4a5664]">
                  {room.free === null ? tr("V zařízení zabere asi {0} MB.", mb(room.need)) : tr("V zařízení zabere asi {0} MB, volno je {1}.", mb(room.need), size(room.free))}
                  {room.saved.count > 0 ? ` ${tr("Už uložené sestavy: {0} MB.", mb(room.saved.bytes))}` : ""}
                </p>
              )}
            </div>
            <button type="button" onClick={() => setCard(null)} aria-label={tr("Zavřít")} className="-mr-1 -mt-1 rounded p-1 text-[#6b7785] hover:bg-[#f3f6f9]">
              <CadIcon name="x" className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {cloud && <Btn primary disabled={!can || !ready} onClick={() => answer("cloud")}>{tr("Ano, do cloudu")}</Btn>}
            <Btn primary={!cloud} disabled={!can || !ready} onClick={() => answer("local")}>{cloud ? tr("Jen do tohoto zařízení") : tr("Ano, do tohoto zařízení")}</Btn>
            <Btn onClick={() => answer("no")}>{tr("Ne")}</Btn>
          </div>
          {!can && <p className="mt-1 text-[11.5px] text-[#6b7785]">{tr("Nejdřív otevřete sestavu.")}</p>}
          <label className="mt-2 flex items-center gap-2 text-[12px] text-[#4a5664]">
            <input type="checkbox" data-cloud-never checked={never} onChange={(e) => setNever(e.target.checked)} className="h-4 w-4 accent-[#E03930]" />
            {tr("Příště se neptat a udělat totéž")}
          </label>
        </div>
      </StackSlot>
    </>
  );
}

/** pruh nad sestavou otevřenou odkazem: je to náhled, ne původní soubor */
export function CloudViewBar({ view }: { view: CloudView }) {
  const [hide, setHide] = useState(false);
  const st = useCloudState();
  const kept = st.sets.some((r) => r.id === view.link.id);
  if (hide) return null;
  return (
    <InfoBar
      icon="cloud"
      data-cloud-view={view.parts}
      title={tr("Sestava z cloudu – jen k prohlížení.")}
      short={view.miss ? <span> {tr("Chybí dílů: {0}.", view.miss)}</span> : undefined}
      buttons={
        view.app === MCAD_VERSION && (
          <button type="button" data-cloud-keep disabled={kept} title={tr("Stejný původní soubor se pak na tomto zařízení otevře rychle z cloudu")} onClick={() => keepView(view)} className="cad-zas-tl">
            {kept ? tr("Zapamatováno ✓") : tr("Zapamatovat zde")}
          </button>
        )
      }
      details={
        <p>
          {tr("Názvy v ní nejsou. K přesné práci otevřete původní soubor. Platí do {0}.", day(view.exp))}
          {view.miss ? ` ${tr("Chybí dílů: {0}.", view.miss)}` : ""}
        </p>
      }
      onClose={() => setHide(true)}
    />
  );
}

/** Nastavení → Soubory: dotaz u velkých sestav, ukládání do cloudu a seznam uloženého */
export function CloudSetting() {
  const st = useCloudState();
  const [cloud, setCloud] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [link, setLink] = useState<CloudRecord | null>(null);
  useEffect(() => setCloud(!!cloudConfig()), []);
  const remove = async (l: CloudRecord[]) => {
    if (!(await askConfirm(l.length > 1 ? tr("Smazat z cloudu všechny uložené sestavy ({0})?", l.length) : tr("Smazat sestavu z cloudu? Odkaz na ni přestane platit."), { danger: true }))) return;
    try {
      for (const r of l) await removeSaved(r);
      setMsg(tr("Smazáno z cloudu."));
    } catch (e) {
      reportGuiError("share.cloud", e);
      setMsg((e as Error).message);
    }
  };
  return (
    <div className="space-y-2 border-t border-[#e3e8ee] pt-3 text-[12.5px]" data-cloud-setting>
      <label className="flex items-start gap-2">
        <input type="checkbox" data-cloud-askbox checked={st.ask} onChange={(e) => { const ask = e.target.checked; updateCloudState((s) => ({ ...s, ask, auto: ask ? false : s.auto })); }} className="mt-0.5 h-4 w-4 accent-[#E03930]" />
        <span>{tr("U velké sestavy se zeptat, jestli ji uložit pro rychlé znovuotevření")}</span>
      </label>
      {(cloud || st.sets.length > 0) && (
        <>
          <label className="flex items-start gap-2">
            <input type="checkbox" data-cloud-auto disabled={!cloud} checked={st.auto} onChange={(e) => { const auto = e.target.checked; updateCloudState((s) => ({ ...s, auto, ask: auto ? false : s.ask })); }} className="mt-0.5 h-4 w-4 accent-[#E03930]" />
            <span>
              <strong>{tr("Velké sestavy ukládat do cloudu bez ptaní")}</strong>
              <span className="block text-[12px] leading-relaxed text-[#4a5664]">
                {tr("Ukládá se jen zobrazení dílů, zašifrované už v tomto prohlížeči. Názvy, čísla výkresů ani původní soubor se neposílají. Klíč máte jen vy – v tomto prohlížeči a v odkazu, který si vytvoříte.")}
              </span>
            </span>
          </label>
          <div data-cloud-days className="max-w-[260px]">
            <Num label={tr("Smazat z cloudu za")} value={st.days} min={1} suffix={tr("dní")} check={(v) => (v >= 1 && v <= CLOUD_DAYS_MAX && Number.isInteger(v) ? null : tr("Zadejte celé dny od 1 do {0}.", CLOUD_DAYS_MAX))} onChange={(v) => updateCloudState((s) => ({ ...s, days: clampDays(v) }))} />
          </div>
          {st.sets.length > 0 && (
            <ul className="space-y-1" data-cloud-sets={st.sets.length}>
              {st.sets.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 rounded border border-[#e3e8ee] bg-[#f6f8fa] px-2 py-1.5 text-[12px]">
                  <span className="min-w-0 flex-1 basis-[180px]">{tr("Sestava z {0}: {1} dílů, {2} MB, platí do {3}", new Date(r.at).toLocaleString(cadLocale(), { dateStyle: "short", timeStyle: "short" }), r.parts.toLocaleString(cadLocale()), mb(r.bytes), day(r.exp))}</span>
                  <Btn onClick={() => setLink(r)}>{tr("Odkaz a QR")}</Btn>
                  {r.del ? (
                    <Btn danger onClick={() => void remove([r])}>{tr("Smazat")}</Btn>
                  ) : (
                    <Btn title={tr("Smazat ji z cloudu může jen zařízení, které ji uložilo")} onClick={() => void removeSaved(r)}>{tr("Zapomenout")}</Btn>
                  )}
                </li>
              ))}
            </ul>
          )}
          {st.sets.length > 1 && <Btn danger onClick={() => void remove(st.sets)}>{tr("Smazat z cloudu vše")}</Btn>}
        </>
      )}
      {msg && <p role="status" className="text-[12px]">{msg}</p>}
      {link && <CloudLinkDialog rec={link} onClose={() => setLink(null)} />}
    </div>
  );
}
