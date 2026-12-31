"use client";
/**
 * Rodina souborů (R26-01): dvě úrovně přepínání, ve kterých se nejde ztratit.
 *
 *  * `FamilyCards` – horní řada: jedna karta = jeden díl nebo sestava, díly otevřené ze sestavy stojí v jejím rámečku;
 *  * `FamilyStrip` – pruh aktivní karty: cesta Sestava › Podsestava › Díl a členové Model → STEP → Výkres → PDF → DXF
 *    ve stálém pořadí, s ikonou, názvem a stavem;
 *  * `FamilyPhone` – telefon: totéž v jedné řadě 44 px (výběr karty + posuvný pruh členů).
 *
 * Komponenty jen kreslí a volají zpět; stavy počítá cad/w26rodina/family.ts, soubory use-family.ts.
 */
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/cad/i18n";
import { cardPath, cardRoot, type Card, type Member, type MemberId, type MemberState } from "@/cad/w26rodina/family";
import { CadIcon, type CadIconName } from "../cad-icons";
import { Dropdown, type RMenuEntry } from "../ribbon";
import { openOutputs } from "../outputs-panel";

export const cardIcon = (k: Card["kind"]): CadIconName => (k === "assembly" ? "asm" : k === "draft" ? "draft2d" : "part");

/** barva stavu: zelená = sedí, oranžová = čeká, červená = chyba, šedá = není / neví se */
const TONE: Record<MemberState, string> = {
  current: "text-[#15803d]",
  stale: "text-[#b45309]",
  revision: "text-[#b45309]",
  external: "text-[#b45309]",
  error: "text-[#c22f27]",
  unknown: "text-[#5b6776]",
  none: "text-[#5b6776]",
};
const MARK: Record<MemberState, string> = { current: "✓", stale: "↻", revision: "!", external: "!", error: "✗", unknown: "?", none: "+" };

export type CardsProps = {
  cards: Card[];
  activeId: string;
  /** název dokumentu aktivní karty (jde přepsat) */
  name: string;
  /** úprava dílu přímo v sestavě: název sestavy, ve které se pracuje */
  inAsm?: string;
  config?: string;
  /** počet souborů ke zpracování u karty (tečka) */
  pending: (id: string) => number;
  dots: (id: string) => React.ReactNode;
  onRename: (v: string) => void;
  onRenameDone: () => void;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  newMenu: () => RMenuEntry[];
};

/** strom všech karet (PC i telefon): sestava, pod ní podsestavy a díly; u karty počet souborů k aktualizaci */
function cardEntries(p: CardsProps): RMenuEntry[] {
  const out: RMenuEntry[] = [];
  let root = "";
  for (const x of p.cards) {
    const r = cardRoot(p.cards, x.id);
    const group = p.cards.some((y) => y.parentId === r);
    if (r !== root) out.push(group ? { divider: true, label: tr("Sestava {0}", p.cards.find((y) => y.id === r)?.title ?? "") } : root && p.cards.some((y) => y.parentId === root) ? { divider: true, label: tr("Samostatně") } : { divider: true, ...(root ? {} : { label: tr("Otevřené dokumenty") }) });
    root = r;
    const n = p.pending(x.id);
    out.push({ id: x.id, label: `${"\u2003\u2002".repeat(x.depth)}${x.id === p.activeId ? p.name : x.title}`, icon: cardIcon(x.kind), active: x.id === p.activeId, hint: n ? tr("Soubory k aktualizaci: {0}", n) : undefined, onClick: () => p.onActivate(x.id) });
  }
  return out;
}

/** posuvná řada: kam se dá posunout */
function useEdges(ref: React.RefObject<HTMLDivElement | null>, watch: string) {
  const [edge, setEdge] = useState({ l: false, r: false });
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const look = () => {
      const l = row.scrollLeft > 2;
      const r = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      setEdge((o) => (o.l === l && o.r === r ? o : { l, r }));
    };
    look();
    row.addEventListener("scroll", look, { passive: true });
    const ro = new ResizeObserver(look);
    ro.observe(row);
    for (const c of Array.from(row.children)) ro.observe(c);
    return () => {
      row.removeEventListener("scroll", look);
      ro.disconnect();
    };
  }, [ref, watch]);
  return edge;
}

