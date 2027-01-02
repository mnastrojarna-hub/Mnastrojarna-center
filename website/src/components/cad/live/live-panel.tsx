"use client";
/**
 * Plovoucí panel živé relace (vlna 24, kolo 5 – K13, L7 + L8): čtyři tlačítka mimo lištu –
 *  ① účastníci (kolečka s iniciálami, stav spojení) ② řízení pohledu (Každý sám / Vedu / Sleduji) ③ pozvat (odkaz + QR)
 *  ④ odloučit / ukončit. Schová se šipkou do jazýčku u okraje a jde přetáhnout (poloha se pamatuje). Na telefonu spodní lišta.
 * Kurzory ostatních (barva + jméno) kreslí `LiveCursors` nad pracovní plochou.
 */
import { cadLocale, tr } from "@/cad/i18n";
import { describePath, pathLabel } from "@/cad/live/describe";
import type { LiveChange, LiveInvite, LivePeer } from "@/cad/live/session";
import { decodeSel3d } from "@/cad/live/sel3d";
import { isWorkspace } from "@/cad/live/workspace";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SelItem } from "../selection";
import { ShareQr } from "../share-qr";
import type { PeerSel } from "../viewport";
import { Btn, Modal } from "../ui";
import { QrPick } from "../qr-pick";
import { LIVE_COLORS, useLiveEph, type LiveCtl } from "./use-live";
import { LIVE_RIGHTS, type Right } from "@/cad/w28omezeni/rights";
import { RightChecks } from "../w28omezeni/limit-choice";
import { noteBug } from "@/cad/w28hlaseni/quiet";

const POS_KEY = "mn-cad-live-panel";
// vh = výška okna při uložení polohy: po zmenšení/zvětšení okna drží panel v dolní polovině stejný odstup od spodku (OPP-13)
type PanelPos = { x: number; y: number; collapsed: boolean; edge: "left" | "right"; vh?: number };
const readPos = (): PanelPos | null => {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? "null") as PanelPos | null;
    return v && typeof v.x === "number" && typeof v.y === "number" ? v : null;
  } catch (bug0) {
    noteBug(bug0, "live-panel.readPos");
    return null;
  }
};
const savePos = (p: PanelPos) => {
  try {
    localStorage.setItem(POS_KEY, JSON.stringify({ ...p, vh: typeof window === "undefined" ? p.vh : window.innerHeight }));
  } catch (bug0) {
    noteBug(bug0, "live-panel.savePos");
    /* ignore */
  }
};
const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";
const colorOf = (p: { color: number }) => LIVE_COLORS[p.color % LIVE_COLORS.length];
const fmtDate = (t: number) => new Date(t).toLocaleDateString(cadLocale(), { day: "numeric", month: "long", year: "numeric" });
const roleText = (r: LivePeer["role"]) => (r === "owner" ? tr("zakladatel") : r === "edit" ? tr("upravuje") : tr("nahlíží"));
/** L3 – kdo co dělá: záložka (dokument), na které účastník je, a dialog / formulář / panel, který má otevřený */
function doingOf(ctl: LiveCtl, p: LivePeer): { tab: string; panel: string; text: string } {
  const e = ctl.ephOf(p.id) ?? p.eph;
  const ws = ctl.workspace();
  const tab = (e.tab && isWorkspace(ws) ? ws.tabs.find((t) => t.id === e.tab)?.title : "") ?? "";
  const panel = typeof e.panel === "string" ? (e.panel === "agent" ? tr("textové příkazy (agent)") : e.panel.slice(0, 80)) : "";
  return { tab, panel, text: [tab, panel].filter(Boolean).join(", ") };
}

