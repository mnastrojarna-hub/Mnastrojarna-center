"use client";
/**
 * Živý sdílený odkaz v aplikaci (vlna 24, kolo 5 – K13): napojení relace (cad/live/session.ts) na záložky a historii
 * cad-app.tsx. Jedno místo pro všechny zápisy: aplikace po každé změně dokumentu / záložek zavolá `local()` – relace sama
 * zjistí rozdíl proti společnému stavu (GUI, textové příkazy, agent i Zpět/Znovu jdou touž cestou).
 */
import { blobOf, blobRefsIn, putBlobAs } from "@/cad/blobs";
import { tr } from "@/cad/i18n";
import { keepsWork, permit, setGate } from "@/cad/w28omezeni/gate";
import { claimViewer, leaveViewer, viewerOn } from "@/cad/w28omezeni/viewer";
import type { Right } from "@/cad/w28omezeni/rights";
import { AutoTransport } from "@/cad/live/auto";
import { liveConfig, liveStoreBase, LIVE_PROTOCOL } from "@/cad/live/config";
import { LIVE_HOST_KEY, LIVE_NAME_KEY, liveCodeFrom, liveUrl, readLiveEntry, stashLive } from "@/cad/live/link";
import { describePath, fmtValue, pathLabel } from "@/cad/live/describe";
import { fpMismatches, type LiveFp, type LiveFpMismatch } from "@/cad/live/fingerprint";
import type { LiveCmd } from "@/cad/live/live-command";
import { setTextIdTag } from "@/cad/agent-sketch";
import { appRuns } from "../run-host";
import { LiveJoinError, LiveSession, liveTextTag, type InviteRole, type LiveChange, type LiveConflict, type LiveEph, type LiveHostSaved, type LiveInvite, type LivePeer } from "@/cad/live/session";
import { PhpStore, PhpTransport } from "@/cad/live/php";
import { SupabaseTransport, type LiveConnState, type LiveTransport } from "@/cad/live/transport";
import { applyWorkspace, buildWorkspace, isWorkspace, type AppTab, type LiveWorkspace } from "@/cad/live/workspace";
import { encodeSel3d, sel3dKey, type Sel3d, type Sel3dItem } from "@/cad/live/sel3d";
import { detectOpenPanel } from "./live-focus";
import type { CadDoc, Vec3 } from "@/cad/types";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { reportGuiError } from "../gui-error-report";
import { noteBug } from "@/cad/w28hlaseni/quiet"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení

/** co relace potřebuje od aplikace (cad-app.tsx) */
export type LiveHost = {
  tabs: () => AppTab[];
  tabId: () => string;
  /** id záznamu s aktuální historií (výkres → zdrojová záložka) */
  activeEntry: () => string;
  present: () => CadDoc;
  /**
   * zapíše změnu ze společné plochy (záložky; nová aktivní záložka; u aktivního záznamu buď `rebase` = cizí rozdíl prev → next
   * do současného stavu i kroků Zpět/Znovu (L11), nebo `present` = nahradit celý dokument – vše bez kroku Zpět)
   */
  apply: (r: { tabs: AppTab[]; present: CadDoc | null; rebase: { prev: CadDoc; next: CadDoc } | null; tabId: string | null }) => void;
  activate: (tabId: string) => void;
  camera: () => unknown;
  setCamera: (c: unknown) => void;
  screenOf: (p: Vec3) => { x: number; y: number } | null;
  flash: (m: string) => void;
  /** načte okno znovu v režimu prohlížení (omezená pozvánka, SO28); null = kód je už odložený */
  toViewer: (hash: string | null) => Promise<void>;
  /** aplikace obnovila záložky (po načtení stránky) – až pak se připojuje */
  loaded: () => boolean;
  /** klasický sdílený odkaz (snímek) – po odloučení */
  openShare: () => void;
  hasContent: (d: CadDoc) => boolean;
};

export type LiveStatus = "off" | "starting" | "ask" | "joining" | "live" | "ended";
/** ukázání prstem (L5): kdo, kam (bod ve 3D / poloha v okně), na které záložce; zobrazí se na 2,5 s */
export type LivePing = { id: number; from: string; name: string; color: number; p: number[] | null; s: [number, number] | null; tab: string | null; at: number };
/** zpráva o přepsání vlastní změny (L4) – text pro panel */
export type LiveConflictView = LiveConflict & { text: string };
export type LiveJoinState = { code: string | null; name: string; error: string | null; busy: boolean };

/** verze aplikace pro porovnání mezi účastníky (jiná → výzva k obnovení stránky) */
export const LIVE_BUILD = `${LIVE_PROTOCOL}:${process.env.NEXT_PUBLIC_CAD_BUILD ?? ""}`;
/** verze pro relaci; zkoušky (e2e VERZE) ji smí podvrhnout přes localStorage `mcad-live-build` */
const liveBuild = (): string => {
  try {
    return localStorage.getItem("mcad-live-build") || LIVE_BUILD;
  } catch {
    return LIVE_BUILD;
  }
};
/** barvy účastníků (rozlišitelné pro 10 lidí) */
export const LIVE_COLORS = ["#e03930", "#1f6fd1", "#1f9d55", "#8e44ad", "#f08c00", "#0fa3b1", "#8c564b", "#d63384", "#6b7d00", "#2c3e7a"];

const readName = (): string => {
  try {
    return localStorage.getItem(LIVE_NAME_KEY) || localStorage.getItem("mn-cad-share-from") || "";
  } catch (bug0) {
    noteBug(bug0, "use-live.readName");
    return "";
  }
};
const saveName = (n: string) => {
  try {
    localStorage.setItem(LIVE_NAME_KEY, n);
  } catch (bug0) {
    noteBug(bug0, "use-live.saveName");
    /* ignore */
  }
};
const uidLocal = () => Math.random().toString(36).slice(2, 10);
const joinErrorText = (e: unknown): string => {
  const r = e instanceof LiveJoinError ? e.reason : "network";
  switch (r) {
    case "notfound":
      return tr("Živá relace nenalezena: zkontrolujte kód, nebo zakladatel relace teď není připojen (relaci drží jeho otevřený CAD).");
    case "revoked":
      return tr("Tato pozvánka byla zneplatněna – požádejte o novou.");
    case "expired":
      return tr("Platnost pozvánky vypršela – požádejte o novou.");
    case "full":
      return tr("Relace je plná (nejvýš 10 účastníků).");
    case "version":
      return tr("Zakladatel má jinou verzi aplikace – obnovte stránku (F5).");
    case "restricted":
      return tr("Pozvánka má omezení – otevřete ji v prohlížeči; příkazový řádek a agent se s ní nepřipojí.");
    case "ended":
      return tr("Zakladatel živou relaci ukončil – požádejte o novou pozvánku.");
    default:
      return tr("Připojení se nezdařilo (síť) – zkuste to znovu.");
  }
};