export function FamilyCards(p: CardsProps) {
  const box = useRef<HTMLDivElement>(null);
  const watch = `${p.activeId}|${p.name}|${p.cards.map((c) => c.id).join()}`;
  const edge = useEdges(box, watch);
  // aktivní karta je vidět celá a nestojí pod přichycenou sestavou
  useEffect(() => {
    const row = box.current;
    if (!row) return;
    const show = () => {
      const on = row.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!on) return;
      const root = on.dataset.group ? row.querySelector<HTMLElement>(`[data-root="${CSS.escape(on.dataset.group)}"]`) : null;
      const r = row.getBoundingClientRect();
      const o = on.getBoundingClientRect();
      const left = r.left + (root && root !== on ? root.offsetWidth : 0);
      if (o.left < left || o.width > r.right - left) row.scrollLeft += o.left - left;
      else if (o.right > r.right) row.scrollLeft += o.right - r.right;
    };
    show();
    const ro = new ResizeObserver(show);
    // šířka místa pro karty, ne samotné řady: tu mění i šipky ‹ ›, a posun karet by pak řada sama vracela zpět
    ro.observe(row.parentElement ?? row);
    return () => ro.disconnect();
  }, [watch]);
  const by = (d: 1 | -1) => box.current?.scrollBy({ left: d * 200, behavior: "smooth" });
  const arrow = "flex w-5 shrink-0 items-center justify-center self-stretch text-[16px] text-white/80 hover:bg-white/15 hover:text-white";
  return (
    <div className="flex min-w-0 flex-1 items-stretch self-stretch pl-1 lg:min-w-[230px] xl:min-w-[340px] min-[1440px]:min-w-[500px]">
      {edge.l && (
        <button type="button" data-cards-left aria-label={tr("Posunout karty doleva")} onClick={() => by(-1)} className={arrow}>
          ‹
        </button>
      )}
      <div ref={box} role="tablist" aria-label={tr("Otevřené dokumenty")} className="flex min-w-0 items-end overflow-x-auto overflow-y-hidden pt-1 [scrollbar-width:none] [touch-action:pan-x]">
        {p.cards.map((c, i) => (
          <CardChip key={c.id} c={c} p={p} first={i === 0} />
        ))}
      </div>
      {edge.r && (
        <button type="button" data-cards-right aria-label={tr("Posunout karty doprava")} onClick={() => by(1)} className={arrow}>
          ›
        </button>
      )}
      <MenuButton data-family-new="1" entries={p.newMenu} title={tr("Nový díl, sestava nebo 2D výkres v nové záložce")} label={tr("Nová záložka")} className="mx-0.5 grid h-8 w-8 shrink-0 place-items-center self-center rounded text-[22px] leading-none text-white/85 hover:bg-white/15 hover:text-white">
        +
      </MenuButton>
      {p.cards.length > 1 && (
        <MenuButton data-family-picker={p.cards.length} entries={() => cardEntries(p)} title={tr("Seznam otevřených dokumentů")} className="flex h-7 items-center gap-1 self-center whitespace-nowrap rounded border border-white/25 px-1.5 text-[12px] font-semibold text-white/85 hover:bg-white/10">
          {p.cards.length} <span className="text-[8px]">▼</span>
        </MenuButton>
      )}
    </div>
  );
}

