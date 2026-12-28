/**
 * Uložení souboru jako řádek zásobníku (OK27-07): cíl se vybírá hned při kliknutí, výroba souboru čeká ve frontě své řady.
 * Zrušený export nic nezapíše a prázdný soubor z dialogu po sobě uklidí.
 */
import { tr } from "@/cad/i18n";
import { fileActions, OpCancelled, queueOp, type OpAction, type OpFile, type OpHandle } from "@/cad/w27oznameni/ops";
import { saveFile, writeSaved, type SavedFile } from "@/lib/save-file";
import { discardEmptyTarget } from "../export-discard";
import { quiet } from "@/cad/w28hlaseni/quiet";

export const fileButtons = (f: OpFile): OpAction[] =>
  fileActions(f, {
    label: { open: tr("Otevřít"), save: tr("Uložit znovu") },
    open: (x) => {
      const url = URL.createObjectURL(new Blob([x.data], { type: x.mime }));
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
    save: (x) => void saveFile(x.name, x.data, x.mime).catch((bug0) => quiet(bug0, "save-op.save", undefined)),
  });

export type SaveNote = { text?: string; warn?: boolean };
export function saveOp(
  o: { lane: string; what: string; target: SavedFile; mime: string; kernel?: readonly string[] },
  make: (h: OpHandle) => Promise<BlobPart>,
  after: () => SaveNote | void,
): Promise<SavedFile | null> {
  let kept = false;
  return queueOp(o.lane, { title: `${o.what} · ${o.target.name}`, ...(o.kernel ? { kernel: o.kernel } : {}) }, async (h, alive) => {
    const data = await make(h);
    alive();
    h.set({ cancel: undefined, text: tr("zápis souboru") }); // od téhle chvíle soubor vzniká
    kept = true;
    await writeSaved(o.target, data, o.mime);
    const n = after() ?? {};
    const end = { ...(n.text ? { text: n.text } : {}), actions: fileButtons({ name: o.target.name, mime: o.mime, data }) };
    if (n.warn) h.warn(end);
    else h.done(end);
    return o.target;
  }).then(
    (r) => {
      if (!r && !kept) void discardEmptyTarget(o.target);
      return r;
    },
    (e) => {
      void discardEmptyTarget(o.target);
      if (e instanceof OpCancelled) return null;
      throw e;
    },
  );
}
