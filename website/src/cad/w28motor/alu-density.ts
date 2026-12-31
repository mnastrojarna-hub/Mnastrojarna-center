/**
 * MO28-84: hustota hliníkových slitin podle přesné značky (g/cm³). Druh materiálu zůstává „hliník“; dřív se 7075 i 2024 počítaly
 * jako čistý hliník 2,70 a díl vyšel o 3–4 % lehčí. Nominální hodnoty slitin (EN 573-3 / EN 1706, tabulky polotovarů);
 * slitina, která v tabulce není, zůstává na hustotě druhu.
 */
const ALLOYS: [RegExp, number][] = [
  [/^(?:(?:en)?aw)?(?:al)?7075|^alzn5[.,]5mgcu(?!\()|^3\.436[45]/, 2.81],
  [/^(?:(?:en)?aw)?(?:al)?7020|^alzn4[.,]5mg1|^3\.4335/, 2.78],
  [/^(?:(?:en)?aw)?(?:al)?2024|^alcu4mg1|^3\.135[45]/, 2.78],
  [/^(?:(?:en)?aw)?(?:al)?2017|^alcu4mgsi|^3\.1325/, 2.79],
  [/^(?:(?:en)?aw)?(?:al)?2007|^alcu4pbmg|^3\.1645/, 2.85],
  [/^(?:(?:en)?aw)?(?:al)?5083|^almg4[.,]5mn|^3\.3547/, 2.66],
  [/^(?:(?:en)?aw)?(?:al)?5754|^almg3|^3\.3535/, 2.67],
  [/^(?:en)?ac42100|^alsi7mg0[.,]3/, 2.68],
];
const plain = (s: string) => s.toLowerCase().replace(/[\s_-]/g, "");

export const aluDensity = (designation: string | undefined): number | undefined => {
  const c = plain(designation ?? "");
  return c ? ALLOYS.find(([re]) => re.test(c))?.[1] : undefined;
};
