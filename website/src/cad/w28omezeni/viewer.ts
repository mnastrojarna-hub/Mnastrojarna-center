/**
 * Okno omezeného odkazu v prohlížeči (SO28-01). Omezený odkaz se neotevírá mezi rozdělanou práci: okno se načte znovu v režimu
 * prohlížení a brána je zavřená od první chvíle – dřív, než se cokoli stáhne. Nic se v něm neobnovuje ani neukládá, takže
 * nepřepíše vlastní práci příjemce, a díl nejde přenést do vlastní záložky a uložit ten. Jedno okno = jeden odkaz; jiný odkaz
 * okno načte znovu, aby práva nového neplatila pro model z předchozího. Modul se načte s aplikací, proto se rozhodne hned tady.
 */
import { SHARE_STASH_KEY } from "../share-code";
import { LIVE_STASH_KEY } from "../live/link";
import { noteBug } from "../w28hlaseni/quiet";
import { refreshGate, setGate } from "./gate";
import { installShield } from "./shield";

const KEY = "mn-cad-viewer-v1";
/** jak často se okno ptá na práva (změna majitele se má projevit do minuty) */
export const POLL_MS = 20_000;
const box = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch (bug0) {
    noteBug(bug0, "viewer.box"); // zakázané úložiště prohlížeče
    return null;
  }
};
let on = false;
let opened = false;
let pass: string | undefined;

function boot(): void {
  const s = box();
  const flag = s?.getItem(KEY);
  if (!s || flag === null || flag === undefined) return;
  // bez odloženého odkazu není co prohlížet (zavřený dokument, nepodařený odkaz) → obyčejné okno
  if (!s.getItem(SHARE_STASH_KEY) && !s.getItem(LIVE_STASH_KEY)) return s.removeItem(KEY);
  on = true;
  pass = flag.slice(1) || undefined;
  s.setItem(KEY, "1"); // heslo se přenese jen přes jedno načtení stránky
  setGate({ rights: [] });
  installShield();
  setInterval(() => void refreshGate(), POLL_MS);
  document.addEventListener("visibilitychange", () => void (document.hidden || refreshGate()));
}
boot();

export const viewerOn = (): boolean => on;
/** heslo zadané před načtením okna (jen jednou) */
export function takeViewerPass(): string | undefined {
  const p = pass;
  pass = undefined;
  return p;
}
/** smí se odkaz otevřít rovnou tady? (okno prohlížení, které ještě nic neotevřelo) */
export function claimViewer(): boolean {
  if (!on || opened) return false;
  opened = true;
  return true;
}
/** načte okno znovu pro omezený odkaz (`hash` = část za #; null = živá relace, její kód už je odložený); false = prohlížeč nemá úložiště karty, nejde to */
export function enterViewer(hash: string | null, password?: string): boolean {
  const s = box();
  if (!s) return false;
  if (hash === null) s.removeItem(SHARE_STASH_KEY);
  else {
    s.setItem(SHARE_STASH_KEY, hash);
    s.removeItem(LIVE_STASH_KEY);
  }
  s.setItem(KEY, `1${password ?? ""}`);
  location.reload();
  return true;
}
/** zpět do obyčejného okna s vlastní prací; `hash` = obyčejný odkaz, který se má otevřít místo prohlíženého */
export function leaveViewer(hash?: string | null): void {
  const s = box();
  s?.removeItem(KEY);
  if (hash !== null) s?.removeItem(LIVE_STASH_KEY); // null = obyčejná živá relace, její kód zůstává
  if (hash) s?.setItem(SHARE_STASH_KEY, hash);
  else s?.removeItem(SHARE_STASH_KEY);
  location.reload();
}
