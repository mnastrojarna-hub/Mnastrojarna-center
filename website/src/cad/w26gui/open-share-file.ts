/**
 * `mncad start --open <odkaz|kód|qr.png>` a MCP `start` s `open` (vlna 26, M26-01 doplněk): sdílený dokument se uloží jako
 * `.mncad` do výstupní složky a zakázka pokračuje nad ním jako nad běžným souborem (cli start-open). Soubor .mncad vrátí beze změny.
 */
import fs from "node:fs";
import path from "node:path";
import { plainName, projectFile } from "../engine/files";
import { recordOutput, sha256 } from "../w25hook2/out-ledger";
import { UsageError } from "../cli/args";
import { prepareOutDir } from "../cli/file-sink";
import { guardedShareStore } from "../cli/share-guard";
import { IMAGE_RE, isImage, linkFromImage, looksLikeLink, maybeCode, openSharedDoc, surelyCode } from "./open-share";

export async function materializeShare(open: string, io: { cwd: string; env: Record<string, string | undefined> }, out: string): Promise<string> {
  const cwd = io.cwd;
  try {
    let link = open;
    const p = path.resolve(cwd, open);
    const guess = !looksLikeLink(open) && maybeCode(open) && !fs.existsSync(p); // kód jen z písmen, soubor toho jména není
    if (!guess && !looksLikeLink(open)) {
      if (!IMAGE_RE.test(open) || !fs.existsSync(p)) return open;
      const b = new Uint8Array(fs.readFileSync(p));
      if (!isImage(b)) return open;
      link = await linkFromImage(b, path.basename(p));
    }
    // samotný kód (bez adresy webu): úložiště webu, na který sdílí i CLI (v testech a zdrojovém stromu vypnuté)
    const own = guardedShareStore(io.env, undefined) ?? `${(io.env.MNCAD_ORIGIN || "https://mnastrojarna.cz").replace(/\/$/, "")}/cad/share/`;
    let s: Awaited<ReturnType<typeof openSharedDoc>>;
    try {
      s = await openSharedDoc(link, /:\/\//.test(link) ? {} : { store: /^https?:/i.test(own) ? own : null });
    } catch (e) {
      if (guess && !surelyCode(open)) return open;
      throw e;
    }
    const dir = prepareOutDir(path.resolve(cwd, out));
    const stem = plainName(s.doc.name);
    let file = path.join(dir, `${stem}.mncad`);
    for (let i = 2; fs.existsSync(file) && i < 1000; i++) file = path.join(dir, `${stem} (${i}).mncad`);
    const data = projectFile(s.doc, stem).data;
    fs.writeFileSync(file, data);
    recordOutput(dir, file, sha256(data));
    return path.relative(cwd, file) || file;
  } catch (e) {
    throw e instanceof UsageError ? e : new UsageError((e as Error).message);
  }
}
