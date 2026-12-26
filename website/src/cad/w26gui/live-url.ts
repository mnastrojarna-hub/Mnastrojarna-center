import { liveCodeFrom } from "../live/link";

export const stripQuotes = (s: string) => s.trim().replace(/^["„“]|["“”]$/g, "").trim();
/** živý odkaz (`…/l#KÓD`, `…#l=KÓD`) – otevírá se připojením, ne jako dokument */
export const isLiveUrl = (t: string): boolean => /\/l\/?#|#l=/.test(t) && !!liveCodeFrom(stripQuotes(t));
