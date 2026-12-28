/**
 * Veřejný klíč příjmu hlášení (HL28-02) – z https://www.mnastrojarna.cz/cad/report/?klic. Zašifrovat jím může kdokoliv, přečíst
 * jen náš server: soukromý klíč si vyrobil sám a nikdy ho neopustí (public/cad/report/klic.php). Klíč serveru se nemění;
 * kdyby o něj přišel, hlášení zašifrovaná starým klíčem už nikdo nepřečte.
 */
export type SealKey = { k: string; spki: string };
export const SEAL_KEY: SealKey | null = {
  k: "c3550a4921dc4f72",
  spki: "MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAr695gw2NfZb6lNSTYEz9c+BrJ3fXFP5JlGZIms22QKWfF0QedTe+hIQ71J4DUGoct7ru2IP6mQrWzGx+ice74Nn0VI9ckQ77IWbWYj0kaYg/z7V0GPGCo8FK+ryZK7lKcf6yORZ8K6Q8Fbc7RriJj/XkEOo2IT0AJMxVXvFfd4rhMVz0ee4pFDKSsMlPNJbaDfJOcKmcz3jnHGMSXBy0WCKXEvsXtqGUxTjvrQneGyKPTmF7hudYr4jQvJcRhxsxGeqWpnrcIrvNfHYY2z51NLnu9l+MfFnBPAqfVW8+xkhMdwyC/YVYYqyu1S56MZpEC7EUk0sRvdwGvkHzT69jBUHJ2Vx5TVi449u7pXmHIPAeA/1fTesRpgIe6zlwAs7jCmI81144mhJngVTE5ysg/OCz79MlhJx8WDilS0Bvg33Fdyww9M2qTedDdsVkPNf5FqMInUbhp7VdCIFgYG2NmQDYka7muE1yN7TWZ0/qHxg27tFK23WndgPoZQvM5D+zAgMBAAE=",
};
