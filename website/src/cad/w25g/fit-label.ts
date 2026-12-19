/**
 * Vlna 25 kolo 7 (stopa qr, nález cizího agenta T04): `výkres stav` vypsal v řádku „Uložení ISO 286“ toleranci dvakrát
 * („2× Ø6? H7 H7 +0,012/0“) – popis díry s tolerancí už značku uložení nese a výpis ji připojil znovu.
 * Popis + značka uložení: značka jen jednou (na konci popisu, i za „?“ kóty k potvrzení).
 */
export function fitLabel(label: string, code: string): string {
  const l = label.trim();
  const c = code.trim();
  if (!c) return l;
  const esc = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // kolo 15 (a21m, cizí agent kola 14 T05): „Ø42H7 skrz“ – značka uprostřed popisu (za průměrem) se už nepřipojuje znovu
  return new RegExp(`(?:^|\\s|\\d)${esc}(?![\\p{L}\\d])`, "u").test(l) ? l : `${l} ${c}`;
}