function CardChip({ c, p, first }: { c: Card; p: CardsProps; first: boolean }) {
  const on = c.id === p.activeId;
  const n = p.pending(c.id);
  const title = on ? p.name : c.title;
  const parent = c.parentId ? p.cards.find((x) => x.id === c.parentId)?.title : undefined;
  // skupina sestavy: společný podklad a linka nahoře, sestava první a při posunu zůstává vlevo; podsestava s díly je o stupeň světlejší
  const root = cardRoot(p.cards, c.id);
  const group = p.cards.some((x) => x.parentId === root);
  const head = group && c.id === root;
  const sub = c.depth > 1 || (c.depth === 1 && p.cards.some((x) => x.parentId === c.id));
  return (
    <div
      role="tab"
      data-group={group ? root : undefined}
      data-root={head ? c.id : undefined}
      aria-selected={on}
      data-card={c.title}
      data-depth={c.depth}
      className={cn(
        "group relative flex h-9 items-center gap-1 px-1.5 text-[12.5px]",
        on ? "max-w-[280px] shrink-0 rounded-t-md" : "min-w-[76px] max-w-[190px] shrink",
        head && "sticky left-0 z-[1] shrink-0 border-r border-white/25",
        (head || !group) && !first && "ml-1.5",
        !on && group && "border-t-2 border-t-[#7fa6d6]",
        on
          ? "bg-[#eef2f6] font-semibold text-[#1f2933] [--i-add:#15883f] [--i-cut:#d92e25] [--i-ink:#272425] [--i-ref:#2563eb]"
          : cn("text-white/85 hover:text-white", head ? "bg-[#3d4650] font-bold hover:bg-[#4d5864]" : sub ? "bg-[#46505c] hover:bg-[#566270]" : group ? "bg-[#353d46] hover:bg-[#4d5864]" : "rounded-t-md hover:bg-white/10"),
      )}
      onMouseDown={(e) => {
        if (e.button !== 1) return;
        e.preventDefault();
        p.onClose(c.id);
      }}
    >
      {on && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] rounded-t-md bg-brand" />}
      <button type="button" className="flex min-w-0 items-center gap-1" onClick={() => p.onActivate(c.id)} title={on ? tr("Aktivní dokument – název lze přepsat") : parent ? tr("Přepnout na: {0} (díl sestavy {1})", c.title, parent) : tr("Přepnout na: {0}", c.title)}>
        <CadIcon name={cardIcon(c.kind)} className="h-6 w-6 shrink-0" />
        {on && p.inAsm && <span className="max-w-[90px] shrink truncate font-normal text-[#5b6776]">{p.inAsm} ›</span>}
        {on ? (
          <input
            value={p.name}
            onChange={(e) => p.onRename(e.target.value)}
            onFocus={(e) => (e.target.dataset.fresh = "1")}
            onClick={(e) => {
              // první klik označí celý název – rovnou se píše nový (MO28-02); další klik už staví kurzor
              const el = e.currentTarget;
              if (el.dataset.fresh && el.selectionStart === el.selectionEnd) el.select();
              delete el.dataset.fresh;
            }}
            onBlur={p.onRenameDone}
            onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && (e.target as HTMLInputElement).blur()}
            style={{ width: `${Math.min(22, Math.max(5, p.name.length + 1.5))}ch` }}
            className="min-w-0 bg-transparent font-semibold outline-none"
            aria-label={tr("Název dokumentu")}
          />
        ) : (
          <span className={cn("truncate", head ? "font-bold" : "font-medium")}>{c.title}</span>
        )}
        {p.dots(c.id)}
      </button>
      {on && p.config && <span className="rounded bg-[#0e7490] px-1.5 text-[10px] font-semibold text-white">{p.config}</span>}
      {n > 0 && <span data-card-pending={n} title={tr("Soubory k aktualizaci: {0}", n)} className="h-2 w-2 shrink-0 rounded-full bg-[#f59e0b]" />}
      <button type="button" aria-label={tr("Zavřít {0}", title)} title={tr("Zavřít díl i s jeho výkresem (prostřední tlačítko)")} onClick={() => p.onClose(c.id)} className={cn("rounded px-1 text-[15px] leading-none", on ? "text-[#5b6776] hover:bg-black/10 hover:text-black" : "absolute right-0 top-1/2 -translate-y-1/2 bg-[#22272d] text-white opacity-0 focus-visible:opacity-100 group-hover:opacity-100")}>
        ×
      </button>
    </div>
  );
}

