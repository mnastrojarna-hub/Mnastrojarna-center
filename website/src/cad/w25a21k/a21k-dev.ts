/** Vlna 25 kolo 14 (a21k): vlastní případy vývoje (viděné) – tytéž scénáře, které ověřuje e2e cad-w25-a21k.e2e.cjs. */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "výkres stav vše", "předat"];
const TWICE = "zadání \"Plate 80 x 50 x 20, blind hole Ø10 depth 5 at 40; 25. Make the hole twice as deep.\"";

export const DEV14: Case[] = [
  ["d01-en-in-material", ["zadání \"Plate 80 × 50 × 10 in 1.4301, hole Ø10 through at 40; 25\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "materiál 1.4301", ...TAIL], "HOTOVO"],
  ["d02-cs-h7-misto", ["zadání \"Deska 80 × 50 × 10, díra Ø40 skrz v 40; 25\"", "zadání doplnit \"Pokyn zákazníka: díru udělat Ø42 H7 místo Ø40, jinak nic neměnit.\"", "kvádr 80 50 10", "díra 42 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø42 H7", "výkres stav vše", "předat"], "HOTOVO", /Změny zadání/],
  ["d03-en-twice", [TWICE, "kvádr 80 50 20", "díra 10 hloubka 10 v 40 25", ...TAIL], "HOTOVO"],
  ["d04-en-twice-ne", [TWICE, "kvádr 80 50 20", "díra 10 hloubka 5 v 40 25", ...TAIL], "NOT"],
  ["d05-cs-prepis", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25\"", "zadání \"Deska 80 × 50 × 12, díra Ø12 skrz v 40; 25, materiál S235\"", "kvádr 80 50 12", "díra 12 skrz v 40 25", "materiál S235", ...TAIL], "K POTVRZENÍ"],
  ["d06-cs-trochu", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru posunout trochu víc doprava.\"", "kvádr 80 50 10", "díra 10 skrz v 45 25", ...TAIL], "K POTVRZENÍ", /věta zadání nepřečtena – „Díru posunout trochu víc doprava\.“/],
];
