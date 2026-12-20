/**
 * Kolo 18 (gui): proměnné modelu pro vzorce v číselných polích celé aplikace. Aplikace je nastaví podle aktivního dokumentu
 * (`setNumScope(resolved.values)` v cad-app); každé pole `NumField` je čte při vyhodnocení – i pole mimo formulář prvku
 * (dialogy, výkres, sestava, nastavení), která ParamContext nemají.
 */
let scope: Record<string, number> = {};

export function setNumScope(values: Record<string, number> | null | undefined) {
  scope = values ? { ...values } : {};
}

export function getNumScope(): Record<string, number> {
  return scope;
}