export type StripProps = {
  /** aktivní díl do sestavy (nabídka); null = není co vložit */
  toAsm: (() => RMenuEntry[]) | null;
  cards: Card[];
  activeId: string;
  members: Member[];
  /** co je na ploše */
  view: MemberId;
  /** úprava v kontextu: názvy sestav nad dílem (nejvyšší první); návrat = onLeave */
  context: string[];
  name: string;
  onCard: (id: string) => void;
  onLeave: () => void;
  onMember: (id: MemberId) => void;
  /** nabídka hotového souboru */
  menuOf: (m: Member) => RMenuEntry[];
  /** díly sestavy: název, je-li otevřený, změněný vůči sestavě */
  parts: { id: string; label: string; icon: CadIconName; open: boolean; hint?: string }[];
  onPart: (id: string) => void;
  /** díly změněné ve své kartě, které sestava ještě nemá */
  changed: number;
  onTake: () => void;
  /** soubory k přepsání / čekající na novou revizi */
  todo: number;
  blocked: number;
  onUpdate: () => void;
  busy: string | null;
  auto: boolean;
  autoMenu: () => RMenuEntry[];
};

/** rozbalovací nabídka pod tlačítkem (na telefonu spodní list) */
function MenuButton({ entries, children, className, title, label, ...rest }: { entries: () => RMenuEntry[]; children: React.ReactNode; className?: string; title?: string; label?: string } & Record<`data-${string}`, string | number | undefined>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span ref={ref} className="relative flex shrink-0">
      <button type="button" className={className} title={title} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} {...rest}>
        {children}
      </button>
      {open && <Dropdown anchor={ref.current} close={() => setOpen(false)} entries={entries()} describe focusFirst />}
    </span>
  );
}

function MemberFace({ m, on, phone }: { m: Member; on: boolean; phone?: boolean }) {
  // telefon: ikona nad názvem a značka stavu – všech pět členů je vidět naráz, stav slovy je ve vysvětlivce a v nabídce
  if (phone)
    return (
      <span className="flex flex-col items-center leading-none">
        <CadIcon name={m.icon} className={cn("h-7 w-7 shrink-0", m.state === "none" && "opacity-40")} />
        <span className={cn("whitespace-nowrap text-[11px] text-[#1f2933]", on ? "font-bold" : "font-medium")}>
          {m.label}
          {m.id !== "model" && <b aria-hidden className={cn("ml-0.5", TONE[m.state])}>{MARK[m.state]}</b>}
          {m.id !== "model" && <span className="sr-only"> {m.note}</span>}
        </span>
      </span>
    );
  return (
    <>
      <CadIcon name={m.icon} className={cn("h-7 w-7 shrink-0", m.state === "none" && "opacity-40")} />
      <span className="flex min-w-0 flex-col items-start leading-[1.15]">
        <span className={cn("whitespace-nowrap text-[12.5px]", on ? "font-bold text-[#1f2933]" : "font-semibold text-[#26303b]")}>{m.label}</span>
        <span className={cn("whitespace-nowrap text-[11px]", m.id === "model" ? "text-[#5b6776]" : TONE[m.state])}>
          {m.id !== "model" && <b aria-hidden>{MARK[m.state]} </b>}
          {m.note}
        </span>
      </span>
    </>
  );
}

