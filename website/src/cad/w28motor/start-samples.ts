import { tr } from "../i18n";

/** Velké modely na úvodní obrazovce CADu: otevřou se ve 3D prohlížečce (soubor .glb), ne jako dokument. `cut` = počáteční poloha řezu v %. */
export type StartSample = { id: string; label: string; short: string; sample: "motor" | "motorka"; cut?: number };
export const START_SAMPLES: StartSample[] = [
  { id: "motor-cut", label: tr("Proudový motor v řezu"), short: tr("3 558 kusů, točící se rotory, posuvný řez"), sample: "motor", cut: 50 },
  { id: "motor", label: tr("Proudový motor"), short: tr("Gondola, ventilátor, 11 podsestav"), sample: "motor", cut: 0 },
  { id: "motorbike", label: tr("Cestovní enduro 1390"), short: tr("Celá motorka po podsestavách"), sample: "motorka" },
];
