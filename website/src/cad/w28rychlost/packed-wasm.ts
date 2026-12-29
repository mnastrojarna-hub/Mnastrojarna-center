/**
 * VE28-11: jádro CADu (23 MB) zabalené na 4,8 MB. Hosting originál .wasm posílá sám nezabalený a pravidla v .htaccess u něj vynechá,
 * o zabalenou kopii `.wasm.br` (scripts/zabal-wasm.mjs) si proto říká rovnou program. Originál je záloha: kopie chybí, server
 * neřekl, že je zabalená, nebo se nenačetla.
 */
import { quiet } from "../w28hlaseni/quiet";

type Fetch = typeof fetch;
const WASM = /\.wasm$/;

/** `packed` = web je sestavený se zabalenou kopií; `whole` = jen celý originál (`?cele`, pravidlo v gen-htaccess.mjs) */
export function wasmFetch(plain: Fetch, packed: boolean): { fetch: Fetch; whole: () => void } {
  let whole = false;
  return {
    whole: () => void (whole = true),
    fetch: async (u, i) => {
      if (typeof u !== "string" || !WASM.test(u)) return plain(u, i);
      if (whole) return plain(`${u}?cele`, i);
      if (packed) {
        const r = await plain(`${u}.br`, i).catch((e) => quiet(e, "packed-wasm.br", null)); // výpadek i odmítnutí → originál, ten se umí i opakovat
        if (r?.ok && r.headers.get("content-encoding") === "br") return r.headers.get("content-type") === "application/wasm" ? r : new Response(r.body, { headers: { "content-type": "application/wasm" } });
        void r?.body?.cancel();
      }
      return plain(u, i);
    },
  };
}