function Members({ p, phone }: { p: StripProps; phone?: boolean }) {
  return (
    <div role="group" aria-label={tr("Soubory dílu")} className="flex shrink-0 items-stretch">
      {p.members.map((m, i) => {
        const on = m.id === p.view;
        const cls = cn(
          "relative flex h-full shrink-0 items-center gap-1.5 text-left",
          phone ? "min-w-[44px] justify-center px-1.5" : "px-2.5",
          on ? "bg-white shadow-[inset_0_-3px_0_0_#E03930]" : "hover:bg-white/70",
        );
        const attrs = { "data-member": m.id, "data-state": m.state };
        const direct = m.id === "model" || m.id === "drawing" || (m.state === "none" && !m.rec);
        return (
          <span key={m.id} className="flex shrink-0 items-stretch">
            {i > 0 && !phone && (
              <span aria-hidden className="flex items-center text-[12px] text-[#8a95a3]">
                →
              </span>
            )}
            {direct ? (
              <button type="button" {...attrs} aria-current={on ? "page" : undefined} title={m.detail} onClick={() => p.onMember(m.id)} className={cls}>
                <MemberFace m={m} on={on} phone={phone} />
              </button>
            ) : (
              <MenuButton {...attrs} entries={() => p.menuOf(m)} title={m.detail} className={cls}>
                <MemberFace m={m} on={on} phone={phone} />
              </MenuButton>
            )}
          </span>
        );
      })}
    </div>
  );
}

const ACT = "flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#cfd6de] bg-white px-2 text-[12px] font-medium text-[#26303b] hover:border-brand/60";

