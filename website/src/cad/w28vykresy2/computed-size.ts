/**
 * Vlna 28 (MO28-66): průsečík kuželů má délku, kterou nikdo nezadal (Ø1514,6379…). Na listu stačí setina: zadané hodnoty
 * modelu mají nejvýš tisíciny (74,175 zůstane celé), dopočtené se zaokrouhlí na 0,01 mm. Tolerovaná kóta a drobný rozměr
 * (do 10 mm) se nezaokrouhlují víc než dosud. Hodnota v modelu ani v kótě (body) se nemění, jen její zápis.
 */
export const dimDigits = (value: number, toleranced = false): 2 | 3 => {
  const k = Math.abs(value) * 1000;
  return toleranced || k < 10_000 || Math.abs(k - Math.round(k)) < 0.02 ? 3 : 2;
};
/** nejvyšší chyba zápisu kóty proti modelu [mm] (součet řetězu kót) */
export const dimRounding = (value: number): number => (dimDigits(value) === 2 ? 0.005 : 0.0005);
