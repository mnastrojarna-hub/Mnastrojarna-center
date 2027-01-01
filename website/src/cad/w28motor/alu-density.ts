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
  // letecké slitiny (nález z podvozku letadla: kolo z 2014 vyšlo o 3,7 % lehčí)
  [/^(?:(?:en)?aw)?(?:al)?2014|^alcu4simg|^3\.1255/, 2.8],
  [/^(?:(?:en)?aw)?(?:al)?2219/, 2.84],
  [/^(?:(?:en)?aw)?(?:al)?2117/, 2.75],
  [/^(?:(?:en)?aw)?(?:al)?2618/, 2.76],
  [/^(?:(?:en)?aw)?(?:al)?2[15]24/, 2.78],
  [/^(?:(?:en)?aw)?(?:al)?7(?:050|178)/, 2.83],
  [/^(?:(?:en)?aw)?(?:al)?7150/, 2.82],
  [/^(?:(?:en)?aw)?(?:al)?7475/, 2.81],
];
const plain = (s: string) => s.toLowerCase().replace(/[\s_-]/g, "");

export const aluDensity = (designation: string | undefined): number | undefined => {
  const c = plain(designation ?? "");
  return c ? ALLOYS.find(([re]) => re.test(c))?.[1] : undefined;
};

/** LT28-19: nerezy, které se od austenitických (7,9 až 8,0) liší o víc než procento: vytvrditelné a duplexní 7,8, martenzitické a feritické 7,7 (EN 10088-1) */
const STAINLESS: [RegExp, number][] = [
  [/^(?:aisi|sae)?(?:155ph|174ph|ph138mo)$|^1\.4(?:542|545|534|568|462|362|410)$/, 7.8],
  [/^1\.4(?:00[0-9]|01[0-9]|02[0-9]|03[0-9]|10[4-9]|11[0-9]|12[0-5]|510|512|520|521)$/, 7.7],
];
const BRONZE: [RegExp, number][] = [[/^cual\d|^cw30\d[a-z]$|^2\.09[2-7]\d$/, 7.6]];
const TABLES: Record<string, [RegExp, number][]> = { hlinik: ALLOYS, nerez: STAINLESS, bronz: BRONZE };

/** hustota přesné značky v rámci druhu materiálu; bez záznamu undefined (platí hustota druhu) */
export const exactDensity = (cls: string | undefined, designation: string | undefined): number | undefined => {
  const c = plain(designation ?? "");
  return c && cls ? TABLES[cls]?.find(([re]) => re.test(c))?.[1] : undefined;
};
