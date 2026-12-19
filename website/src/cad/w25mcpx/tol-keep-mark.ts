/**
 * Vlna 25 kolo 12 (mcpx – cizí agent kola 11, T04): `výkres tolerance Ø6 H7` na kótě Ø (kótu díry založil `výkres dokótovat`
 * místo popisu) zahodil z přípony kóty značku R23 „(poloha?)“ – příkaz maže dřívější ručně psanou toleranci z uživatelské
 * části přípony a značka k potvrzení je v téže části. R9c pak hlásil ⚠ (poloha bez tolerance a bez značky) a přísný režim
 * zastavil běh, přestože agent radu „kóta aN doplní zákazník poloha“ splnil.
 *
 * Teď tolerance nahradí jen ručně psanou toleranci; značky R23 zůstávají: tolerance polohy „(poloha?)“ i „?“ celé kóty
 * (rozměr dodá zákazník). Značka chybějící tolerance („±?“) se zadáním tolerance mění na „?“ u tolerance (údaj zůstává
 * k potvrzení – tolerance zadaná agentem bez podkladu není potvrzení zákazníka).
 */
const POS_MARK_RE = /\s*\((?:⌖|poloha|position|Lage)\?\)/u;

/** část uživatelské přípony, která po `výkres tolerance` zůstává: značky R23 (bez ručně psané tolerance) */
export function r23KeepSuffix(user: string): string {
  const pos = POS_MARK_RE.exec(user)?.[0] ?? "";
  const rest = pos ? user.replace(POS_MARK_RE, "") : user;
  const q = rest.includes("?") ? "?" : "";
  return `${q}${pos}`;
}
