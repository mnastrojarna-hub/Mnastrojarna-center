/** Model ve vstupech nebo ve výstupní složce běhu (MG27-13): agent ho má po ruce, i když ho ve skriptu neotevřel. */
import type { EngineHost, FileSource } from "../engine/host";
import type { CadDoc } from "../types";
import type { NearModel } from "./manual-draft";
import { noteBug } from "../w28hlaseni/quiet";

const MAX_READ = 12;

async function firstModel(src: FileSource): Promise<NearModel | null> {
  const names = src.list();
  const own = names.filter((n) => /\.mn?cad$/i.test(n));
  const step = names.find((n) => /\.(step|stp)$/i.test(n));
  let part: NearModel | null = null;
  for (const n of own.slice(0, MAX_READ)) {
    try {
      const d = JSON.parse(new TextDecoder().decode((await src.read(n)).data)) as CadDoc;
      if (d.kind === "draft") continue;
      if (d.kind === "assembly" && d.components?.length) return { name: d.name, assembly: true, file: n };
      if (d.features?.length) part ??= { name: d.name, file: n };
    } catch (bug0) {
      noteBug(bug0, "near-model.firstModel");
      /* nečitelný soubor není model */
    }
  }
  return part ?? (step ? { name: step.replace(/\.[^.]+$/, ""), file: step } : null);
}

export async function nearModel(host: Partial<Pick<EngineHost, "inputs" | "outModels">>): Promise<NearModel | null> {
  return (host.outModels ? await firstModel(host.outModels) : null) ?? (host.inputs ? await firstModel(host.inputs) : null);
}