function useNarrowLive() {
  const [n, setN] = useState(false);
  useEffect(() => {
    // telefon na výšku (úzký) i na šířku (dotykový, nízký) → spodní lišta
    const m = window.matchMedia("(max-width: 640px), (pointer: coarse) and (max-height: 520px)");
    const f = () => setN(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return n;
}

const Ico = ({ d, className = "h-5 w-5" }: { d: React.ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    {d}
  </svg>
);
const I = {
  view: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  invite: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></>,
  end: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>,
  left: <path d="M15 18l-6-6 6-6" />,
  right: <path d="M9 18l6-6-6-6" />,
  grip: <><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></>,
  down: <path d="M6 9l6 6 6-6" />,
};

/** tlačítko jako Btn (ui.tsx), navíc s atributy data-* (zkoušky) */
function LBtn({ primary, danger, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean; [k: `data-${string}`]: string | boolean | undefined }) {
  return (
    <button type="button" {...rest} className={cn("rounded px-3 py-1.5 text-[12.5px] font-medium transition disabled:opacity-40", primary ? "bg-brand text-white shadow hover:bg-brand-600" : danger ? "border border-brand/40 text-brand hover:bg-brand/5" : "border border-[#cfd6de] bg-white hover:bg-[#f3f6f9]", className)}>
      {children}
    </button>
  );
}

function Avatar({ p, size = 28, ring, title }: { p: Pick<LivePeer, "name" | "color">; size?: number; ring?: boolean; title?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", ring && "ring-2 ring-white")}
      style={{ width: size, height: size, background: colorOf(p), fontSize: size * 0.4 }}
      title={title ?? p.name}
    >
      {initials(p.name)}
    </span>
  );
}

function ConnDot({ conn }: { conn: LiveCtl["conn"] }) {
  const t = conn === "online" ? tr("spojeno") : conn === "limited" ? tr("omezené spojení – nouzový režim přes web (pomalejší, nic se neztratí)") : conn === "connecting" ? tr("obnovuji spojení…") : tr("offline");
  return <span data-live-conn={conn} title={t} className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", conn === "online" ? "bg-[#1f9d55]" : conn === "limited" ? "bg-[#1f9d55] ring-2 ring-[#e9b949]" : conn === "connecting" ? "animate-pulse bg-[#f08c00]" : "bg-[#9aa5b1]")} />;
}

/** zpráva, kterou člověk vloží agentovi do chatu (vlna 26, M26-01) */
export const agentNote = (url: string, edit: boolean): string =>
  edit
    ? tr("Připoj se do mé živé relace MCADu a pracuj přímo v ní: {0}\nPříkaz: npx mncad live join \"{0}\" a potom npx mncad run skript.txt --live (nebo MCP nástroj live, action join, a dál nástroj run). Každou změnu hned vidím.", url)
    : tr("Podívej se do mé živé relace MCADu (jen čtení): {0}\nPříkaz: npx mncad live join \"{0}\" a potom npx mncad run skript.txt --live (nebo MCP nástroj live, action join).", url);

/** Odkaz pozvánky: kopírovat + QR (sdílený kodér a komponenta – stejné jako u statického odkazu) */
function InviteRow({ inv, url, owner, onRights, onRevoke, onFlash }: { onRights?: (r: Right[]) => void; inv: Pick<LiveInvite, "role" | "exp" | "id" | "lim"> & { revoked?: number; replaces?: string; by?: string }; url: string; owner: boolean; onRevoke?: () => void; onFlash: (m: string) => void }) {
  const [qr, setQr] = useState(true);
  const [copied, setCopied] = useState(false);
  const edit = inv.role === "edit";
  return (
    <div className="rounded-lg border border-[#e3e8ee] bg-white p-2.5" data-live-invite={inv.role} data-live-invite-id={inv.id}>
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", edit ? "bg-[#fdeceb] text-[#b3261e]" : "bg-[#e8f1fb] text-[#1f5fa8]")}>{edit ? tr("K úpravám") : inv.lim ? tr("Jen prohlížet") : tr("Jen k nahlížení")}</span>
        <span className="text-[11px] text-[#6b7785]">{tr("platí do {0}", fmtDate(inv.exp))}</span>
        {inv.replaces && (
          <span className="rounded-full bg-[#fff4e0] px-2 py-0.5 text-[11px] font-semibold text-[#8a5a00]" data-live-invite-new={inv.by ?? ""} title={tr("Stará pozvánka přestala platit po odebrání účastníka – kdo byl připojen, zůstal; noví se připojí touto")}>
            {tr("Nová – místo pozvánky, kterou měl(a) {0}", inv.by ?? "?")}
          </span>
        )}
        {owner && onRevoke && (
          <button type="button" onClick={onRevoke} className="ml-auto rounded px-1.5 py-0.5 text-[11px] text-[#6b7785] underline decoration-dotted hover:bg-[#f2f4f7] hover:text-[#b3261e]" title={tr("Kdo s pozvánkou přišel, bude odpojen; nově se s ní nikdo nepřipojí")}>
            {tr("Zneplatnit")}
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label={edit ? tr("Odkaz k úpravám") : tr("Odkaz k nahlížení")} data-live-url={inv.role} className="min-w-0 flex-1 rounded-md border border-[#cfd6de] bg-[#f7f9fb] px-2 py-1.5 font-mono text-[12.5px] font-semibold text-[#26303b] outline-none focus:border-brand" />
        <Btn
          primary
          onClick={() =>
            void copyText(url).then((ok) => {
              setCopied(ok);
              onFlash(ok ? tr("Odkaz zkopírován – pošlete ho kolegovi.") : tr("Kopírování se nezdařilo – označte odkaz a zkopírujte ho ručně."));
            })
          }
          className="min-h-[36px] px-3"
        >
          {copied ? tr("Zkopírováno ✓") : tr("Kopírovat")}
        </Btn>
        <button type="button" onClick={() => setQr((v) => !v)} className={cn("min-h-[36px] rounded-md border px-2 text-[12px]", qr ? "border-brand text-brand" : "border-[#cfd6de] text-[#4a5663]")} aria-pressed={qr} title={tr("QR kód pro telefon")}>
          QR
        </button>
      </div>
      {owner && inv.lim && onRights && (
        <div className="mt-2 text-[11.5px]" data-live-rights={inv.lim.join(",") || "view"}>
          <p className="mb-1 text-[#6b7785]">{tr("Povolit navíc (živě se posílá celý projekt i s postupem tvorby; snímku obrazovky zabránit nejde):")}</p>
          <RightChecks rights={inv.lim} list={LIVE_RIGHTS} onChange={onRights} />
        </div>
      )}
      {qr && (
        <div className="mt-2">
          <ShareQr url={url} name={edit ? tr("živě-úpravy") : tr("živě-nahlížení")} />
          <LBtn data-live-agent-note className="mt-2" title={tr("Zkopíruje hotovou zprávu pro agenta (Claude, ChatGPT, Codex…) s odkazem a příkazem, kterým se připojí")} onClick={() => void copyText(agentNote(url, edit)).then((ok) => onFlash(ok ? tr("Pokyn pro agenta zkopírován – vložte ho agentovi do chatu.") : tr("Kopírování se nezdařilo – označte odkaz a zkopírujte ho ručně.")))}>
            {tr("Pokyn pro agenta")}
          </LBtn>
        </div>
      )}
    </div>
  );
}

/** výška lišty plovoucího panelu (h-11 + py-1 + okraj) – poloha panelu `pos.y` je horní hrana lišty */
const BAR_H = 54;
/** horní lišta aplikace – panel ani vyskakovací okno nad ni nesahají */
const TOP_GAP = 48;
/** poloha po změně výšky okna: v dolní polovině drží odstup od spodku (nad stavovým řádkem), v horní odstup od vršku */
export function livePanelY(y: number, prevH: number, h: number, panelH = BAR_H): number {
  const ny = y + panelH / 2 >= prevH / 2 ? y + (h - prevH) : y;
  return Math.min(Math.max(TOP_GAP, ny), h - panelH - 4);
}
/** vyskakovací okno panelu: strana s více místem (nahoře přednost, vejde-li se), výška omezená na místo v okně (OPP-14) */
export function livePopFit(top: number, bottom: number, h: number, want = 640): { up: boolean; max: number } {
  const above = top - 8 - TOP_GAP;
  const below = h - bottom - 8 - 8;
  const up = above >= Math.min(want, 360) || above >= below;
  return { up, max: Math.max(120, Math.min(want, Math.round(0.72 * h), up ? above : below)) };
}
/** nejvzdálenější předek s position: fixed = kořen aplikace (fixed inset-0) – na telefonu mu přidáme spodní odsazení o výšku lišty */
function appRoot(el: HTMLElement | null): HTMLElement | null {
  let r: HTMLElement | null = null;
  for (let p = el?.parentElement ?? null; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === "fixed") r = p;
  return r;
}

export function LivePanel({ ctl, onFlash }: { ctl: LiveCtl; onFlash: (m: string) => void }) {
  const narrow = useNarrowLive();
  const [pos, setPos] = useState<PanelPos>(() => readPos() ?? { x: -1, y: -1, collapsed: false, edge: "right" });
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmRm, setConfirmRm] = useState<string | null>(null);
  const [nameEdit, setNameEdit] = useState<string | null>(null);
  const live = ctl.status === "live";
  const open = ctl.panelOpen;
  useLiveEph(ctl);
  const E = (p: LivePeer) => ctl.ephOf(p.id) ?? p.eph;
  const setOpen = (v: typeof open) => ctl.setPanelOpen(open === v ? null : v);
  // výchozí poloha: dole uprostřed pracovní plochy (nad stavovým řádkem) – nepřekrývá formuláře vlevo ani panel vpravo
  useLayoutEffect(() => {
    if (narrow || pos.x >= 0) return;
    const w = ref.current?.offsetWidth ?? 240;
    setPos((p) => ({ ...p, x: Math.max(8, Math.round(window.innerWidth / 2 - w / 2)), y: Math.max(60, window.innerHeight - 110) }));
  }, [narrow, pos.x, live]);
  // po změně velikosti okna zůstat v okně a v dolní polovině držet odstup od spodku – nezakrýt stavový řádek (OPP-13);
  // totéž při otevření s polohou uloženou v jinak vysokém okně
  const lastVh = useRef(0);
  const [vsize, setVsize] = useState("");
  useEffect(() => {
    const f = () => {
      const H = window.innerHeight;
      const before = lastVh.current;
      lastVh.current = H;
      setVsize(`${window.innerWidth}x${H}`);
      setPos((p) => {
        if (p.x < 0) return p;
        const prev = before || p.vh || H;
        const el = ref.current;
        const w = el?.offsetWidth ?? 240;
        const y = livePanelY(p.y, prev, H);
        const x = Math.min(Math.max(4, p.x), window.innerWidth - w - 4);
        return x === p.x && y === p.y ? p : { ...p, x, y };
      });
    };
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  // vyskakovací okno: strana a výška podle místa v okně (OPP-14)
  const [fit, setFit] = useState<{ up: boolean; max: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (narrow || !ctl.panelOpen || !el) {
      setFit(null);
      return;
    }
    const bar = el.querySelector<HTMLElement>("[data-live-bar]") ?? el;
    const r = bar.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const n = livePopFit(Math.min(r.top, box.top), Math.max(r.bottom, box.bottom), window.innerHeight);
    setFit((o) => (o && o.up === n.up && o.max === n.max ? o : n));
  }, [narrow, ctl.panelOpen, pos.x, pos.y, vsize, ctl.conflicts.length]);
  // telefon: spodní lišta nesmí zakrýt spodní list formuláře (OK/Storno) ani stavový řádek – obsah aplikace se odsune o její výšku (OPP-12)
  const barShown = narrow && !pos.collapsed && ctl.status !== "off" && ctl.status !== "ask";
  useLayoutEffect(() => {
    const el = ref.current;
    const root = barShown ? appRoot(el) : null;
    if (!el || !root) return;
    const prevPad = root.style.paddingBottom;
    const set = () => {
      root.style.paddingBottom = `${Math.ceil(el.getBoundingClientRect().height)}px`;
      root.dataset.livePad = String(Math.ceil(el.getBoundingClientRect().height));
    };
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.paddingBottom = prevPad;
      delete root.dataset.livePad;
    };
  }, [barShown]);
  if (ctl.status === "off" || ctl.status === "ask") return null;

  const me = ctl.peers.find((p) => p.me);
  const others = ctl.peers.filter((p) => !p.me);
  const followed = ctl.follow ? ctl.peers.find((p) => p.id === ctl.follow) : null;
  const offer = ctl.leaderOffer ? ctl.peers.find((p) => p.id === ctl.leaderOffer) : null;
  const leader = ctl.peers.find((p) => !p.me && E(p).lead);
  const shown = ctl.peers.slice(0, 3);
  const more = ctl.peers.length - shown.length;

  const onGripDown = (e: React.PointerEvent) => {
    if (narrow) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, moved: false };
  };
  const onGripMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.moved = true;
    const el = ref.current;
    const w = el?.offsetWidth ?? 240;
    const h = el?.offsetHeight ?? 56;
    setPos((p) => ({ ...p, x: Math.min(Math.max(4, e.clientX - d.dx), window.innerWidth - w - 4), y: Math.min(Math.max(48, e.clientY - d.dy), window.innerHeight - h - 4) }));
  };
  const onGripUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setPos((p) => {
      const n = { ...p, edge: (p.x + 120 < window.innerWidth / 2 ? "left" : "right") as PanelPos["edge"] };
      savePos(n);
      return n;
    });
  };
  const collapse = (c: boolean) =>
    setPos((p) => {
      const n = { ...p, collapsed: c };
      savePos(n);
      if (c) ctl.setPanelOpen(null);
      return n;
    });

  const statusText = ctl.status === "starting" ? tr("Zakládám živou relaci…") : ctl.status === "joining" ? tr("Připojuji…") : ctl.status === "ended" ? tr("Relace skončila") : ctl.conn === "online" ? tr("Živě") : ctl.conn === "limited" ? tr("Živě – nouzový režim (pomalejší)") : ctl.conn === "connecting" ? tr("Obnovuji spojení…") : tr("Offline – pracujete dál u sebe");

  // ── jazýček (sbaleno) ──
  if (pos.collapsed) {
    const edgeLeft = !narrow && pos.edge === "left";
    return (
      <button
        type="button"
        data-live-tab
        onClick={() => collapse(false)}
        title={tr("Živá relace – rozbalit panel")}
        aria-label={tr("Živá relace – rozbalit panel")}
        className={cn(
          "fixed z-[60] flex items-center gap-1 border border-[#d5dbe2] bg-white/95 py-2 shadow-lg backdrop-blur",
          narrow ? "bottom-2 right-2 rounded-full px-2.5" : edgeLeft ? "left-0 rounded-r-lg pl-1 pr-1.5" : "right-0 rounded-l-lg pl-1.5 pr-1",
        )}
        style={narrow ? undefined : { top: Math.min(Math.max(60, pos.y), window.innerHeight - 70) }}
      >
        {!edgeLeft && <Ico d={I.left} className="h-4 w-4 text-[#4a5663]" />}
        <ConnDot conn={ctl.status === "live" ? ctl.conn : "offline"} />
        <span className="text-[11px] font-bold text-brand">{others.length + 1}</span>
        {edgeLeft && <Ico d={I.right} className="h-4 w-4 text-[#4a5663]" />}
      </button>
    );
  }

  const btn = (key: NonNullable<typeof open>, label: string, body: React.ReactNode, extra?: string) => (
    <button
      type="button"
      onClick={() => setOpen(key)}
      aria-expanded={open === key}
      aria-label={label}
      title={label}
      data-live-btn={key}
      className={cn("relative flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-full px-2 text-[#26303b] transition-colors hover:bg-[#eef2f6]", open === key && "bg-[#e9eef4]", extra)}
    >
      {body}
    </button>
  );

  const popover = open && live && (
    <div
      data-live-pop={open}
      className={cn(
        "z-[61] overflow-y-auto border border-[#d5dbe2] bg-[#f9fafb] p-3 text-[12.5px] text-[#26303b] shadow-2xl",
        narrow ? "fixed inset-x-0 bottom-[60px] max-h-[70vh] rounded-t-2xl" : "absolute bottom-[calc(100%+8px)] w-[min(420px,92vw)] max-h-[min(72vh,640px)] rounded-xl",
        !narrow && (pos.x > window.innerWidth / 2 ? "right-0" : "left-0"),
        !narrow && (fit ? !fit.up : pos.y < 380) && "bottom-auto top-[calc(100%+8px)]",
      )}
      style={!narrow && fit ? { maxHeight: fit.max } : undefined}
      data-live-pop-side={narrow ? "sheet" : fit ? (fit.up ? "up" : "down") : undefined}
    >
      {open === "peers" && (
        <div className="space-y-2">
          <p className="flex items-center gap-2 font-semibold">
            <ConnDot conn={ctl.conn} /> {tr("Účastníci ({0} z 10)", ctl.peers.length)}
          </p>
          {ctl.peers.map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5" data-live-peer={p.name}>
              <Avatar p={p} />
              <div className="min-w-0 flex-1">
                {p.me && nameEdit !== null ? (
                  <input
                    autoFocus
                    value={nameEdit}
                    onChange={(e) => setNameEdit(e.target.value)}
                    onBlur={() => {
                      ctl.rename(nameEdit);
                      setNameEdit(null);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    aria-label={tr("Vaše jméno")}
                    className="w-full rounded border border-[#cfd6de] px-1.5 py-0.5 text-[12.5px] outline-none focus:border-brand"
                  />
                ) : (
                  <p className="truncate font-medium">
                    {p.name}
                    {p.dup && (
                      <span className="ml-1 rounded bg-[#fff5f4] px-1 text-[10.5px] font-semibold text-[#a1231c]" title={tr("Jméno shodné se zakladatelem – nejde o zakladatele relace")} data-live-dup={p.name}>
                        {tr("⚠ není zakladatel")}
                      </span>
                    )}
                    {p.me && (
                      <button type="button" onClick={() => setNameEdit(p.name)} className="ml-1.5 text-[11px] font-normal text-[#6b7785] underline decoration-dotted">
                        {tr("(vy – změnit jméno)")}
                      </button>
                    )}
                  </p>
                )}
                <p className="truncate text-[11px] text-[#6b7785]">
                  {roleText(p.role)}
                  {E(p).lead ? ` · ${tr("vede")}` : ""}
                  {E(p).follow ? ` · ${tr("sleduje {0}", ctl.peers.find((x) => x.id === E(p).follow)?.name ?? "…")}` : ""}
                </p>
                {!p.me && doingOf(ctl, p).text && (
                  <p className="truncate text-[11px] text-[#26303b]" data-live-doing={p.name} data-live-doing-panel={doingOf(ctl, p).panel} title={doingOf(ctl, p).text}>
                    {doingOf(ctl, p).tab && <span className="font-medium">{doingOf(ctl, p).tab}</span>}
                    {doingOf(ctl, p).tab && doingOf(ctl, p).panel ? ", " : ""}
                    {doingOf(ctl, p).panel}
                  </p>
                )}
              </div>
              {!p.me &&
                (ctl.follow === p.id ? (
                  <Btn onClick={() => ctl.setFollow(null)} className="min-h-[34px]">
                    {tr("Pustit")}
                  </Btn>
                ) : (
                  <Btn onClick={() => ctl.setFollow(p.id)} className="min-h-[34px]">
                    {tr("Sledovat")}
                  </Btn>
                ))}
              {!p.me && ctl.lead && (
                <LBtn onClick={() => ctl.handTo(p.id)} className="min-h-[34px]" title={tr("Předat řízení pohledu – {0} povede, vy budete sledovat", p.name)} data-live-hand={p.name}>
                  {tr("Předat")}
                </LBtn>
              )}
              {!p.me && ctl.isOwner && (
                confirmRm === p.id ? (
                  <span className="flex items-center gap-1">
                    <LBtn danger onClick={() => (setConfirmRm(null), void ctl.removePeer(p.id))} className="min-h-[34px]" data-live-remove-yes={p.name}>
                      {tr("Odebrat")}
                    </LBtn>
                    <button type="button" onClick={() => setConfirmRm(null)} className="px-1 text-[#6b7785]" aria-label={tr("Zpět")}>
                      ×
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmRm(p.id)} className="rounded px-1.5 py-1 text-[11px] text-[#6b7785] underline decoration-dotted hover:text-[#b3261e]" title={tr("Odpojit účastníka z relace (dokumenty mu zůstanou jako kopie). Jeho pozvánka přestane platit, ostatní zůstanou připojení; pro nové příchozí vznikne náhradní.")} data-live-remove={p.name}>
                    {tr("Odebrat")}
                  </button>
                )
              )}
            </div>
          ))}
          <ChangeLog ctl={ctl} />
          {!ctl.canWrite && <p className="rounded-md border border-[#cfd6de] bg-white px-2 py-1.5 text-[11.5px] text-[#4a5663]">{tr("Nahlížíte: vidíte vše živě, ale úpravy se ostatním neposílají. Pro vlastní úpravy použijte Odloučit.")}</p>}
        </div>
      )}
      {open === "view" && (
        <div className="space-y-1.5" role="radiogroup" aria-label={tr("Řízení pohledu")}>
          <p className="font-semibold">{tr("Řízení pohledu")}</p>
          {[
            { k: "self", l: tr("Každý sám"), d: tr("Každý má vlastní pohled; úpravy se slévají živě."), on: !ctl.follow && !ctl.lead, run: () => (ctl.setFollow(null), ctl.setLead(false)) },
            { k: "lead", l: tr("Vedu já"), d: tr("Ostatní mohou sledovat můj pohled, záložku a výběr – jako sdílená obrazovka."), on: ctl.lead, run: () => ctl.setLead(true) },
          ].map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={o.on} data-live-view={o.k} onClick={o.run} className={cn("flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left", o.on ? "border-brand bg-white" : "border-transparent bg-white/60 hover:border-[#cfd6de]")}>
              <span className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2", o.on ? "border-brand bg-brand" : "border-[#9aa5b1]")} />
              <span>
                <span className="block font-medium">{o.l}</span>
                <span className="block text-[11.5px] text-[#6b7785]">{o.d}</span>
              </span>
            </button>
          ))}
          {others.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={ctl.follow === p.id} data-live-view={`follow:${p.name}`} onClick={() => ctl.setFollow(p.id)} className={cn("flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left", ctl.follow === p.id ? "border-brand bg-white" : "border-transparent bg-white/60 hover:border-[#cfd6de]")}>
              <span className={cn("h-3.5 w-3.5 shrink-0 rounded-full border-2", ctl.follow === p.id ? "border-brand bg-brand" : "border-[#9aa5b1]")} />
              <Avatar p={p} size={22} />
              <span className="font-medium">{tr("Sledovat: {0}", p.name)}</span>
              {E(p).lead && <span className="ml-auto rounded-full bg-[#fdeceb] px-1.5 text-[10.5px] text-[#b3261e]">{tr("vede")}</span>}
            </button>
          ))}
          {!others.length && <p className="text-[11.5px] text-[#6b7785]">{tr("Zatím nikdo další – pozvěte kolegu tlačítkem Pozvat.")}</p>}
          {ctl.lead && others.length > 0 && (
            <div className="space-y-1 rounded-lg border border-[#e3e8ee] bg-white p-2" data-live-handover>
              <p className="text-[11.5px] font-semibold">{tr("Předat řízení")}</p>
              <div className="flex flex-wrap gap-1.5">
                {others.map((p) => (
                  <LBtn key={p.id} onClick={() => ctl.handTo(p.id)} className="min-h-[32px]" data-live-hand={p.name}>
                    <Avatar p={p} size={18} /> {p.name}
                  </LBtn>
                ))}
              </div>
            </div>
          )}
          {!ctl.lead && leader && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#e3e8ee] bg-white p-2 text-[11.5px]">
              <span className="mr-auto">{tr("Vede {0}", leader.name)}</span>
              <LBtn onClick={ctl.requestLead} className="min-h-[32px]" data-live-ask-lead>
                {tr("Vyžádat řízení")}
              </LBtn>
              <LBtn onClick={ctl.takeLead} className="min-h-[32px]" data-live-take>
                {tr("Převzít řízení")}
              </LBtn>
            </div>
          )}
          <p className="text-[11px] leading-relaxed text-[#6b7785]">{tr("Sledování neblokuje úpravy – měnit model můžete i při sledování. Ukázat místo ostatním: Alt+klik (na dotyku dlouhý stisk).")}</p>
        </div>
      )}
      {open === "invite" && (
        <div className="space-y-2.5">
          {ctl.isOwner ? (
            <>
              <p className="font-semibold">{tr("Pozvat do živé relace")}</p>
              <p className="text-[11.5px] leading-relaxed text-[#6b7785]">{tr("Pošlete odkaz nebo ukažte QR kód telefonu. Obsah je šifrovaný v prohlížeči, klíč je jen v odkazu. Kdo má odkaz jen k nahlížení, nemůže nic zapsat.")}</p>
              {ctl.invites.some((i) => !i.revoked && i.replaces) && (
                <p className="rounded-md border border-[#f3d9a4] bg-[#fff8ea] px-2 py-1.5 text-[11.5px] leading-relaxed text-[#6b4a00]" data-live-invite-replaced-note>
                  {tr("Po odebrání účastníka přestala jeho pozvánka platit. Kdo s ní už byl připojen, zůstal (dostal nové klíče). Nové kolegy zvěte novou pozvánkou – má nový kód i QR.")}
                </p>
              )}
              {ctl.invites.filter((i) => !i.revoked).map((inv) => (
                <InviteRow key={inv.id} inv={inv} url={ctl.inviteUrl(inv)} owner onRights={(r) => void ctl.setInviteRights(inv.id, r)} onRevoke={() => void ctl.revokeInvite(inv.id)} onFlash={onFlash} />
              ))}
              <div className="flex flex-wrap gap-2">
                <Btn onClick={() => void ctl.createInvite("edit")}>{tr("+ Pozvánka k úpravám")}</Btn>
                <Btn onClick={() => void ctl.createInvite("view")}>{tr("+ Pozvánka k nahlížení")}</Btn>
                <Btn onClick={() => void ctl.createInvite("view", [])} title={tr("Model uvidí jen v prohlížeči; uložit ani exportovat ho nemůže, dokud to nepovolíte")}>{tr("+ Jen prohlížet, bez uložení")}</Btn>
              </div>
              {ctl.invites.some((i) => i.revoked) && (
                <details className="text-[11.5px] text-[#6b7785]">
                  <summary className="cursor-pointer">{tr("Neplatné pozvánky ({0})", ctl.invites.filter((i) => i.revoked).length)}</summary>
                  <ul className="mt-1 space-y-0.5">
                    {ctl.invites.filter((i) => i.revoked).map((i) => (
                      <li key={i.id} data-live-revoked={i.id} data-live-revoked-why={i.why ?? "revoked"}>
                        {i.role === "edit" ? tr("K úpravám") : tr("Jen k nahlížení")} · {i.why === "expired" ? tr("vypršela") : i.why === "removed" ? tr("neplatí – odebrán(a) {0}; nahrazena novou", i.by ?? "?") : tr("zneplatněna")} {fmtDate(i.revoked!)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          ) : ctl.myUrl ? (
            <>
              <p className="font-semibold">{tr("Váš odkaz do relace")}</p>
              <p className="text-[11.5px] text-[#6b7785]">{tr("Otevřete ho i v telefonu (QR kód) – nové pozvánky vydává zakladatel relace.")}</p>
              {ctl.myUrl.renewed && (
                <p className="rounded-md border border-[#f3d9a4] bg-[#fff8ea] px-2 py-1.5 text-[11.5px] leading-relaxed text-[#6b4a00]" data-live-invite-renewed>
                  {tr("Odkaz se změnil: zakladatel odebral jednoho z účastníků a pozvánka, se kterou jste přišli, přestala platit. Vy zůstáváte připojeni; kolegy zvěte tímto novým odkazem (nový kód i QR).")}
                </p>
              )}
              <InviteRow inv={{ id: "me", role: ctl.myUrl.role, exp: Date.now() + 86_400_000 * 10 }} url={ctl.myUrl.url} owner={false} onFlash={onFlash} />
            </>
          ) : null}
        </div>
      )}
      {open === "end" && (
        <div className="space-y-2">
          {ctl.isOwner ? (
            <>
              <p className="font-semibold">{tr("Ukončit živou relaci")}</p>
              <p className="text-[11.5px] text-[#6b7785]">{tr("Všem se relace ukončí; každému zůstane poslední stav jako místní kopie. Pozvánky přestanou platit.")}</p>
              {confirmEnd ? (
                <div className="flex gap-2">
                  <Btn danger onClick={() => void ctl.end()}>
                    {tr("Ano, ukončit pro všechny")}
                  </Btn>
                  <Btn onClick={() => setConfirmEnd(false)}>{tr("Zpět")}</Btn>
                </div>
              ) : (
                <Btn danger onClick={() => setConfirmEnd(true)}>
                  {tr("Ukončit pro všechny")}
                </Btn>
              )}
            </>
          ) : (
            <>
              <p className="font-semibold">{tr("Odloučit")}</p>
              <p className="text-[11.5px] text-[#6b7785]">{tr("Vznikne vaše kopie, živá relace běží dál. Dostanete klasický sdílený odkaz (snímek) na svou kopii.")}</p>
              <div className="flex flex-wrap gap-2">
                <Btn primary onClick={() => void ctl.detach()}>
                  {tr("Odloučit")}
                </Btn>
                <Btn onClick={() => void ctl.end()}>{tr("Odejít z relace")}</Btn>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );

  const bar = (
    <>
      {btn(
        "peers",
        tr("Účastníci ({0})", ctl.peers.length),
        <span className="flex items-center">
          <span className="mr-1">
            <ConnDot conn={ctl.status === "live" ? ctl.conn : "offline"} />
          </span>
          <span className="flex -space-x-2">
            {shown.map((p) => (
              <Avatar key={p.id} p={p} size={26} ring title={!p.me && doingOf(ctl, p).text ? `${p.name} – ${doingOf(ctl, p).text}` : p.name} />
            ))}
          </span>
          {more > 0 && <span className="ml-1 text-[11.5px] font-semibold text-[#4a5663]">+{more}</span>}
        </span>,
        "pl-2.5",
      )}
      {btn(
        "view",
        followed ? tr("Sleduji: {0}", followed.name) : ctl.lead ? tr("Vedu") : tr("Řízení pohledu: Každý sám"),
        <span className="flex items-center gap-1">
          <Ico d={I.view} />
          {(followed || ctl.lead) && <span className="max-w-[90px] truncate text-[11.5px] font-semibold" style={{ color: followed ? colorOf(followed) : "#b3261e" }}>{followed ? followed.name : tr("Vedu")}</span>}
        </span>,
      )}
      {btn("invite", tr("Pozvat (odkaz a QR kód)"), <Ico d={I.invite} />)}
      {btn("end", ctl.isOwner ? tr("Ukončit relaci") : tr("Odloučit / odejít"), <Ico d={I.end} />)}
    </>
  );

  const asker = ctl.askFrom ? ctl.peers.find((p) => p.id === ctl.askFrom) : null;
  const banners = (
    <>
      {ctl.conflicts.map((c) => (
        <div key={c.id} className="flex max-w-[min(520px,94vw)] items-center gap-2 rounded-lg border-2 border-[#e9b949] bg-[#fffaf0] px-2 py-1.5 text-[11.5px] text-[#5c3d00] shadow" role="alert" data-live-conflict={c.kind} data-live-conflict-by={c.byName}>
          <span className="min-w-0 flex-1">{c.text}</span>
          <LBtn onClick={() => ctl.revertConflict(c.id)} className="min-h-[30px] shrink-0" data-live-revert>
            {c.kind === "del" ? tr("Vrátit prvek") : tr("Vrátit moji")}
          </LBtn>
          <button type="button" onClick={() => ctl.dismissConflict(c.id)} className="shrink-0 px-1 text-[#8a5a00]" aria-label={tr("Zavřít")}>
            ×
          </button>
        </div>
      ))}
      {asker && ctl.lead && (
        <div className="flex items-center gap-2 rounded-lg border-2 border-brand/40 bg-white px-2 py-1.5 text-[11.5px] shadow" role="alert" data-live-ask={asker.name}>
          <Avatar p={asker} size={20} />
          <span>{tr("{0} žádá o řízení pohledu", asker.name)}</span>
          <Btn primary onClick={() => ctl.answerAsk(true)} className="min-h-[30px]">
            {tr("Předat")}
          </Btn>
          <Btn onClick={() => ctl.answerAsk(false)} className="min-h-[30px]">
            {tr("Ne")}
          </Btn>
        </div>
      )}
      {ctl.versionWarn && (
        <div className="flex items-center gap-2 rounded-lg border-2 border-[#e9b949] bg-[#fffaf0] px-2 py-1.5 text-[11.5px] text-[#8a5a00]" role="alert" data-live-version>
          <span>{tr("{0} má jinou verzi aplikace – obnovte stránku, ať se model počítá stejně.", ctl.versionWarn)}</span>
          <Btn onClick={() => location.reload()} className="min-h-[30px]">
            {tr("Obnovit")}
          </Btn>
        </div>
      )}
      {ctl.fpWarn.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border-2 border-[#e03930] bg-[#fff5f4] px-2 py-1.5 text-[11.5px] text-[#a1231c]" role="alert" data-live-fp-warn={ctl.fpWarn.map((m) => m.name).join(",")}>
          <span>
            {"⚠ "}
            {tr("Týž model ({0}) se u účastníka {1} spočítal jinak: objem {2} / {3} mm³, plochy {4} / {5}, hrany {6} / {7} (vy / kolega). Obnovte stránku; nesouhlasí-li dál, porovnejte verze aplikace.", ctl.fpWarn[0].rev, ctl.fpWarn.map((m) => m.name).join(", "), ctl.fpWarn[0].mine.v, ctl.fpWarn[0].theirs.v, ctl.fpWarn[0].mine.f, ctl.fpWarn[0].theirs.f, ctl.fpWarn[0].mine.e, ctl.fpWarn[0].theirs.e)}
          </span>
          <Btn onClick={() => location.reload()} className="min-h-[30px]">
            {tr("Obnovit")}
          </Btn>
        </div>
      )}
      {offer && !ctl.follow && (
        <div className="flex items-center gap-2 rounded-lg border border-[#cfd6de] bg-white px-2 py-1.5 text-[11.5px]" data-live-offer>
          <Avatar p={offer} size={20} />
          <span>{tr("{0} vede – sledovat?", offer.name)}</span>
          <Btn primary onClick={() => ctl.setFollow(offer.id)} className="min-h-[30px]">
            {tr("Sledovat")}
          </Btn>
          <button type="button" onClick={ctl.dismissOffer} className="text-[#6b7785]" aria-label={tr("Zavřít")}>
            ×
          </button>
        </div>
      )}
      {followed && (
        <div className="flex items-center gap-2 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-white" style={{ background: colorOf(followed) }} data-live-following={followed.name}>
          <span>{tr("Sleduji: {0}", followed.name)}</span>
          <button type="button" onClick={() => ctl.setFollow(null)} className="rounded bg-white/25 px-1.5 py-0.5 hover:bg-white/40">
            {tr("Pustit")}
          </button>
        </div>
      )}
      {!followed && !offer && leader && !ctl.lead && ctl.lastFollow.current === leader.id && (
        <button type="button" onClick={() => ctl.setFollow(leader.id)} className="rounded-lg border border-[#cfd6de] bg-white px-2 py-1 text-[11.5px]">
          {tr("Znovu sledovat {0}", leader.name)}
        </button>
      )}
    </>
  );

  if (narrow)
    return (
      <>
        {/* sledovaný účastník: okraj plochy v jeho barvě */}
        {followed && <div className="pointer-events-none fixed inset-0 z-[55] border-[3px]" style={{ borderColor: colorOf(followed) }} data-live-follow-frame />}
        <div ref={ref} data-live-panel="mobile" className="fixed inset-x-0 bottom-0 z-[60] border-t border-[#d5dbe2] bg-white/97 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur">
          <div className="flex flex-col gap-1 px-2 pt-1 empty:hidden">{banners}</div>
          <div className="flex h-[56px] items-center justify-around gap-1 px-1">
            {bar}
            <button type="button" onClick={() => collapse(true)} aria-label={tr("Schovat panel živé relace")} title={tr("Schovat panel živé relace")} data-live-collapse className="flex h-11 w-9 items-center justify-center rounded-full text-[#6b7785] hover:bg-[#eef2f6]">
              <Ico d={I.down} />
            </button>
          </div>
          {popover}
        </div>
      </>
    );

  return (
    <>
      {followed && <div className="pointer-events-none fixed inset-0 z-[55] border-[3px]" style={{ borderColor: colorOf(followed) }} data-live-follow-frame />}
      <div
        ref={ref}
        data-live-panel="desktop"
        className="fixed z-[60] flex flex-col items-stretch gap-1.5"
        // v dolní polovině ukotvený dole: hlášení (přepsání, žádost o řízení…) přibývají nad lištou, lišta neodjede z okna
        style={pos.y >= 380 ? { left: Math.max(0, pos.x), bottom: Math.max(0, window.innerHeight - pos.y - BAR_H) } : { left: Math.max(0, pos.x), top: Math.max(0, pos.y) }}
      >
        {popover}
        <div className="flex flex-col gap-1 empty:hidden">{banners}</div>
        <div data-live-bar className="flex items-center gap-0.5 rounded-full border border-[#d5dbe2] bg-white/95 py-1 pl-1 pr-1 shadow-xl backdrop-blur">
          <span
            onPointerDown={onGripDown}
            onPointerMove={onGripMove}
            onPointerUp={onGripUp}
            onPointerCancel={onGripUp}
            data-live-grip
            title={tr("Přetáhnout panel")}
            className="flex h-11 w-6 cursor-grab touch-none items-center justify-center text-[#9aa5b1] active:cursor-grabbing"
          >
            <Ico d={I.grip} className="h-4 w-4" />
          </span>
          <span className="px-1 text-[11px] font-bold uppercase tracking-wide text-brand" data-live-status={ctl.status === "live" ? ctl.conn : ctl.status}>
            {statusText}
          </span>
          {live && bar}
          {ctl.status === "ended" && (
            <Btn onClick={ctl.end} className="min-h-[32px]">
              {tr("Zavřít")}
            </Btn>
          )}
          <button type="button" onClick={() => collapse(true)} aria-label={tr("Schovat panel živé relace")} title={tr("Schovat panel živé relace")} data-live-collapse className="flex h-11 w-8 items-center justify-center rounded-full text-[#6b7785] hover:bg-[#eef2f6]">
            <Ico d={pos.edge === "left" ? I.left : I.right} />
          </button>
        </div>
      </div>
      {me && null}
    </>
  );
}

/** Dialog připojení: jméno (zapamatuje se), u odkazu bez kódu i kód */
export function LiveJoinDialog({ ctl, onFlash }: { ctl: LiveCtl; onFlash: (m: string) => void }) {
  const j = ctl.join;
  const [name, setName] = useState(j?.name ?? "");
  const [code, setCode] = useState(j?.code ?? "");
  useEffect(() => {
    if (j) {
      setName((n) => n || j.name);
      setCode((c) => c || (j.code ?? ""));
    }
  }, [j]);
  if (!j || ctl.status !== "ask" && ctl.status !== "joining") return null;
  const submit = () => ctl.submitJoin(code, name);
  return (
    <Modal
      title={tr("Připojit se k živé relaci")}
      icon="share"
      tone="file"
      onClose={ctl.cancelJoin}
      width="max-w-md"
      footer={
        <>
          <Btn onClick={ctl.cancelJoin}>{tr("Zrušit")}</Btn>
          <Btn primary disabled={j.busy} onClick={submit}>
            {j.busy ? tr("Připojuji…") : tr("Připojit")}
          </Btn>
        </>
      }
    >
      <div className="space-y-3 text-[12.5px] text-[#26303b]" data-live-join>
        <p className="leading-relaxed text-[#4a5663]">{tr("Uvidíte živě model, výkres i všechny záložky kolegy. Vaše jméno a barvu uvidí ostatní u vašeho kurzoru.")}</p>
        <label className="block">
          <span className="font-semibold">{tr("Vaše jméno")}</span>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder={tr("např. Petr Novák")}
            aria-label={tr("Vaše jméno")}
            className="mt-1 w-full rounded border border-[#cfd6de] px-2 py-2 text-[13px] outline-none focus:border-brand"
          />
        </label>
        {!j.code && (
          <label className="block">
            <span className="font-semibold">{tr("Kód nebo odkaz živé relace")}</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="…/l#Ab3kZ9xQ2m" aria-label={tr("Kód živé relace")} className="mt-1 w-full rounded border border-[#cfd6de] px-2 py-2 font-mono text-[13px] outline-none focus:border-brand" />
          </label>
        )}
        {!j.code && (
          <QrPick
            paste
            onError={onFlash}
            onText={(t) => {
              setCode(t);
              if (name.trim()) ctl.submitJoin(t, name);
            }}
          />
        )}
        {j.error && (
          <p className="rounded border border-brand/30 bg-[#fff7f6] px-2 py-1.5 text-[12px] text-brand" role="alert" data-live-join-error>
            {j.error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Kurzory ostatních účastníků (barva + jméno) nad pracovní plochou; jen těch na téže záložce */
export function LiveCursors({ ctl, tabId, screenOf }: { ctl: LiveCtl; tabId: string; screenOf: (p: [number, number, number]) => { x: number; y: number } | null }) {
  useLiveEph(ctl);
  const E = (p: LivePeer) => ctl.ephOf(p.id) ?? p.eph;
  if (ctl.status !== "live") return null;
  const area = typeof document !== "undefined" ? (document.querySelector("main[data-doc-key]") as HTMLElement | null) : null;
  const r = area?.getBoundingClientRect();
  if (!r || r.width < 10) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[58]" aria-hidden data-live-cursors>
      {ctl.peers
        .filter((p) => !p.me && E(p).cur && (!E(p).tab || E(p).tab === tabId))
        .map((p) => {
          const c = E(p).cur!;
          let pt: { x: number; y: number } | null = null;
          if (c.p && c.p.length === 3) pt = screenOf(c.p as [number, number, number]);
          if (!pt && c.s) pt = { x: r.left + c.s[0] * r.width, y: r.top + c.s[1] * r.height };
          if (!pt) return null;
          const col = colorOf(p);
          return (
            <div key={p.id} className="absolute left-0 top-0 transition-transform duration-75 ease-linear" style={{ transform: `translate(${pt.x}px, ${pt.y}px)` }} data-live-cursor={p.name}>
              <svg width="18" height="22" viewBox="0 0 18 22" className="-translate-x-[2px] -translate-y-[2px] drop-shadow">
                <path d="M2 2 L2 18 L6.5 13.5 L9.5 20 L12 19 L9 12.5 L15 12.5 Z" fill={col} stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
              <span className="ml-3 mt-[-4px] inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold text-white shadow" style={{ background: col }}>
                {p.name}
                {E(p).typ && !E(p).edit ? (
                  <span className="font-normal" data-live-typing-cursor={p.name}>
                    {" "}
                    · {E(p).typ!.l ? `${E(p).typ!.l}: ` : ""}
                    {E(p).typ!.v}▍
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
    </div>
  );
}

/** barevné tečky u záložky dokumentu: kdo na ní je */
export function LiveTabDots({ ctl, tabId }: { ctl: LiveCtl; tabId: string }) {
  useLiveEph(ctl);
  if (ctl.status !== "live") return null;
  const here = ctl.peers.filter((p) => !p.me && (ctl.ephOf(p.id) ?? p.eph).tab === tabId);
  if (!here.length) return null;
  // L3: kdo má na této záložce otevřený dialog / formulář / panel („Petr: formulář Díra · Díra 1“)
  const busy = here.map((p) => ({ p, d: doingOf(ctl, p) })).filter((x) => x.d.panel);
  const lbl = (x: (typeof busy)[number]) => `${x.p.name}: ${x.d.panel}`;
  return (
    <span className="flex min-w-0 shrink items-center gap-1">
      <span className="flex shrink-0 -space-x-1" data-live-tab-dots={here.length}>
        {here.slice(0, 4).map((p) => (
          <span key={p.id} className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/30" style={{ background: colorOf(p) }} title={doingOf(ctl, p).panel ? `${p.name} – ${doingOf(ctl, p).panel}` : p.name} />
        ))}
      </span>
      {busy.length > 0 && (
        <span className="max-w-[150px] truncate text-[10.5px] font-normal opacity-80" data-live-tab-panel={busy.map(lbl).join(" | ")} title={busy.map(lbl).join("\n")}>
          {lbl(busy[0])}
          {busy.length > 1 ? ` +${busy.length - 1}` : ""}
        </span>
      )}
    </span>
  );
}

/**
 * L3: výběr kolegů ve 3D – vybrané plochy, hrany, vrcholy a komponenty kolegy na téže záložce jeho barvou. Kreslí je
 * pohled ve vlastní vrstvě (ViewportHandle.setPeerSel); tady se jen skládá seznam. Volá se při každé změně prchavé vrstvy
 * a pro jistotu 1,5× za sekundu (nový pohled po přepnutí záložky) – pohled sám kreslí jen změnu.
 */
export function LiveViewSel({ ctl, tabId, target }: { ctl: LiveCtl; tabId: string; target: () => { setPeerSel?: (l: PeerSel[]) => void; screenOfPoint?: (p: [number, number, number]) => { x: number; y: number } | null } | null }) {
  useLiveEph(ctl);
  const [, tick] = useState(0);
  const live = ctl.status === "live";
  const list: PeerSel[] = [];
  const named: { p: LivePeer; at: [number, number, number] }[] = [];
  if (live)
    for (const p of ctl.peers) {
      const e = ctl.ephOf(p.id) ?? p.eph;
      if (p.me || !e.tab || e.tab !== tabId) continue;
      const items = decodeSel3d(e.s3) as SelItem[];
      if (!items.length) continue;
      list.push({ id: p.id, color: parseInt(colorOf(p).slice(1), 16), items });
      // jméno u výběru (u bodu kliknutí) – barva výběru kolegy se tak neplete s vlastním výběrem
      const at = items.find((x) => "point" in x && x.point) as { point: [number, number, number] } | undefined;
      if (at) named.push({ p, at: at.point });
    }
  const cur = useRef({ list, target });
  cur.current = { list, target };
  useEffect(() => {
    cur.current.target()?.setPeerSel?.(cur.current.list);
  });
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => cur.current.target()?.setPeerSel?.(cur.current.list), 700);
    return () => {
      clearInterval(t);
      cur.current.target()?.setPeerSel?.([]);
    };
  }, [live]);
  // jmenovky se drží bodu při otáčení pohledem (5× za sekundu, jen když nějaká je)
  const hasNamed = named.length > 0;
  useEffect(() => {
    if (!hasNamed) return;
    const t = setInterval(() => tick((x) => (x + 1) % 1e6), 200);
    return () => clearInterval(t);
  }, [hasNamed]);
  if (!hasNamed) return null;
  const h = target();
  return (
    <div className="pointer-events-none fixed inset-0 z-[57]" aria-hidden data-live-sel-labels={named.length}>
      {named.map(({ p, at }) => {
        const pt = h?.screenOfPoint?.(at);
        if (!pt) return null;
        return (
          <span key={p.id} className="absolute left-0 top-0 whitespace-nowrap rounded px-1 text-[10px] font-semibold leading-[14px] text-white shadow" style={{ transform: `translate(${pt.x + 8}px, ${pt.y - 18}px)`, background: colorOf(p) }} data-live-sel-label={p.name}>
            {tr("{0} – výběr", p.name)}
          </span>
        );
      })}
    </div>
  );
}

const timeOf = (t: number) => new Date(t).toLocaleTimeString(cadLocale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
/** Kdo co změnil (L11): poslední změny relace – vlastní i ostatních */
function ChangeLog({ ctl }: { ctl: LiveCtl }) {
  const list = ctl.changes.slice(-12).reverse();
  if (!list.length) return null;
  const ws = ctl.workspace();
  const sym = (k: LiveChange["items"][number]["k"]) => (k === "add" ? "+" : k === "del" ? "−" : k === "order" ? "⇅" : "✎");
  return (
    <details className="rounded-lg bg-white px-2 py-1.5" open data-live-log={list.length}>
      <summary className="cursor-pointer text-[11.5px] font-semibold">{tr("Kdo co změnil ({0})", ctl.changes.length)}</summary>
      <ul className="mt-1 max-h-[180px] space-y-0.5 overflow-y-auto text-[11px] text-[#4a5663]">
        {list.map((c) => {
          const p = ctl.peers.find((x) => x.id === c.by);
          return (
            <li key={c.id} className="flex gap-1.5" data-live-log-by={c.me ? "me" : c.name}>
              <span className="mt-[3px] inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: p ? colorOf(p) : "#9aa5b1" }} />
              <span className="shrink-0 tabular-nums text-[#9aa5b1]">{timeOf(c.at)}</span>
              <span className="shrink-0 font-medium">{c.me ? tr("vy") : c.name}</span>
              <span className="min-w-0 truncate">
                {c.items.map((it) => `${sym(it.k)} ${pathLabel(describePath(ws, it.p))}`).join(" · ")}
                {c.more ? ` +${c.more}` : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/**
 * Kdo co upravuje (L3): barevný rámeček se jménem kolem prvku ve stromu ([data-feature-row]) a kóty / poznámky výkresu
 * ([data-ann-row]), které kolega právě upravuje (plný) nebo má vybrané (čárkovaný); u rámečku rozpracované psaní (L2).
 * Vrstva nad aplikací – stromu ani výkresu se nedotýká, polohy se obnovují 5× za sekundu.
 */
export function LiveMarks({ ctl, tabId }: { ctl: LiveCtl; tabId: string }) {
  useLiveEph(ctl);
  const [, tick] = useState(0);
  const live = ctl.status === "live";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => tick((x) => (x + 1) % 1e6), 200);
    return () => clearInterval(t);
  }, [live]);
  if (!live || typeof document === "undefined") return null;
  const marks: React.ReactNode[] = [];
  for (const p of ctl.peers) {
    if (p.me) continue;
    const e = ctl.ephOf(p.id) ?? p.eph;
    if (e.tab && e.tab !== tabId) continue;
    const col = colorOf(p);
    const targets: { key: string; kind: "edit" | "sel" }[] = [];
    if (e.edit) targets.push({ key: e.edit, kind: "edit" });
    for (const k of e.sel ?? []) if (k !== e.edit) targets.push({ key: k, kind: "sel" });
    let labelled = false;
    for (const t of targets) {
      const [kind, id] = [t.key.slice(0, 2), t.key.slice(2)];
      const sel = kind === "f:" ? `[data-feature-row="${CSS.escape(id)}"]` : kind === "a:" ? `[data-ann-row="${CSS.escape(id)}"]` : null;
      const el = sel ? (document.querySelector(sel) as HTMLElement | null) : null;
      const r = el?.getBoundingClientRect();
      if (!r || r.width < 4 || r.height < 4) continue;
      const showLabel = !labelled;
      labelled = true;
      marks.push(
        <div key={`${p.id}|${t.key}`} className="absolute rounded" style={{ left: r.left - 2, top: r.top - 1, width: r.width + 4, height: r.height + 2, border: `2px ${t.kind === "edit" ? "solid" : "dashed"} ${col}` }} data-live-mark={p.name} data-live-mark-kind={t.kind} data-live-mark-target={t.key}>
          {showLabel && (
            <span className="absolute -top-[9px] right-1 whitespace-nowrap rounded px-1 text-[10px] font-semibold leading-[14px] text-white shadow" style={{ background: col }}>
              {p.name}
              {t.kind === "edit" && e.typ ? (
                <span data-live-typing={p.name} className="font-normal">
                  {" "}
                  · {e.typ.l ? `${e.typ.l}: ` : ""}
                  {e.typ.v}▍
                </span>
              ) : null}
            </span>
          )}
        </div>,
      );
    }
    // psaní bez prvku ve stromu (formulář, razítko): bublina u jména v kurzoru se ukáže v LiveCursors
  }
  if (!marks.length) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[57]" aria-hidden data-live-marks={marks.length}>
      {marks}
    </div>
  );
}

/** Ukázat prstem (L5): kroužek „tady“ se jménem na 2,5 s u všech na téže záložce */
export function LivePings({ ctl, tabId, screenOf }: { ctl: LiveCtl; tabId: string; screenOf: (p: [number, number, number]) => { x: number; y: number } | null }) {
  if (ctl.status !== "live" || !ctl.pings.length || typeof document === "undefined") return null;
  const area = document.querySelector("main[data-doc-key]") as HTMLElement | null;
  const r = area?.getBoundingClientRect();
  return (
    <div className="pointer-events-none fixed inset-0 z-[59]" aria-hidden>
      {ctl.pings
        .filter((g) => !g.tab || g.tab === tabId)
        .map((g) => {
          let pt: { x: number; y: number } | null = null;
          if (g.p && g.p.length === 3) pt = screenOf(g.p as [number, number, number]);
          if (!pt && g.s && r) pt = { x: r.left + g.s[0] * r.width, y: r.top + g.s[1] * r.height };
          if (!pt) return null;
          const col = LIVE_COLORS[g.color % LIVE_COLORS.length];
          return (
            <div key={g.id} className="absolute left-0 top-0" style={{ transform: `translate(${pt.x}px, ${pt.y}px)` }} data-live-ping={g.name}>
              <span className="absolute -left-6 -top-6 h-12 w-12 animate-ping rounded-full border-4" style={{ borderColor: col }} />
              <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full border-[3px] bg-white/40" style={{ borderColor: col }} />
              <span className="absolute left-4 top-3 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold text-white shadow" style={{ background: col }}>
                {g.name}
              </span>
            </div>
          );
        })}
    </div>
  );
}

/** všechno, co živá relace kreslí nad aplikací; stáhne se až s ní (VE28-11, cad-app.tsx) */
export function LiveLayer({ ctl, tabId, onFlash, target }: Parameters<typeof LiveViewSel>[0] & { onFlash: (m: string) => void }) {
  const screenOf = (p: [number, number, number]) => target()?.screenOfPoint?.(p) ?? null;
  return (
    <>
      <LivePanel ctl={ctl} onFlash={onFlash} />
      <LiveJoinDialog ctl={ctl} onFlash={onFlash} />
      <LiveCursors ctl={ctl} tabId={tabId} screenOf={screenOf} />
      <LiveMarks ctl={ctl} tabId={tabId} />
      <LiveViewSel ctl={ctl} tabId={tabId} target={target} />
      <LivePings ctl={ctl} tabId={tabId} screenOf={screenOf} />
    </>
  );
}
