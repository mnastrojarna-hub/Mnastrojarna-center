/** Trubkové závity G podle ISO 228-1: vnější průměr a průměr jádra [mm]. Kreslí se značkou, šroubovici nemají. */
export const PIPE_THREADS: Record<string, { major: number; minor: number }> = {
  "G1/8": { major: 9.728, minor: 8.566 }, "G1/4": { major: 13.157, minor: 11.445 }, "G3/8": { major: 16.662, minor: 14.95 },
  "G1/2": { major: 20.955, minor: 18.631 }, "G3/4": { major: 26.441, minor: 24.117 }, G1: { major: 33.249, minor: 30.291 },
};
/** rozměry závitu z označení „G1/4“, „g 1/4“; null = jiné označení */
export const pipeThread = (name: string | undefined | null): { major: number; minor: number } | null => PIPE_THREADS[String(name ?? "").toUpperCase().replace(/\s+/g, "")] ?? null;