/** díly sestavy · použito v · převzít změny · aktualizovat vše · automatika */
function Actions({ p, phone }: { p: StripProps; phone?: boolean }) {
  const me = p.cards.find((c) => c.id === p.activeId);
  const used = (me?.usedIn ?? []).map((id) => p.cards.find((c) => c.id === id)).filter((c): c is Card => !!c);
  const h = phone ? "h-11" : "h-7";
  const asm = p.toAsm?.();
  const one = asm?.length === 1 && !("divider" in asm[0]) ? asm[0] : null;
  const face = (
    <>
      <CadIcon name="asmInsert" className={phone ? "h-8 w-8" : "h-6 w-6"} />
      {phone ? tr("Do sestavy") : tr("Vložit do sestavy")}
    </>
  );
  return (
    <>
      {one ? (
        <button type="button" data-to-asm="new" onClick={one.onClick} title={tr("Založí novou sestavu a vloží do ní tento díl")} className={cn(ACT, h, "flex items-center gap-1.5")}>
          {face}
        </button>
      ) : asm ? (
        <MenuButton data-to-asm="menu" entries={() => asm} title={tr("Vloží tento díl do nové nebo otevřené sestavy")} className={cn(ACT, h, "flex items-center gap-1.5")}>
          {face} <span className="text-[8px]">▼</span>
        </MenuButton>
      ) : null}
      {p.parts.length > 0 && !p.context.length && (
        <MenuButton data-family-parts={p.parts.length} className={cn(ACT, h)} title={tr("Díly a podsestavy této sestavy – výběrem se díl otevře ve své kartě")} entries={() => [{ divider: true, label: tr("Díly sestavy") }, ...p.parts.map((x) => ({ id: x.id, label: x.label, icon: x.icon, active: x.open, hint: x.hint, onClick: () => p.onPart(x.id) }))]}>
          {tr("Díly")} ({p.parts.length}) <span className="text-[8px]">▼</span>
        </MenuButton>
      )}
      {used.length > 1 && (
        <MenuButton data-family-used={used.length} className={cn(ACT, h)} title={tr("Sestavy, ve kterých je tento díl použitý")} entries={() => [{ divider: true, label: tr("Použito v") }, ...used.map((c) => ({ id: c.id, label: c.title, icon: cardIcon(c.kind), onClick: () => p.onCard(c.id) }))]}>
          {tr("Použito v")} ({used.length}) <span className="text-[8px]">▼</span>
        </MenuButton>
      )}
      {p.changed > 0 && (
        <button type="button" data-family-take={p.changed} onClick={p.onTake} className={cn(ACT, h, "border-[#f59e0b] bg-[#fff8eb]")} title={tr("Díly se od vložení změnily ve svých kartách – převzít změny do sestavy, jejího výkresu a kusovníku")}>
          ↻ {tr("Převzít změny dílů ({0})", p.changed)}
        </button>
      )}
      {p.busy ? (
        <span role="status" data-family-busy className="flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2 text-[12px] text-[#5b6776]">
          <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-[#f59e0b]" />
          {p.busy}
        </span>
      ) : p.todo + p.blocked > 0 ? (
        <button type="button" data-family-update={p.todo} data-family-blocked={p.blocked} onClick={p.onUpdate} className={cn(ACT, h, "border-[#f59e0b] bg-[#fff8eb]")} title={p.blocked ? tr("Přepsat zastaralé soubory. Vydaný výkres se nepřepíše, program nabídne novou revizi.") : tr("Přepsat všechny zastaralé soubory podle nynějšího modelu a výkresu")}>
          ↻ {tr("Aktualizovat vše ({0})", p.todo + p.blocked)}
        </button>
      ) : null}
      <MenuButton data-family-auto={p.auto ? "on" : "off"} entries={p.autoMenu} title={p.auto ? tr("Soubory se po uložení nebo po chvíli klidu samy přepíšou, když to prohlížeč dovolí. Klepnutím nastavit.") : tr("Automatické přepisování souborů je vypnuté. Klepnutím nastavit.")} className={cn("flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 text-[11.5px] text-[#5b6776] hover:bg-white", h)}>
        <span aria-hidden className={cn("flex h-3.5 w-6 items-center rounded-full p-0.5", p.auto ? "justify-end bg-[#15803d]" : "justify-start bg-[#8a95a3]")}>
          <span className="h-2.5 w-2.5 rounded-full bg-white" />
        </span>
        {tr("Automaticky")}
      </MenuButton>
    </>
  );
}

export function FamilyStrip(p: StripProps & { outputs?: React.ReactNode }) {
  const path = cardPath(p.cards, p.activeId);
  const crumbs = [...path.slice(0, -1).map((c) => ({ id: c.id, label: c.title, icon: cardIcon(c.kind), go: () => p.onCard(c.id) })), ...p.context.map((n, i) => ({ id: `ctx${i}`, label: n, icon: "asm" as CadIconName, go: p.onLeave }))];
  return (
    <nav data-family-strip aria-label={tr("Rodina souborů")} className="flex h-9 shrink-0 items-stretch overflow-hidden border-b border-[#cfd6de] bg-[#eef2f6]">
      {crumbs.length > 0 && (
        <div data-family-path className="flex min-w-0 max-w-[34%] shrink items-center gap-0.5 border-r border-[#cfd6de] px-1.5 text-[12px]">
          {crumbs.map((c) => (
            <span key={c.id} className="flex min-w-0 items-center">
              <button type="button" data-crumb={c.label} onClick={c.go} title={tr("Přejít na sestavu: {0}", c.label)} className="flex h-7 min-w-0 items-center gap-1 rounded px-1 font-medium text-[#1d4ed8] hover:bg-white hover:underline">
                <CadIcon name={c.icon} className="h-5 w-5 shrink-0" />
                <span className="truncate">{c.label}</span>
              </button>
              <span aria-hidden className="text-[#8a95a3]">
                ›
              </span>
            </span>
          ))}
          <span className="truncate px-1 font-semibold text-[#1f2933]">{p.name}</span>
        </div>
      )}
      <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
        <Members p={p} />
      </div>
      <div className="flex shrink-0 items-center gap-1 px-1.5">
        <Actions p={p} />
        {p.outputs}
      </div>
    </nav>
  );
}

export function FamilyPhone({ c, p, outputs }: { c: CardsProps; p: StripProps; outputs?: React.ReactNode }) {
  const me = p.cards.find((x) => x.id === p.activeId);
  const box = useRef<HTMLDivElement>(null);
  const edge = useEdges(box, `${p.activeId}|${p.members.length}|${p.todo}`);
  // po přepnutí je aktivní člen vidět
  useEffect(() => {
    const row = box.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on) return;
    const r = row.getBoundingClientRect();
    const o = on.getBoundingClientRect();
    if (o.left < r.left || o.right > r.right) row.scrollLeft += o.left - r.left - 8;
  }, [p.view, p.activeId]);
  const entries = (): RMenuEntry[] => {
    const out = cardEntries(c);
    out.push({ divider: true });
    if (p.todo + p.blocked) out.push({ id: "update", label: tr("Aktualizovat vše ({0})", p.todo + p.blocked), icon: "fileRefresh", onClick: p.onUpdate });
    out.push({ id: "outputs", label: tr("Přehled výstupů a exportů"), icon: "outputs", onClick: openOutputs });
    if (p.context.length) out.push({ id: "leave", label: tr("← Zpět do sestavy {0}", p.context[p.context.length - 1]), icon: "asm", onClick: p.onLeave });
    out.push({ divider: true, label: tr("Nový dokument") }, ...c.newMenu(), { divider: true });
    out.push({ id: "close", label: tr("Zavřít: {0}", p.name), icon: "x", onClick: () => c.onClose(p.activeId) });
    return out;
  };
  const parent = p.context[p.context.length - 1] ?? p.cards.find((x) => x.id === me?.parentId)?.title;
  return (
    <div data-family-phone className="relative flex h-[45px] shrink-0 items-stretch border-b border-[#cfd6de] bg-[#eef2f6]">
      <div role="tablist" aria-label={tr("Otevřené dokumenty")} className="flex shrink-0 border-r border-[#8a95a3]/50 bg-white">
        <div role="tab" aria-selected className="flex">
          <MenuButton data-family-picker={p.cards.length} entries={entries} title={tr("Seznam otevřených dokumentů")} className="flex h-full max-w-[34vw] items-center gap-1 px-1.5 text-left text-[#1f2933]">
            <CadIcon name={cardIcon(me?.kind ?? "part")} className="h-7 w-7 shrink-0" />
            <span className="flex min-w-0 flex-col leading-[1.15]">
              {parent && <span className="truncate text-[10.5px] text-[#5b6776]">{parent} ›</span>}
              <span data-active-card className="truncate text-[12.5px] font-bold">
                {p.name}
              </span>
            </span>
            <span className="shrink-0 rounded bg-[#e3ebf4] px-1 text-[11px] font-semibold">
              {p.cards.length} <span className="text-[8px]">▼</span>
            </span>
          </MenuButton>
        </div>
      </div>
      <div ref={box} data-family-strip className="flex min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none] [touch-action:pan-x]">
        <Members p={p} phone />
        <div className="flex shrink-0 items-center gap-1 px-2">
          <Actions p={p} phone />
          {outputs}
        </div>
      </div>
      {edge.r && <span aria-hidden data-strip-more className="pointer-events-none absolute inset-y-0 right-0 flex w-7 items-center justify-end bg-gradient-to-l from-[#c9d3de] to-transparent pr-0.5 text-[18px] font-bold text-[#26303b]">›</span>}
    </div>
  );
}

/** Alt+PageUp / PageDown = předchozí / další karta · Alt+Home = o úroveň výš (sestava) · Alt+Shift+PageUp / PageDown = člen */
export function useFamilyKeys(o: { card: (dir: 1 | -1) => void; member: (dir: 1 | -1) => void; up: () => void }) {
  const ref = useRef(o);
  ref.current = o;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const dir = e.key === "PageDown" ? 1 : e.key === "PageUp" ? -1 : 0;
      if (!dir && e.key !== "Home") return;
      e.preventDefault();
      e.stopPropagation();
      if (!dir) ref.current.up();
      else if (e.shiftKey) ref.current.member(dir);
      else ref.current.card(dir);
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);
}
