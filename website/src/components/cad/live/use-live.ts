"use client";
/**
 * Živý sdílený odkaz v aplikaci (vlna 24, kolo 5 – K13): napojení relace (cad/live/session.ts) na záložky a historii
 * cad-app.tsx. Jedno místo pro všechny zápisy: aplikace po každé změně dokumentu / záložek zavolá `local()` – relace sama
 * zjistí rozdíl proti společnému stavu (GUI, textové příkazy, agent i Zpět/Znovu jdou touž cestou).
 */
import { blobOf, blobRefsIn, putBlobAs } from "@/cad/blobs";
import { tr } from "@/cad/i18n";
import { liveConfig, LIVE_PROTOCOL } from "@/cad/live/config";
import { LIVE_HOST_KEY, LIVE_NAME_KEY, liveCodeFrom, liveUrl, readLiveEntry, stashLive } from "@/cad/live/link";
import { LiveJoinError, LiveSession, type InviteRole, type LiveEph, type LiveHostSaved, type LiveInvite, type LivePeer } from "@/cad/live/session";
import { SupabaseTransport, type LiveConnState, type LiveTransport } from "@/cad/live/transport";
import { applyWorkspace, buildWorkspace, isWorkspace, type AppTab } from "@/cad/live/workspace";
import type { CadDoc, Vec3 } from "@/cad/types";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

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
  /** aplikace obnovila záložky (po načtení stránky) – až pak se připojuje */
  loaded: () => boolean;
  /** klasický sdílený odkaz (snímek) – po odloučení */
  openShare: () => void;
  hasContent: (d: CadDoc) => boolean;
};

export type LiveStatus = "off" | "starting" | "ask" | "joining" | "live" | "ended";
export type LiveJoinState = { code: string | null; name: string; error: string | null; busy: boolean };

/** verze aplikace pro porovnání mezi účastníky (jiná → výzva k obnovení stránky) */
export const LIVE_BUILD = `${LIVE_PROTOCOL}:${process.env.NEXT_PUBLIC_CAD_BUILD ?? ""}`;
/** barvy účastníků (rozlišitelné pro 10 lidí) */
export const LIVE_COLORS = ["#e03930", "#1f6fd1", "#1f9d55", "#8e44ad", "#f08c00", "#0fa3b1", "#8c564b", "#d63384", "#6b7d00", "#2c3e7a"];