export function useLive(host: LiveHost) {
  const hostRef = useRef(host);
  hostRef.current = host;
  const sess = useRef<LiveSession | null>(null);
  const transport = useRef<LiveTransport | null>(null);
  const sessionIds = useRef(new Set<string>());
  const firstApply = useRef(false);
  const [status, setStatus] = useState<LiveStatus>("off");
  const [peers, setPeers] = useState<LivePeer[]>([]);
  const [conn, setConn] = useState<LiveConnState>("connecting");
  const [invites, setInvites] = useState<LiveInvite[]>([]);
  const [follow, setFollowState] = useState<string | null>(null);
  const followRef = useRef<string | null>(null);
  const [lead, setLeadState] = useState(false);
  // prchavá vrstva (kurzory, záložky, vedení) mimo stav aplikace: překresluje se jen panel / kurzory, ne celý CAD
  const ephSubs = useRef(new Set<() => void>());
  const ephVer = useRef(0);
  const subscribeEph = useCallback((cb: () => void) => {
    ephSubs.current.add(cb);
    return () => void ephSubs.current.delete(cb);
  }, []);
  const ephVersion = useCallback(() => ephVer.current, []);
  const [versionWarn, setVersionWarn] = useState<string | null>(null);
  const [leaderOffer, setLeaderOffer] = useState<string | null>(null);
  const [join, setJoin] = useState<LiveJoinState | null>(null);
  const [panelOpen, setPanelOpen] = useState<"peers" | "view" | "invite" | "end" | null>(null);
  const leadersSeen = useRef(new Set<string>());
  // renewed = odkaz nahrazený po odebrání jiného účastníka (L9) – panel to řekne výslovně
  const [myUrl, setMyUrl] = useState<{ url: string; role: InviteRole; renewed?: boolean } | null>(null);
  // společné úpravy (L4, L11) a řízení (L5)
  const [conflicts, setConflicts] = useState<LiveConflictView[]>([]);
  const [changes, setChanges] = useState<LiveChange[]>([]);
  const [askFrom, setAskFrom] = useState<string | null>(null);
  const [pings, setPings] = useState<LivePing[]>([]);
  const pingSeq = useRef(0);
  const pingedAt = useRef(0);
  const lastCur = useRef<{ p: Vec3 | null; at: number }>({ p: null, at: 0 });

  // OTISK: můj otisk geometrie a s kým nesouhlasí (týž model jinak spočítaný → ⚠ oběma)
  const [fpWarn, setFpWarn] = useState<LiveFpMismatch[]>([]);
  const myFp = useRef<LiveFp | null>(null);
  const checkFp = useCallback(() => {
    const s = sess.current;
    const list = s ? fpMismatches(myFp.current, s.peers()) : [];
    const sig = (l: LiveFpMismatch[]) => l.map((m) => `${m.id}|${m.rev}|${m.mine.v}|${m.theirs.v}|${m.theirs.f}|${m.theirs.e}`).join(",");
    setFpWarn((prev) => (sig(prev) === sig(list) ? prev : list));
  }, []);
  /** aplikace po přepočtu: otisk výsledku (null = bez tělesa / výsledek nepatří celému dokumentu) */
  const setFingerprint = useCallback(
    (fp: LiveFp | null) => {
      let skew = 0;
      try {
        skew = Number(localStorage.getItem("mcad-live-fp-skew") || 0); // zkoušky (e2e OTISK): podvržený výsledek
      } catch (bug0) {
        noteBug(bug0, "use-live.setFingerprint");
        /* ignore */
      }
      const next = fp && skew ? { ...fp, v: Number((fp.v * (1 + skew)).toPrecision(7)) } : fp;
      if (JSON.stringify(next) === JSON.stringify(myFp.current)) return;
      myFp.current = next;
      sess.current?.setEph({ fp: next });
      checkFp();
    },
    [checkFp],
  );

  const saveHost = useCallback(() => {
    const s = sess.current;
    if (!s?.isOwner) return;
    try {
      sessionStorage.setItem(LIVE_HOST_KEY, JSON.stringify(s.saveHost()));
    } catch (bug0) {
      noteBug(bug0, "use-live.saveHost");
      /* bez úložiště – po F5 relace skončí */
    }
  }, []);
  const clearHost = () => {
    try {
      sessionStorage.removeItem(LIVE_HOST_KEY);
    } catch (bug0) {
      noteBug(bug0, "use-live.clearHost");
      /* ignore */
    }
  };
  /** Supabase Realtime + nouzový režim přes store.php (PHP-NOUZE, L10) */
  const newTransport = (): LiveTransport => {
    const base = liveStoreBase();
    const t = new AutoTransport(new SupabaseTransport(liveConfig()), base ? new PhpTransport({ base }) : null);
    transport.current = t;
    return t;
  };
  /** sloty v store.php: obálky pozvánek a průběžný šifrovaný snímek (pozdě příchozí bez zakladatele, F5) */
  const newStore = () => {
    const base = liveStoreBase();
    return base ? new PhpStore(base) : undefined;
  };
  const blobs = useMemo(() => ({ refsIn: (v: unknown) => [...blobRefsIn(v)], get: (ref: string) => blobOf(ref), put: (ref: string, bytes: Uint8Array) => putBlobAs(ref.replace(/^mnblob:/, ""), bytes) }), []);

  /** napojí události relace na stav Reactu a na aplikaci */
  const wire = useCallback(
    (s: LiveSession) => {
      sess.current = s;
      // OPP-2: textová id entit skici s příponou účastníka (souběžně přidané entity se nesmí slít v jednu)
      setTextIdTag(() => liveTextTag(s));
      setPeers(s.peers());
      setConn(s.state);
      setInvites(s.invites());
      s.on("peers", (p) => {
        setPeers(p);
        checkFp();
      });
      if (myFp.current) s.setEph({ fp: myFp.current });
      s.on("state", (st) => setConn(st));
      s.on("invites", (l) => {
        setInvites(l);
        saveHost();
      });
      // L9: moje pozvánka byla po odebrání jiného účastníka nahrazena – zůstávám připojen; nový odkaz (QR, obnovení po F5)
      s.on("myInvite", (inv) => {
        stashLive(inv.code);
        setMyUrl({ url: liveUrl(inv.code), role: inv.role, renewed: true });
        // panel Pozvat se otevře sám a řekne to výslovně (hlášení dole může přebít jiné hlášení téže chvíle)
        setPanelOpen("invite");
        hostRef.current.flash(tr("Zakladatel odebral jednoho z účastníků – zůstáváte připojeni s novými klíči. Pozvánka, se kterou jste přišli, byla nahrazena: váš odkaz je teď {0}", liveUrl(inv.code)));
      });
      /** R15d: kolega změnil model dokumentu, jehož výkres mám otevřený → výkres je zastaralý všem (pruh Přepočítat výkres) */
      const noteModelChange = (prevWs: LiveWorkspace, w: LiveWorkspace, from: string) => {
        const h = hostRef.current;
        const cur = h.tabs().find((t) => t.id === h.tabId());
        const src = cur?.kind === "drawing" ? cur.srcTabId : null;
        if (!src) return;
        const a = prevWs.tabs.find((t) => t.id === src)?.doc as { features?: unknown; components?: unknown; drawings?: unknown[] } | undefined;
        const b = w.tabs.find((t) => t.id === src)?.doc as { features?: unknown; components?: unknown; drawings?: unknown[] } | undefined;
        if (!a || !b || !b.drawings?.length || (a.features === b.features && a.components === b.components)) return;
        const t = Date.now();
        if (t - modelNoteAt.current < 4000) return;
        modelNoteAt.current = t;
        h.flash(tr("{0} změnil(a) model – výkres je zastaralý. Přepočítejte ho tlačítkem „Přepočítat výkres“ nad listem.", s.peers().find((p) => p.id === from)?.name ?? "?"));
      };
      const onWorkspace = (w: unknown, info?: { prev?: unknown; from?: string }) => {
        if (!isWorkspace(w)) return;
        const h = hostRef.current;
        const first = !firstApply.current && !s.isOwner;
        const local = { tabs: h.tabs(), tabId: h.tabId(), active: h.activeEntry(), present: h.present() };
        // první příchod: prázdnou vlastní záložku („Nový díl“) nahradí dokumenty relace
        if (first) local.tabs = local.tabs.filter((t) => t.kind === "drawing" || h.hasContent(t.id === local.active ? local.present : t.hist.present));
        const prevWs = !first && isWorkspace(info?.prev) ? info.prev : null;
        const r = applyWorkspace(local, w, sessionIds.current, uidLocal, prevWs);
        if (prevWs && info?.from && info.from !== s.me) noteModelChange(prevWs, w, info.from);
        sessionIds.current = r.ids;
        if (first) {
          firstApply.current = true;
          // na záložku zakladatele (nebo první záložku relace)
          const owner = s.peers().find((p) => p.role === "owner");
          const want = (owner?.eph.tab && r.ids.has(owner.eph.tab) ? owner.eph.tab : null) ?? [...r.ids][0] ?? null;
          if (want && want !== h.tabId()) r.tabId = want;
        }
        h.apply(r);
      };
      s.on("workspace", onWorkspace);
      // společný stav dorazil dřív, než se relace napojila (rychlá síť) – použít hned
      if (!s.isOwner && s.hasState && s.workspace() !== undefined) onWorkspace(s.workspace());
      // zakladatel po F5: průběžný snímek v úložišti obsahuje všechny jeho změny i práci ostatních mezitím → převzít ho
      if (s.isOwner && s.restoredFromStore && s.workspace() !== undefined) {
        onWorkspace(s.workspace());
        hostRef.current.flash(tr("Živá relace obnovena i se změnami ostatních účastníků."));
      }
      s.on("eph", (id, e) => {
        ephVer.current = (ephVer.current + 1) % 1e9;
        checkFp();
        for (const f of ephSubs.current) f();
        const h = hostRef.current;
        if (e.lead && !leadersSeen.current.has(id)) {
          leadersSeen.current.add(id);
          // vedení: nově příchozí sleduje toho, kdo vede; ostatním se sledování nabídne (nenutí se)
          if (!followRef.current && !firstEphDone.current) setFollowRef.current(id);
          else if (followRef.current !== id) setLeaderOffer(id);
        }
        if (!e.lead && leadersSeen.current.has(id)) {
          leadersSeen.current.delete(id);
          setLeaderOffer((x) => (x === id ? null : x));
        }
        if (followRef.current === id) {
          if (e.cam) h.setCamera(e.cam);
          if (e.tab && e.tab !== h.tabId() && sessionIds.current.has(e.tab)) h.activate(e.tab);
        }
      });
      s.on("conflict", (c) => {
        const ws = s.workspace();
        const pi = describePath(ws, c.path);
        const text =
          c.kind === "del"
            ? tr("{0} smazal(a) {1}, který jste právě upravoval(a).", c.byName, c.mine && typeof c.mine === "object" && !Array.isArray(c.mine) ? fmtValue(c.mine) : pi.item || pathLabel(pi))
            : tr("{0} změnil(a) {1}: {2} → {3}", c.byName, pathLabel(pi), fmtValue(c.mine), fmtValue(c.theirs));
        setConflicts((l) => [...l.filter((x) => x.path !== c.path), { ...c, text }].slice(-4));
      });
      s.on("conflictGone", (ids) => setConflicts((l) => l.filter((x) => !ids.includes(x.id))));
      s.on("log", (l) => setChanges(l));
      s.on("control", (from, c) => {
        const h = hostRef.current;
        const who = s.peers().find((p) => p.id === from);
        const name = who?.name ?? "?";
        if (c.t === "pt") {
          const id = ++pingSeq.current;
          setPings((l) => [...l.filter((x) => Date.now() - x.at < 2600), { id, from, name, color: who?.color ?? 0, p: c.p ?? null, s: c.s ?? null, tab: c.tab ?? null, at: Date.now() }]);
          setTimeout(() => setPings((l) => l.filter((x) => x.id !== id)), 2600);
          return;
        }
        if (c.t === "ask") {
          if (c.to === s.me && leadRef.current) setAskFrom(from);
          return;
        }
        if (c.t === "deny") {
          if (c.to === s.me) h.flash(tr("{0} řízení nepředal(a).", name));
          return;
        }
        if (c.t === "give") {
          if (c.to === s.me) {
            setLeadRef.current(true);
            h.flash(tr("{0} vám předal(a) řízení – vedete; ostatní sledují váš pohled.", name));
          } else if (followRef.current === from && c.to) setFollowRef.current(c.to);
          return;
        }
        if (c.t === "take") {
          if (leadRef.current) {
            setLeadRef.current(false);
            setFollowRef.current(from);
            h.flash(tr("{0} převzal(a) řízení – sledujete jeho/její pohled (Pustit = vlastní pohled).", name));
          } else if (followRef.current && followRef.current !== from && s.ephOf(followRef.current)?.lead) setFollowRef.current(from);
          setAskFrom(null);
        }
      });
      s.on("notice", (n) => {
        const h = hostRef.current;
        if (n.kind === "joined") h.flash(tr("{0} se připojil(a) k živé relaci.", n.peer.name));
        else if (n.kind === "forged") h.flash(tr("Zahozena nepodepsaná změna – nahlížející odkaz nemůže zapisovat."));
        else if (n.kind === "version") setVersionWarn(n.peer.name);
      });
      s.on("ended", (why) => {
        const h = hostRef.current;
        sess.current = null;
        setTextIdTag(null);
        transport.current?.close();
        transport.current = null;
        sessionIds.current = new Set();
        firstApply.current = false;
        followRef.current = null;
        setFollowState(null);
        setLeadState(false);
        setPeers([]);
        setInvites([]);
        setMyUrl(null);
        setLeaderOffer(null);
        setPanelOpen(null);
        clearHost();
        stashLive(null);
        setStatus(why === "left" ? "off" : "ended");
        if (why === "ended") h.flash(tr("Živá relace skončila – dokumenty vám zůstaly jako místní kopie."));
        else if (why === "revoked") h.flash(tr("Vaše pozvánka byla zneplatněna – dokumenty vám zůstaly jako místní kopie."));
        else if (why === "expired") h.flash(tr("Platnost pozvánky vypršela – dokumenty vám zůstaly jako místní kopie."));
        else if (why === "removed") h.flash(tr("Zakladatel vás odebral z živé relace – dokumenty vám zůstaly jako místní kopie."));
        setConflicts([]);
        setChanges([]);
        setAskFrom(null);
        setPings([]);
        setFpWarn([]);
      });
      setStatus("live");
      // první stav plochy hned
      void Promise.resolve().then(() => localRef.current());
    },
    [saveHost, checkFp],
  );
  const firstEphDone = useRef(false);
  const modelNoteAt = useRef(0);
  useEffect(() => {
    // „nově příchozí“ = první 4 s po připojení
    if (status !== "live") return;
    firstEphDone.current = false;
    const t = setTimeout(() => (firstEphDone.current = true), 4000);
    return () => clearTimeout(t);
  }, [status]);

  /** zakladatel: založí relaci a dvě pozvánky (k úpravám a jen k nahlížení) */
  const start = useCallback(async () => {
    if (sess.current) {
      setPanelOpen("invite");
      return;
    }
    if (!liveConfig()) {
      hostRef.current.flash(tr("Živé sdílení není v této instalaci zapnuté."));
      return;
    }
    if (!permit("share") || !permit("save")) return; // omezený odkaz se živě dál nesdílí (SO28)
    setStatus("starting");
    try {
      const name = readName() || tr("Zakladatel");
      const s = await LiveSession.host({ transport: newTransport(), store: newStore(), name, ver: liveBuild(), blobs });
      sessionIds.current = new Set(hostRef.current.tabs().map((t) => t.id));
      wire(s);
      await Promise.all([s.createInvite("edit"), s.createInvite("view")]);
      saveHost();
      setPanelOpen("invite");
    } catch (e) {
      transport.current?.close();
      setStatus("off");
      hostRef.current.flash(tr("Živou relaci se nepodařilo založit: {0}", (e as Error).message));
      reportGuiError("share.live", e);
    }
  }, [blobs, saveHost, wire]);

  /** připojení kódem pozvánky */
  const doJoin = useCallback(
    async (code: string, name: string): Promise<string | null> => {
      setJoin({ code, name, error: null, busy: true });
      setStatus("joining");
      saveName(name); // i když se připojení nepovede – příště (nová pozvánka) se už nevyplňuje
      try {
        const s = await LiveSession.join(code, { transport: newTransport(), store: newStore(), name, ver: liveBuild(), blobs, limited: true });
        stashLive(code);
        // omezená pozvánka (SO28) patří do okna prohlížení, obyčejná do obyčejného – okno se případně načte znovu a připojí samo
        if (s.limit || viewerOn()) {
          if (!s.limit || !claimViewer()) {
            await s.leave();
            transport.current?.close();
            transport.current = null;
            setJoin(null);
            setStatus("off");
            if (s.limit) await hostRef.current.toViewer(null);
            else leaveViewer(null);
            return null;
          }
          const from = s.peers().find((p) => p.role === "owner")?.name;
          setGate({ rights: s.limit, live: true, ...(from ? { from } : {}), ask: async () => s.askLimit().then((r) => (r ? { rights: r } : { rights: [], silent: true as const })) });
        }
        setJoin(null);
        setMyUrl({ url: liveUrl(code), role: s.role === "edit" ? "edit" : "view" });
        firstApply.current = false;
        wire(s);
        return null;
      } catch (e) {
        transport.current?.close();
        transport.current = null;
        setStatus("ask");
        setJoin({ code, name, error: joinErrorText(e), busy: false });
        if (e instanceof LiveJoinError && (e.reason === "revoked" || e.reason === "expired")) stashLive(null);
        return joinErrorText(e);
      }
    },
    [blobs, wire],
  );
  const submitJoin = useCallback(
    (codeText: string, name: string) => {
      const code = liveCodeFrom(codeText);
      if (!code) {
        setJoin({ code: null, name, error: tr("Kód živé relace má 10 znaků (písmena a číslice) – nebo vložte celý odkaz."), busy: false });
        return;
      }
      if (!name.trim()) {
        setJoin({ code, name, error: tr("Zadejte své jméno – ostatní ho uvidí u vašeho kurzoru."), busy: false });
        return;
      }
      void doJoin(code, name.trim().slice(0, 40));
    },
    [doJoin],
  );

  // načtení stránky: obnovení zakladatele po F5, nebo příchod přes odkaz /l#KÓD
  useEffect(() => {
    let stop = false;
    const boot = async () => {
      while (!stop && !hostRef.current.loaded()) await new Promise((r) => setTimeout(r, 150));
      if (stop) return;
      let saved: LiveHostSaved | null = null;
      try {
        const raw = keepsWork() ? sessionStorage.getItem(LIVE_HOST_KEY) : null; // okno omezeného odkazu vlastní relaci neobnovuje
        saved = raw ? (JSON.parse(raw) as LiveHostSaved) : null;
      } catch {
        saved = null;
      }
      if (saved?.v === 1 && liveConfig()) {
        setStatus("starting");
        try {
          const s = await LiveSession.resume(saved, { transport: newTransport(), store: newStore(), name: saved.name, ver: liveBuild(), blobs });
          sessionIds.current = new Set(hostRef.current.tabs().map((t) => t.id));
          wire(s);
          return;
        } catch {
          clearHost();
          setStatus("off");
        }
      }
      const entry = readLiveEntry();
      if (!entry) return;
      const name = readName();
      if (entry.kind === "join" && name) void doJoin(entry.code, name);
      else {
        setStatus("ask");
        setJoin({ code: entry.kind === "join" ? entry.code : null, name, error: null, busy: false });
      }
    };
    void boot();
    const onHash = () => {
      if (sess.current) return;
      const e = readLiveEntry();
      if (e) {
        setStatus("ask");
        setJoin({ code: e.kind === "join" ? e.code : null, name: readName(), error: null, busy: false });
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      stop = true;
      window.removeEventListener("hashchange", onHash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hostSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveHostSoon = useCallback(() => {
    if (hostSaveTimer.current) return;
    hostSaveTimer.current = setTimeout(() => {
      hostSaveTimer.current = null;
      saveHost();
    }, 2000);
  }, [saveHost]);
  /** místní změna dokumentu / záložek (volá aplikace po každé změně) */
  const local = useCallback(() => {
    const s = sess.current;
    if (!s || !s.canWrite) return;
    // příchozí upravující: nejdřív převzít společný stav, teprve potom posílat vlastní změny (jinak by jeho prázdná
    // výchozí záložka „Nový díl“ přepsala dokument ostatních)
    if (!s.isOwner && !firstApply.current) return;
    const h = hostRef.current;
    const tabs = h.tabs();
    if (s.isOwner) for (const t of tabs) sessionIds.current.add(t.id); // zakladatel sdílí celou plochu (i nově otevřené záložky)
    const ids = s.isOwner ? new Set(tabs.map((t) => t.id)) : sessionIds.current;
    if (s.isOwner) sessionIds.current = ids;
    // běží-li ještě textový příkaz / úloha, stav nedokládá převzetí cizí změny (OPP-3 – zastaralý výsledek se zahodí)
    s.setLocal(buildWorkspace(tabs, h.activeEntry(), h.present(), ids), { busy: appRuns.busy() });
    s.setEph({ tab: h.tabId() });
    if (s.isOwner) saveHostSoon();
  }, [saveHostSoon]);
  const localRef = useRef(local);
  localRef.current = local;

  /** záložka (i u nahlížejícího – prchavá vrstva) */
  const setTab = useCallback((id: string) => sess.current?.setEph({ tab: id }), []);
  /** kurzor ve 3D (bod na modelu) */
  const cursor3d = useCallback((p: Vec3 | null) => {
    if (p) lastCur.current = { p, at: Date.now() };
    const s = sess.current;
    if (!s) return;
    s.setEph({ cur: { ...(s.eph.cur ?? {}), p } });
  }, []);

  // kurzor v pracovní ploše (poloha 0–1) + konec sledování při vlastním zásahu do pohledu
  useEffect(() => {
    if (status !== "live") return;
    const area = () => (document.querySelector("main[data-doc-key]") as HTMLElement | null) ?? document.documentElement;
    const onMove = (e: PointerEvent) => {
      const s = sess.current;
      if (!s) return;
      const r = area().getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      s.setEph({ cur: { ...(s.eph.cur ?? {}), s: inside ? [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4] : null } });
      if (followRef.current && e.buttons && inside && (e.target as Element | null)?.closest?.("main[data-doc-key] canvas")) stopFollow(true);
    };
    const onWheel = (e: WheelEvent) => {
      if (followRef.current && (e.target as Element | null)?.closest?.("main[data-doc-key]")) stopFollow(true);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // kamera: posílá se jen, když mě někdo sleduje nebo vedu (omezení toku – rozhodnutí majitele)
  useEffect(() => {
    if (status !== "live") return;
    let last = "";
    const t = setInterval(() => {
      const s = sess.current;
      if (!s || !s.wantsCam()) return;
      const cam = hostRef.current.camera();
      const j = JSON.stringify(cam ?? null);
      if (cam && j !== last) {
        last = j;
        s.setEph({ cam });
      }
    }, 40);
    return () => clearInterval(t);
  }, [status]);

  const lastFollow = useRef<string | null>(null);
  const leadRef = useRef(false);
  const setFollow = (id: string | null) => {
    followRef.current = id;
    setFollowState(id);
    if (id) lastFollow.current = id;
    setLeaderOffer(null);
    const s = sess.current;
    if (!s) return;
    s.setEph({ follow: id });
    if (id) {
      if (leadRef.current) setLead(false);
      const e = s.ephOf(id);
      const h = hostRef.current;
      if (e?.cam) h.setCamera(e.cam);
      if (e?.tab && e.tab !== h.tabId() && sessionIds.current.has(e.tab)) h.activate(e.tab);
    }
  };
  const setFollowRef = useRef(setFollow);
  setFollowRef.current = setFollow;
  const stopFollow = (byUser: boolean) => {
    if (!followRef.current) return;
    setFollow(null);
    if (byUser) hostRef.current.flash(tr("Sledování ukončeno (vlastní pohled). Vrátit se lze v panelu živé relace."));
  };
  const setLead = (on: boolean) => {
    leadRef.current = on;
    setLeadState(on);
    if (on && followRef.current) {
      followRef.current = null;
      setFollowState(null);
    }
    sess.current?.setEph({ lead: on, ...(on ? { follow: null } : {}) });
  };

  const setLeadRef = useRef(setLead);
  setLeadRef.current = setLead;

  /* ── řízení pohledu (L5): předat, vyžádat, převzít ── */
  const leaderId = (): string | null => {
    const s = sess.current;
    return s?.peers().find((p) => !p.me && p.eph.lead)?.id ?? null;
  };
  /** předat řízení (vedu → `id` vede, já ho sleduji) */
  const handTo = (id: string) => {
    const s = sess.current;
    if (!s) return;
    s.control({ t: "give", to: id });
    setLead(false);
    setFollow(id);
    setAskFrom(null);
  };
  /** požádat toho, kdo vede, o řízení */
  const requestLead = () => {
    const s = sess.current;
    const l = leaderId();
    if (!s || !l) return;
    s.control({ t: "ask", to: l });
    hostRef.current.flash(tr("Žádost o řízení odeslána – {0} ji potvrdí.", s.peers().find((p) => p.id === l)?.name ?? "?"));
  };
  /** převzít řízení hned (bez potvrzení) */
  const takeLead = () => {
    const s = sess.current;
    if (!s) return;
    s.control({ t: "take" });
    setLead(true);
  };
  /** odpověď na žádost o řízení */
  const answerAsk = (give: boolean) => {
    const s = sess.current;
    const id = askFrom;
    setAskFrom(null);
    if (!s || !id) return;
    if (give) handTo(id);
    else s.control({ t: "deny", to: id });
  };
  /** ukázat prstem: bod (3D pod kurzorem, je-li čerstvý) a poloha v okně → kroužek u všech na téže záložce */
  const pointAt = useCallback((x: number, y: number) => {
    const s = sess.current;
    if (!s) return;
    const area = (document.querySelector("main[data-doc-key]") as HTMLElement | null) ?? document.documentElement;
    const r = area.getBoundingClientRect();
    const sp: [number, number] | null = r.width > 10 ? [Math.round(((x - r.left) / r.width) * 1e4) / 1e4, Math.round(((y - r.top) / r.height) * 1e4) / 1e4] : null;
    const p = Date.now() - lastCur.current.at < 500 ? lastCur.current.p : null;
    const tab = hostRef.current.tabId();
    pingedAt.current = Date.now();
    s.control({ t: "pt", p, s: sp, tab });
    const me = s.peers().find((q) => q.me);
    const id = ++pingSeq.current;
    setPings((l) => [...l, { id, from: s.me, name: me?.name ?? "", color: me?.color ?? 0, p, s: sp, tab, at: Date.now() }]);
    setTimeout(() => setPings((l) => l.filter((q) => q.id !== id)), 2600);
  }, []);
  // Alt+klik (myš) a dlouhý stisk (dotyk) nad pracovní plochou = ukázat prstem
  useEffect(() => {
    if (status !== "live") return;
    const inArea = (t: EventTarget | null) => !!(t as Element | null)?.closest?.("main[data-doc-key]") && !(t as Element | null)?.closest?.("[data-live-panel],input,textarea,select,button");
    let lp: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
    const cancel = () => {
      if (lp) clearTimeout(lp.timer);
      lp = null;
    };
    const onDown = (e: PointerEvent) => {
      if (!inArea(e.target)) return;
      if (e.altKey && e.button === 0 && e.pointerType !== "touch") {
        e.preventDefault();
        e.stopPropagation();
        pointAt(e.clientX, e.clientY);
        return;
      }
      if (e.pointerType === "touch") {
        if (lp) return cancel(); // druhý prst = gesto pohledu
        const x = e.clientX;
        const y = e.clientY;
        lp = { id: e.pointerId, x, y, timer: setTimeout(() => {
          lp = null;
          pointAt(x, y);
        }, 550) };
      }
    };
    const onMove = (e: PointerEvent) => {
      if (lp && e.pointerId === lp.id && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) cancel();
    };
    const onUp = (e: PointerEvent) => {
      if (lp && e.pointerId === lp.id) cancel();
    };
    const onClick = (e: MouseEvent) => {
      if (e.altKey && inArea(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    window.addEventListener("click", onClick, true);
    return () => {
      cancel();
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      window.removeEventListener("click", onClick, true);
    };
  }, [status, pointAt]);

  /* ── kdo co upravuje (L3) a rozpracované psaní (L2) ── */
  const focusRef = useRef<{ edit: string | null; sel: string[] }>({ edit: null, sel: [] });
  const annFocus = useRef<{ edit: string | null; sel: string[] }>({ edit: null, sel: [] });
  const pushFocus = () => {
    const s = sess.current;
    if (!s) return;
    const edit = annFocus.current.edit ?? focusRef.current.edit;
    const sel = [...focusRef.current.sel, ...annFocus.current.sel].slice(0, 20);
    const e = s.eph;
    if (e.edit === edit && JSON.stringify(e.sel ?? []) === JSON.stringify(sel)) return;
    s.setEph({ edit, sel });
  };
  /** aplikace hlásí, co uživatel upravuje (prvek ve stromu / skica) a co má vybrané */
  const setFocus = useCallback((f: { edit: string | null; sel: string[] }) => {
    focusRef.current = { edit: f.edit ? `f:${f.edit}` : null, sel: f.sel.map((x) => `f:${x}`) };
    pushFocus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** L3: výběr ve 3D (co pohled zvýrazňuje jako vybrané) – kolegové ho vidí mojí barvou */
  const sel3dRef = useRef<Sel3d[]>([]);
  const setSel3d = useCallback((items: readonly Sel3dItem[]) => {
    const l = encodeSel3d(items);
    if (sel3dKey(l) === sel3dKey(sel3dRef.current)) return;
    sel3dRef.current = l;
    sess.current?.setEph({ s3: l });
  }, []);
  useEffect(() => {
    if (status === "live" && sel3dRef.current.length) sess.current?.setEph({ s3: sel3dRef.current });
  }, [status]);
  useEffect(() => {
    if (status !== "live") return;
    const label = (t: HTMLInputElement) => {
      const l = t.getAttribute("aria-label") || (t.labels && t.labels[0]?.innerText) || (t.closest("label") as HTMLElement | null)?.innerText || t.placeholder || t.name || "";
      return l.replace(/\s+/g, " ").trim().slice(0, 40);
    };
    const field = (t: EventTarget | null): HTMLInputElement | null => {
      const el = t as Element | null;
      if (!el || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return null;
      if ((el as HTMLInputElement).type === "password" || el.closest("[data-live-panel],[data-live-join],[data-live-pop]")) return null;
      return el as HTMLInputElement;
    };
    const onInput = (e: Event) => {
      const t = field(e.target);
      const s = sess.current;
      if (!t || !s) return;
      s.setEph({ typ: { l: label(t), v: String(t.value).slice(0, 40) } });
    };
    const onIn = (e: FocusEvent) => {
      const row = (e.target as Element | null)?.closest?.("[data-ann-row]");
      annFocus.current.edit = row ? `a:${row.getAttribute("data-ann-row")}` : null;
      pushFocus();
    };
    const onOut = (e: FocusEvent) => {
      const s = sess.current;
      if (field(e.target) && s?.eph.typ) s.setEph({ typ: null });
      if ((e.target as Element | null)?.closest?.("[data-ann-row]")) {
        annFocus.current.edit = null;
        pushFocus();
      }
    };
    // výběr kót na výkrese (data-ann-sel-ids) – výkres je samostatná komponenta, čte se z jejího výstupu
    const poll = setInterval(() => {
      const ids = (document.querySelector("[data-ann-sel-ids]")?.getAttribute("data-ann-sel-ids") ?? "").split(" ").filter(Boolean);
      const sel = ids.map((x) => `a:${x}`);
      if (JSON.stringify(sel) !== JSON.stringify(annFocus.current.sel)) {
        annFocus.current.sel = sel;
        pushFocus();
      }
      // L3: otevřený dialog / formulář / panel (eph.panel) – ostatní ho vidí u účastníka a u záložky
      const s = sess.current;
      const panel = detectOpenPanel();
      if (s && (s.eph.panel ?? null) !== panel) s.setEph({ panel });
    }, 300);
    document.addEventListener("input", onInput, true);
    document.addEventListener("focusin", onIn, true);
    document.addEventListener("focusout", onOut, true);
    return () => {
      clearInterval(poll);
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("focusin", onIn, true);
      document.removeEventListener("focusout", onOut, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  /* ── přepsané vlastní změny (L4) ── */
  const revertConflict = useCallback((id: number) => {
    const s = sess.current;
    setConflicts((l) => l.filter((c) => c.id !== id));
    if (!s) return;
    if (!s.revertConflict(id)) hostRef.current.flash(tr("Vrátit už nejde – prvek se mezitím změnil nebo zmizel."));
  }, []);
  const dismissConflict = useCallback((id: number) => {
    sess.current?.dismissConflict(id);
    setConflicts((l) => l.filter((c) => c.id !== id));
  }, []);
  // zprávy o přepsání zmizí samy po 25 s
  useEffect(() => {
    if (!conflicts.length) return;
    const t = setTimeout(() => setConflicts((l) => l.filter((c) => Date.now() - c.at < 25_000)), 25_500);
    return () => clearTimeout(t);
  }, [conflicts]);

  /* ── odebrání účastníka (zakladatel) ── */
  const removePeer = useCallback(async (id: string) => {
    const s = sess.current;
    if (!s?.isOwner) return;
    const name = s.peers().find((p) => p.id === id)?.name ?? "?";
    const r = await s.removePeer(id);
    if (!r.ok) return;
    // L9: ukázat náhradní pozvánku (nový kód a QR) – stará přestala platit všem
    setPanelOpen("invite");
    hostRef.current.flash(
      r.replaced.length > 1
        ? tr("{0} odebrán(a) z relace. Nešlo doložit, se kterou pozvánkou přišel(a) – všechny dosavadní pozvánky přestaly platit a místo nich jsou nové (nový kód a QR). Ostatní zůstali připojeni s novými klíči.", name)
        : tr("{0} odebrán(a) z relace. Jeho/její pozvánka přestala platit; ostatní zůstali připojeni s novými klíči. Pro nové příchozí je náhradní pozvánka (nový kód a QR).", name),
    );
  }, []);

  const setInviteRights = useCallback(async (id: string, rights: Right[]) => {
    const ok = await sess.current?.setInviteRights(id, rights);
    hostRef.current.flash(ok ? tr("Práva pozvánky změněna – účastník je převezme do minuty.") : tr("Práva pozvánky se nezměnila – úložiště neodpovědělo, zkuste to znovu."));
  }, []);
  const createInvite = useCallback(async (role: InviteRole, lim?: Right[]) => {
    const s = sess.current;
    if (!s?.isOwner) return;
    await s.createInvite(role, undefined, lim);
  }, []);
  const revokeInvite = useCallback(async (id: string) => {
    const s = sess.current;
    if (!s?.isOwner) return;
    await s.revokeInvite(id);
    hostRef.current.flash(tr("Pozvánka zneplatněna – kdo s ní přišel, byl odpojen; ostatní pokračují s novými klíči."));
  }, []);
  const end = useCallback(async () => {
    const s = sess.current;
    if (!s) return;
    if (s.isOwner) await s.end();
    else await s.leave();
  }, []);
  /** odloučit: vlastní kopie (záložky zůstanou) + klasický sdílený odkaz na ni */
  const detach = useCallback(async () => {
    const s = sess.current;
    if (!s) return;
    await s.leave();
    hostRef.current.flash(tr("Odloučeno – pracujete na vlastní kopii, živá relace běží dál bez vás."));
    hostRef.current.openShare();
  }, []);
  const rename = useCallback((name: string) => {
    const s = sess.current;
    if (!s || !name.trim()) return;
    s.setName(name.trim().slice(0, 40));
    saveName(s.name);
    saveHost();
  }, [saveHost]);

  const inviteUrl = useCallback((inv: LiveInvite) => liveUrl(inv.code), []);

  /** stav relace jedním řádkem (příkaz `živě stav`, protokol agenta) */
  const statusLine = (): string => {
    const s = sess.current;
    if (!s) return tr("nejste v živé relaci");
    const ps = s.peers();
    const who = ps.map((p) => `${p.name}${p.role === "owner" ? ` (${tr("zakladatel")})` : p.role === "view" ? ` (${tr("nahlíží")})` : ""}${p.me ? ` = ${tr("já")}` : ""}`).join(", ");
    const inv = s.isOwner
      ? s
          .invites()
          .filter((i) => !i.revoked)
          .map((i) => `${i.role === "edit" ? tr("k úpravám") : tr("k nahlížení")} ${liveUrl(i.code)}`)
          .join(" · ")
      : "";
    return `role=${s.role} ${tr("spojení")}=${s.state} ${tr("účastníci")}=${ps.length} [${who}]${inv ? ` · ${tr("pozvánky")}: ${inv}` : ""}`;
  };
  /** L5: textové příkazy živé relace (konzole aplikace, window.mcad.run) → text protokolu (✓ / ✗ / =) */
  const textCommand = useCallback(
    async (cmds: LiveCmd[]): Promise<string> => {
      const out: string[] = [];
      for (const c of cmds) {
        const s = sess.current;
        if (c.t === "join") {
          if (s) out.push(`✗ ${tr("živě: už jste v živé relaci – nejdřív „živě odejít“")}`);
          else if (!c.code) out.push(`✗ ${tr("živě: kód živé relace má 10 znaků (písmena a číslice) – nebo vložte celý odkaz")}`);
          else {
            const name = (c.name || readName() || "Agent").slice(0, 40);
            const err = await doJoin(c.code, name);
            // přítomnost ostatních dorazí chvíli po vstupu – nejvýš 2 s, ať stav vypíše i ostatní účastníky
            const t1 = Date.now();
            while (!err && sess.current && sess.current.peers().length < 2 && Date.now() - t1 < 2000) await new Promise((r) => setTimeout(r, 50));
            const now = sess.current;
            out.push(err || !now ? `✗ ${tr("živě:")} ${err ?? "?"}` : `✓ ${tr("živě: připojeno jako „{0}“ ({1})", name, now.canWrite ? tr("upravuje") : tr("jen nahlíží"))} · ${statusLine()}`);
          }
        } else if (c.t === "status") out.push(s ? `= ${statusLine()}` : `ℹ ${tr("živě: nejste v živé relaci")}`);
        else if (c.t === "leave") {
          if (!s) out.push(`ℹ ${tr("živě: nejste v živé relaci")}`);
          else {
            await s.leave();
            out.push(`✓ ${tr("živě: odpojeno – relace běží dál, dokumenty zůstaly jako místní kopie")}`);
          }
        } else if (c.t === "start") {
          if (!s) await start();
          out.push(sess.current ? `✓ ${tr("živě: relace běží")} · ${statusLine()}` : `✗ ${tr("živě: relaci se nepodařilo založit")}`);
        } else if (c.t === "end") {
          if (!s?.isOwner) out.push(`✗ ${tr("živě: relaci ukončí jen zakladatel („živě odejít“ = odpojit se)")}`);
          else {
            await s.end();
            out.push(`✓ ${tr("živě: relace ukončena všem")}`);
          }
        }
      }
      return out.join("\n");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doJoin, start],
  );

  // skrytí / zavření karty: neuložená změna hned do průběžného snímku (L10 – pozdě příchozí, F5); relace se neukončí
  useEffect(() => {
    if (status !== "live") return;
    const save = () => {
      const s = sess.current;
      if (s?.snapPending()) void s.saveSnapshot({ keepalive: true });
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", save);
    };
  }, [status]);

  // ladění a zkoušky (e2e): stav relace bez klikání
  useEffect(() => {
    const w = window as unknown as { mcadLive?: unknown };
    w.mcadLive = {
      status: () => status,
      conn: () => sess.current?.state ?? null,
      role: () => sess.current?.role ?? null,
      peers: () => sess.current?.peers().map((p) => ({ id: p.id, name: p.name, color: p.color, role: p.role, me: p.me, tab: p.eph.tab ?? null, follow: p.eph.follow ?? null, lead: !!p.eph.lead, dup: !!p.dup })) ?? [],
      invites: () => sess.current?.invites().map((i) => ({ ...i, url: liveUrl(i.code) })) ?? [],
      /** L9: kód mé pozvánky (účastník – po nahrazení nový) a epocha klíčů */
      myCode: () => sess.current?.inviteCode ?? null,
      stats: () => (sess.current ? { ...sess.current.stats, epoch: sess.current.epoch } : null),
      follow: () => followRef.current,
      workspace: () => sess.current?.workspace() ?? null,
      ping: () => sess.current?.ping(),
      pongs: () => sess.current?.pongs ?? [],
      camera: () => hostRef.current.camera(),
      conflicts: () => sess.current?.openConflicts().map((c) => ({ id: c.id, kind: c.kind, path: c.path, mine: c.mine, theirs: c.theirs, by: c.byName })) ?? [],
      changes: () => sess.current?.changes() ?? [],
      eph: () => sess.current?.peers().map((p) => ({ name: p.name, me: p.me, ...p.eph })) ?? [],
      lead: () => !!sess.current?.eph.lead,
      /** OTISK: můj otisk a nesoulady */
      fp: () => myFp.current,
      fpWarn: () => (sess.current ? fpMismatches(myFp.current, sess.current.peers()).map((m) => ({ name: m.name, mine: m.mine, theirs: m.theirs })) : []),
      /** nouzový režim: režim místností (primary / dual / fallback) a stav přenosu */
      modes: () => (transport.current instanceof AutoTransport ? transport.current.modes() : {}),
      transport: () => transport.current?.state() ?? null,
      viaStore: () => !!sess.current?.viaStore,
      restoredFromStore: () => !!sess.current?.restoredFromStore,
      saveSnapshot: () => sess.current?.saveSnapshot() ?? Promise.resolve(false),
      /** síť prohlížeče (e2e: výpadek bez zavření karty) */
      setNetwork: (up: boolean) => (transport.current instanceof AutoTransport ? transport.current.setNetwork(up) : undefined),
    };
  }, [status, peers, invites]);

  return {
    status,
    peers,
    conn,
    invites,
    follow,
    lead,
    subscribeEph,
    ephVersion,
    versionWarn,
    leaderOffer,
    join,
    myUrl,
    panelOpen,
    setPanelOpen,
    isOwner: !!sess.current?.isOwner,
    canWrite: !!sess.current?.canWrite,
    me: sess.current?.me ?? null,
    session: sess,
    start,
    submitJoin,
    /** nabídka Soubor / vložený odkaz: dialog připojení (kód známý = jen jméno) */
    askJoin: (code?: string | null) => {
      if (sess.current) {
        hostRef.current.flash(tr("Už jste v živé relaci – nejdřív ji ukončete (panel živé relace dole)."));
        return;
      }
      if (!liveConfig()) {
        hostRef.current.flash(tr("Živé sdílení není v této instalaci zapnuté."));
        return;
      }
      setStatus("ask");
      setJoin({ code: code ?? null, name: readName(), error: null, busy: false });
    },
    cancelJoin: () => {
      setJoin(null);
      stashLive(null);
      setStatus("off");
    },
    local,
    setTab,
    cursor3d,
    setFollow,
    setLead,
    createInvite,
    setInviteRights,
    revokeInvite,
    end,
    detach,
    rename,
    inviteUrl,
    dismissVersion: () => setVersionWarn(null),
    dismissOffer: () => setLeaderOffer(null),
    lastFollow,
    ephOf: (id: string): LiveEph | undefined => sess.current?.ephOf(id),
    // společné úpravy a řízení (L2–L5, L9, L11)
    conflicts,
    revertConflict,
    dismissConflict,
    changes,
    askFrom,
    answerAsk,
    handTo,
    requestLead,
    takeLead,
    pings,
    pointAt,
    /** právě odeslané ukázání prstem (dlouhý stisk) – aplikace nechá kontextovou nabídku zavřenou */
    justPinged: () => Date.now() - pingedAt.current < 1500,
    setFocus,
    removePeer,
    setSel3d,
    workspace: () => sess.current?.workspace(),
    // OTISK geometrie (K13)
    fpWarn,
    setFingerprint,
    // L5: textové příkazy živé relace
    textCommand,
  };
}
export type LiveCtl = ReturnType<typeof useLive>;
/** překreslení při změně prchavé vrstvy ostatních (kurzor, záložka, vedení) – jen v komponentě, která to volá */
export function useLiveEph(ctl: Pick<LiveCtl, "subscribeEph" | "ephVersion">): number {
  return useSyncExternalStore(ctl.subscribeEph, ctl.ephVersion, () => 0);
}
