/** KT28-07: poslední změna pružiny po změně vazby – panel pružiny ji ukazuje, dokud délka platí (hláška v okně zmizí za chvíli). */
const last = new Map<string, { length: number; text: string }>();

export const keepSpringChange = (id: string, length: number, text: string): void => void last.set(id, { length, text });
/** text poslední změny, jen když vede k nynější délce */
export const springChangeAt = (id: string, length: number | undefined): string | null => {
  const x = last.get(id);
  return x && length !== undefined && Math.abs(x.length - length) < 1e-3 ? x.text : null;
};