const readName = (): string => {
  try {
    return localStorage.getItem(LIVE_NAME_KEY) || localStorage.getItem("mn-cad-share-from") || "";
  } catch {
    return "";
  }
};
const saveName = (n: string) => {
  try {
    localStorage.setItem(LIVE_NAME_KEY, n);
  } catch {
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
  const [myUrl, setMyUrl] = useState<{ url: string; role: InviteRole } | null>(null);

  const saveHost = useCallback(() => {
    const s = sess.current;
    if (!s?.isOwner) return;
    try {
      sessionStorage.setItem(LIVE_HOST_KEY, JSON.stringify(s.saveHost()));
    } catch {
      /* bez úložiště – po F5 relace skončí */
    }
  }, []);
  const clearHost = () => {
    try {
      sessionStorage.removeItem(LIVE_HOST_KEY);
    } catch {
      /* ignore */
    }
  };
  const newTransport = (): LiveTransport => {
    const t = new SupabaseTransport(liveConfig());
    transport.current = t;
    return t;
  };
  const blobs = useMemo(() => ({ refsIn: (v: unknown) => [...blobRefsIn(v)], get: (ref: string) => blobOf(ref), put: (ref: string, bytes: Uint8Array) => putBlobAs(ref.replace(/^mnblob:/, ""), bytes) }), []);

  /** napojí události relace na stav Reactu a na aplikaci */
  const wire = useCallback(
    (s: LiveSession) => {
      sess.current = s;
      setPeers(s.peers());
      setConn(s.state);
      setInvites(s.invites());
      s.on("peers", (p) => setPeers(p));
      s.on("state", (st) => setConn(st));
      s.on("invites", (l) => {
        setInvites(l);
        saveHost();
      });
      const onWorkspace = (w: unknown, info?: { prev?: unknown }) => {
        if (!isWorkspace(w)) return;
        const h = hostRef.current;
        const first = !firstApply.current && !s.isOwner;
        const local = { tabs: h.tabs(), tabId: h.tabId(), active: h.activeEntry(), present: h.present() };
        // první příchod: prázdnou vlastní záložku („Nový díl“) nahradí dokumenty relace
        if (first) local.tabs = local.tabs.filter((t) => t.kind === "drawing" || h.hasContent(t.id === local.active ? local.present : t.hist.present));
        const r = applyWorkspace(local, w, sessionIds.current, uidLocal, !first && isWorkspace(info?.prev) ? info.prev : null);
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
      s.on("eph", (id, e) => {
        ephVer.current = (ephVer.current + 1) % 1e9;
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
      s.on("notice", (n) => {
        const h = hostRef.current;
        if (n.kind === "joined") h.flash(tr("{0} se připojil(a) k živé relaci.", n.peer.name));
        else if (n.kind === "forged") h.flash(tr("Zahozena nepodepsaná změna – nahlížející odkaz nemůže zapisovat."));
        else if (n.kind === "version") setVersionWarn(n.peer.name);
      });
      s.on("ended", (why) => {
        const h = hostRef.current;
        sess.current = null;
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
      });
      setStatus("live");
      // první stav plochy hned
      void Promise.resolve().then(() => localRef.current());
    },
    [saveHost],
  );
  const firstEphDone = useRef(false);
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
    setStatus("starting");
    try {
      const name = readName() || tr("Zakladatel");
      const s = await LiveSession.host({ transport: newTransport(), name, ver: LIVE_BUILD, blobs });
      sessionIds.current = new Set(hostRef.current.tabs().map((t) => t.id));
      wire(s);
      await Promise.all([s.createInvite("edit"), s.createInvite("view")]);
      saveHost();
      setPanelOpen("invite");
    } catch (e) {
      transport.current?.close();
      setStatus("off");
      hostRef.current.flash(tr("Živou relaci se nepodařilo založit: {0}", (e as Error).message));
    }
  }, [blobs, saveHost, wire]);

  /** připojení kódem pozvánky */
  const doJoin = useCallback(
    async (code: string, name: string) => {
      setJoin({ code, name, error: null, busy: true });
      setStatus("joining");
      saveName(name); // i když se připojení nepovede – příště (nová pozvánka) se už nevyplňuje
      try {
        const s = await LiveSession.join(code, { transport: newTransport(), name, ver: LIVE_BUILD, blobs });
        stashLive(code);
        setJoin(null);
        setMyUrl({ url: liveUrl(code), role: s.role === "edit" ? "edit" : "view" });
        firstApply.current = false;
        wire(s);
      } catch (e) {
        transport.current?.close();
        transport.current = null;
        setStatus("ask");
        setJoin({ code, name, error: joinErrorText(e), busy: false });
        if (e instanceof LiveJoinError && (e.reason === "revoked" || e.reason === "expired")) stashLive(null);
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
        const raw = sessionStorage.getItem(LIVE_HOST_KEY);
        saved = raw ? (JSON.parse(raw) as LiveHostSaved) : null;
      } catch {
        saved = null;
      }
      if (saved?.v === 1 && liveConfig()) {
        setStatus("starting");
        try {
          const s = await LiveSession.resume(saved, { transport: newTransport(), name: saved.name, ver: LIVE_BUILD, blobs });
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
    s.setLocal(buildWorkspace(tabs, h.activeEntry(), h.present(), ids));
    s.setEph({ tab: h.tabId() });
    if (s.isOwner) saveHostSoon();
  }, [saveHostSoon]);
  const localRef = useRef(local);
  localRef.current = local;

  /** záložka (i u nahlížejícího – prchavá vrstva) */
  const setTab = useCallback((id: string) => sess.current?.setEph({ tab: id }), []);
  /** kurzor ve 3D (bod na modelu) */
  const cursor3d = useCallback((p: Vec3 | null) => {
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

  const createInvite = useCallback(async (role: InviteRole) => {
    const s = sess.current;
    if (!s?.isOwner) return;
    await s.createInvite(role);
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

  // ladění a zkoušky (e2e): stav relace bez klikání
  useEffect(() => {
    const w = window as unknown as { mncadLive?: unknown };
    w.mncadLive = {
      status: () => status,
      conn: () => sess.current?.state ?? null,
      role: () => sess.current?.role ?? null,
      peers: () => sess.current?.peers().map((p) => ({ id: p.id, name: p.name, color: p.color, role: p.role, me: p.me, tab: p.eph.tab ?? null, follow: p.eph.follow ?? null, lead: !!p.eph.lead })) ?? [],
      invites: () => sess.current?.invites().map((i) => ({ ...i, url: liveUrl(i.code) })) ?? [],
      stats: () => (sess.current ? { ...sess.current.stats, epoch: sess.current.epoch } : null),
      follow: () => followRef.current,
      workspace: () => sess.current?.workspace() ?? null,
      ping: () => sess.current?.ping(),
      pongs: () => sess.current?.pongs ?? [],
      camera: () => hostRef.current.camera(),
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
    revokeInvite,
    end,
    detach,
    rename,
    inviteUrl,
    dismissVersion: () => setVersionWarn(null),
    dismissOffer: () => setLeaderOffer(null),
    lastFollow,
    ephOf: (id: string): LiveEph | undefined => sess.current?.ephOf(id),
  };
}
export type LiveCtl = ReturnType<typeof useLive>;
/** překreslení při změně prchavé vrstvy ostatních (kurzor, záložka, vedení) – jen v komponentě, která to volá */
export function useLiveEph(ctl: Pick<LiveCtl, "subscribeEph" | "ephVersion">): number {
  return useSyncExternalStore(ctl.subscribeEph, ctl.ephVersion, () => 0);
}
