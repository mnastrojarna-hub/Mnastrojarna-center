/**
 * Vlna 25 kolo 12 (A21, stopa a21i): ODLOŽENÁ SADA (holdout). Napsaná před opravou, při vývoji se nespouštěla a podle ní
 * se nic neladilo; měří se zvlášť (A21I_HOLD=1 v a21i-kernel.test.ts) a výsledek se zapisuje do poznámek stopy, ne jako cíl.
 * Syntetické desky s neutrálními názvy, žádná data zákazníka.
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;
const P = ["kvádr 90 60 12"];

export const HOLD12: Case[] = [
  ["x01-cs-vpravo", [z("Deska 90 × 60 × 12, otvor Ø10 skrz v 25; 30. Otvor přesunout o 15 mm vpravo."), ...P, "díra 10 skrz v 25 30", ...TAIL], "NOT"],
  ["x01k-cs-vpravo", [z("Deska 90 × 60 × 12, otvor Ø10 skrz v 25; 30. Otvor přesunout o 15 mm vpravo."), ...P, "díra 10 skrz v 40 30", ...TAIL], "HOTOVO"],
  ["x02-en-down", [z("Plate 90 x 60 x 12, hole Ø10 through at 25; 30. Shift the hole down by 10 mm."), ...P, "díra 10 skrz v 25 30", ...TAIL], "NOT"],
  ["x02k-en-down", [z("Plate 90 x 60 x 12, hole Ø10 through at 25; 30. Shift the hole down by 10 mm."), ...P, "díra 10 skrz v 25 20", ...TAIL], "HOTOVO"],
  ["x03-de-links", [z("Platte 90 × 60 × 12, Bohrung Ø10 durch bei 25; 30. Die Bohrung wird um 5 mm nach links versetzt."), ...P, "díra 10 skrz v 25 30", ...TAIL], "NOT"],
  ["x03k-de-links", [z("Platte 90 × 60 × 12, Bohrung Ø10 durch bei 25; 30. Die Bohrung wird um 5 mm nach links versetzt."), ...P, "díra 10 skrz v 20 30", ...TAIL], "HOTOVO"],
  ["x04-cs-dalsi", [z("Deska 90 × 60 × 12, otvor Ø10 skrz v 25; 30. Ještě jeden takový otvor v 65; 30."), ...P, "díra 10 skrz v 25 30", ...TAIL], "NOT"],
  ["x04k-cs-dalsi", [z("Deska 90 × 60 × 12, otvor Ø10 skrz v 25; 30. Ještě jeden takový otvor v 65; 30."), ...P, "díra 10 skrz v 25 30", "díra 10 skrz v 65 30", ...TAIL], "HOTOVO"],
  ["x05-en-one-more", [z("Plate 90 x 60 x 12, hole Ø10 through at 25; 30. One more identical hole at 65; 30, please."), ...P, "díra 10 skrz v 25 30", ...TAIL], "NOT"],
  ["x06-de-zusaetzlich", [z("Platte 90 × 60 × 12, Bohrung Ø10 durch bei 25; 30. Zusätzlich eine zweite Bohrung gleicher Größe bei 65; 30."), ...P, "díra 10 skrz v 25 30", ...TAIL], "NOT"],
  ["x06k-de-zusaetzlich", [z("Platte 90 × 60 × 12, Bohrung Ø10 durch bei 25; 30. Zusätzlich eine zweite Bohrung gleicher Größe bei 65; 30."), ...P, "díra 10 skrz v 25 30", "díra 10 skrz v 65 30", ...TAIL], "HOTOVO"],
  ["x07-cs-mat-misto", [z("Deska 90 × 60 × 12 z oceli S355. Místo S355 použít 1.4301."), ...P, "materiál S355", ...TAIL], "NOT"],
  ["x07k-cs-mat-misto", [z("Deska 90 × 60 × 12 z oceli S355. Místo S355 použít 1.4301."), ...P, "materiál 1.4301", ...TAIL], "HOTOVO"],
  ["x08-en-mat-switch", [z("Plate 90 x 60 x 12, material C45. Customer switched the material to 42CrMo4."), ...P, "materiál C45", ...TAIL], "NOT"],
  ["x08k-en-mat-switch", [z("Plate 90 x 60 x 12, material C45. Customer switched the material to 42CrMo4."), ...P, "materiál 42CrMo4", ...TAIL], "HOTOVO"],
  ["x09-de-mat-neu", [z("Platte 90 × 60 × 12, Werkstoff C45. Werkstoff jetzt 42CrMo4."), ...P, "materiál C45", ...TAIL], "NOT"],
  ["x10-cs-zvysit-o", [z("Deska 90 × 60 × 12. Tloušťku zvýšit o 3 mm."), ...P, ...TAIL], "NOT"],
  ["x10k-cs-zvysit-o", [z("Deska 90 × 60 × 12. Tloušťku zvýšit o 3 mm."), "kvádr 90 60 15", ...TAIL], "HOTOVO"],
  ["x11-en-longer", [z("Plate 90 x 60 x 12. Make the plate 10 mm longer."), ...P, ...TAIL], "NOT"],
  ["x11k-en-longer", [z("Plate 90 x 60 x 12. Make the plate 10 mm longer."), "kvádr 100 60 12", ...TAIL], "HOTOVO"],
  ["x12-cs-kratsi", [z("Deska 90 × 60 × 12. Deska bude o 10 mm kratší."), ...P, ...TAIL], "NOT"],
  ["x13-de-kerbverzahnung", [z("Welle Ø30 × 60 mit Kerbverzahnung am Ende."), "válec 30 60", ...TAIL], "NOT"],
  ["x14-en-hirth", [z("Disc Ø80 x 10 with a Hirth coupling of 24 teeth on the top face."), "válec 80 10", ...TAIL], "NOT"],
  ["x15k-plain", [z("Deska 90 × 60 × 12, dvě díry Ø10 skrz v 25; 30 a 65; 30, materiál S355."), ...P, "díra 10 skrz v 25 30", "díra 10 skrz v 65 30", "materiál S355", ...TAIL], "HOTOVO"],
];
