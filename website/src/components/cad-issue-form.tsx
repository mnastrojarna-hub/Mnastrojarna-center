"use client";

import "@/components/cad/w28jmeno/old-keys";
import { getLang, loadLang, setLang } from "@/cad/i18n";
import { MCAD_VERSION } from "@/cad/w25gui18/app-version";
import { issueNumber } from "@/cad/w26gui/num-lists"; // M26-04: číselná pole i vzorcem
import { useEffect, useRef, useState, type FormEvent } from "react";
import { redactSecrets } from "@/cad/w25mask17/redact-secrets";
import { CAD_ISSUE_LIMITS, parseCadIssue, submitCadIssue, type CadIssueReport, type CadIssueRequest } from "@/cad/issue-report";
import { cadAppHref } from "@/content/cad-links";
import type { Locale } from "@/i18n/config";

const STORAGE_PREFIX = "mcad.pending-issue-report:";
const languages = { cs: "Čeština", en: "English", de: "Deutsch" } as const;
const docs = { cs: "/cad/rezim-pro-agenty.md", en: "/cad/rezim-pro-agenty.en.md", de: "/cad/rezim-pro-agenty.de.md" };

const copy = {
  cs: {
    title: "Nahlásit problém v CADu",
    back: "Zpět do CADu",
    language: "Jazyk formuláře",
    guide: "Přísný režim a postup hlášení",
    privacy: "Popište případ bez výkresů, zákaznických údajů, přístupových údajů a soukromých odkazů.",
    kind: "Druh problému",
    kinds: { bug: "Chyba", blocker: "Překážka znemožňující pokračovat", friction: "Potíž při práci" },
    version: "Verze CADu (nepovinné)",
    operation: "Co jste v CADu provedli",
    expected: "Jaký výsledek jste očekávali",
    actual: "Co se skutečně stalo",
    code: "Kód chyby (nepovinné)",
    step: "Číslo řádku nebo kroku (nepovinné)",
    duration_ms: "Doba operace v ms (nepovinné)",
    submit: "Odeslat hlášení",
    resend: "Zkusit odeslat znovu",
    download: "Stáhnout JSON",
    restart: "Nové hlášení",
    pending: "Uložená hlášení k opakování",
    select: "Vyberte hlášení",
    sending: "Odesílám hlášení…",
    confirmed: "Hlášení bylo přijato. ID hlášení",
    saved: "Hlášení je uložené v tomto prohlížeči. Odeslání můžete zopakovat se stejným ID.",
    failed: "Přijetí hlášení se nepodařilo potvrdit.",
    saveJson: "Před zavřením stránky si stáhněte JSON.",
    leave: "Hlášení je jen v této kartě. Chcete přesto přejít na jiné hlášení?",
    invalid: "Zkontrolujte požadované údaje, délku textu a čísla. Odstraňte přístupové údaje a soukromé odkazy.",
  },
  en: {
    title: "Report a CAD issue",
    back: "Back to CAD",
    language: "Form language",
    guide: "Strict mode and reporting guide",
    privacy: "Describe the issue without drawings, customer data, credentials or private links.",
    kind: "Issue type",
    kinds: { bug: "Bug", blocker: "Blocker", friction: "Difficulty using CAD" },
    version: "CAD version (optional)",
    operation: "What did you do in CAD?",
    expected: "What did you expect to happen?",
    actual: "What actually happened?",
    code: "Error code (optional)",
    step: "Line or step number (optional)",
    duration_ms: "Operation duration in ms (optional)",
    submit: "Send report",
    resend: "Retry sending",
    download: "Download JSON",
    restart: "New report",
    pending: "Saved reports awaiting retry",
    select: "Choose a report",
    sending: "Sending report…",
    confirmed: "Report received. Report ID",
    saved: "The report is saved in this browser. You can retry with the same ID.",
    failed: "Receipt of the report could not be confirmed.",
    saveJson: "Download the JSON before closing this page.",
    leave: "The report is only available in this tab. Switch reports anyway?",
    invalid: "Check the required fields, text lengths and numbers. Remove credentials and private links.",
  },
  de: {
    title: "Ein CAD-Problem melden",
    back: "Zurück zum CAD",
    language: "Sprache des Formulars",
    guide: "Strenger Modus und Anleitung zum Melden",
    privacy: "Beschreiben Sie das Problem ohne Zeichnungen, Kundendaten, Zugangsdaten oder private Links.",
    kind: "Art des Problems",
    kinds: { bug: "Fehler", blocker: "Blockierendes Problem", friction: "Schwierigkeit bei der Bedienung" },
    version: "CAD-Version (optional)",
    operation: "Was haben Sie im CAD getan?",
    expected: "Welches Ergebnis haben Sie erwartet?",
    actual: "Was ist tatsächlich passiert?",
    code: "Fehlercode (optional)",
    step: "Zeilen- oder Schrittnummer (optional)",
    duration_ms: "Dauer des Vorgangs in ms (optional)",
    submit: "Meldung senden",
    resend: "Erneut versuchen",
    download: "JSON herunterladen",
    restart: "Neue Meldung",
    pending: "Gespeicherte Meldungen zum erneuten Senden",
    select: "Meldung auswählen",
    sending: "Meldung wird gesendet…",
    confirmed: "Meldung eingegangen. Meldungs-ID",
    saved: "Die Meldung ist in diesem Browser gespeichert. Sie können sie mit derselben ID erneut senden.",
    failed: "Der Eingang der Meldung konnte nicht bestätigt werden.",
    saveJson: "Laden Sie die JSON-Datei vor dem Schließen dieser Seite herunter.",
    leave: "Die Meldung ist nur in diesem Tab verfügbar. Trotzdem zu einer anderen Meldung wechseln?",
    invalid: "Prüfen Sie Pflichtfelder, Textlängen und Zahlen. Entfernen Sie Zugangsdaten und private Links.",
  },
} as const;

const kinds = ["bug", "blocker", "friction"] as const;
const textFields = ["version", "operation", "expected", "actual", "code"] as const;
const numberFields = ["step", "duration_ms"] as const;
type Fields = Pick<CadIssueReport, "kind"> & Record<(typeof textFields)[number] | (typeof numberFields)[number], string>;
// kolo 18 gui: verze MCADu této stránky předvyplněná (hlášení nesou version; uživatel ji může přepsat)
const empty: Fields = { kind: "bug", version: MCAD_VERSION, operation: "", expected: "", actual: "", code: "", step: "", duration_ms: "" };

type Delivery =
  | { state: "sending" | "pending" | "failed"; request: CadIssueRequest }
  | { state: "received"; request: CadIssueRequest; id: string };

function readPending(): CadIssueRequest[] {
  const requests: { request: CadIssueRequest; savedAt: number }[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(STORAGE_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const { savedAt, request } = JSON.parse(raw);
        const parsed = parseCadIssue(request);
        if (parsed.p_report.source === "browser" && key === STORAGE_PREFIX + parsed.p_request_id) {
          requests.push({ request: parsed, savedAt: Number.isFinite(savedAt) ? savedAt : 0 });
        }
      } catch {
        // A damaged entry does not prevent other pending reports from being recovered.
      }
    }
  } catch {
    // The form still supports downloads when browser storage is restricted.
  }
  return requests.sort((a, b) => b.savedAt - a.savedAt).map(({ request }) => request);
}

function savePending(request: CadIssueRequest) {
  try {
    localStorage.setItem(STORAGE_PREFIX + request.p_request_id, JSON.stringify({ request, savedAt: Date.now() }));
  } catch {
    // The displayed report and its downloadable JSON remain available in this tab.
  }
}

function clearPending(request: CadIssueRequest) {
  try {
    localStorage.removeItem(STORAGE_PREFIX + request.p_request_id);
  } catch {
    // The request can still be retried by ID when browser storage is restricted.
  }
}

function reportFields({ kind, version, operation, expected, actual, code, step, duration_ms }: CadIssueReport): Fields {
  return { kind, version, operation, expected, actual, code: code ?? "", step: step?.toString() ?? "", duration_ms: duration_ms?.toString() ?? "" };
}

export function CadIssueForm() {
  const [locale, setLocale] = useState<Locale>("cs");
  const [ready, setReady] = useState(false);
  const [fields, setFields] = useState<Fields>(empty);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [pending, setPending] = useState<CadIssueRequest[]>([]);
  const [invalid, setInvalid] = useState(false);
  const [numberErrors, setNumberErrors] = useState<Partial<Record<(typeof numberFields)[number], string>>>({});
  const requestId = useRef<string | null>(null);
  const sending = useRef(false);
  const t = copy[locale];
  const active = delivery ? reportFields(delivery.request.p_report) : fields;
  const persisted = pending.some((request) => request.p_request_id === delivery?.request.p_request_id);

  useEffect(() => {
    const lang = new URLSearchParams(location.search).get("lang");
    if (lang === "en" || lang === "de") setLocale(lang);
    const saved = readPending();
    setPending(saved);
    if (saved.length) setDelivery({ state: "pending", request: saved[0] });
    setReady(true);
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) setPending(readPending());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => void loadLang(locale), [locale]); // hlášky číselných polí v jazyce formuláře

  function chooseLanguage(lang: Locale) {
    const address = new URL(location.href);
    address.searchParams.set("lang", lang);
    history.replaceState(null, "", address);
    setLocale(lang);
  }

  function chooseReport(id: string) {
    if (delivery && delivery.state !== "received" && !persisted && !window.confirm(t.leave)) return;
    const request = pending.find((entry) => entry.p_request_id === id);
    setDelivery(request ? { state: "pending", request } : null);
    setInvalid(false);
  }

  function change<K extends keyof Fields>(key: K, value: Fields[K]) {
    setFields((current) => ({ ...current, [key]: value }));
    requestId.current = null;
    setInvalid(false);
  }

  /** číselné pole: číslo i vzorec → celé číslo v mezích; hláška v jazyce formuláře. Prázdné pole = nevyplněno. */
  function numberOf(field: (typeof numberFields)[number], text: string) {
    if (!text.trim()) return null;
    const lang = getLang();
    setLang(locale);
    try {
      return issueNumber(text, field === "step" ? 1 : 0, CAD_ISSUE_LIMITS[field]);
    } finally {
      setLang(lang);
    }
  }
  /** Enter / opuštění číselného pole: vzorec se nahradí výsledkem; chybný vzorec zůstane v poli s hláškou. true = pole platné */
  function commitNumber(field: (typeof numberFields)[number], text: string): boolean {
    if (delivery) return true;
    const r = numberOf(field, text);
    setNumberErrors((current) => ({ ...current, [field]: r && !r.ok ? r.error : undefined }));
    if (r?.ok && String(r.value) !== text) setFields((current) => ({ ...current, [field]: String(r.value) }));
    return !r || r.ok;
  }

  function prepareRequest(): CadIssueRequest | null {
    if (delivery) return delivery.request;
    // číselná pole se vyhodnotí před odesláním (vzorec bez opuštění pole); chyba u pole odeslání zastaví
    const numbers = { step: numberOf("step", fields.step), duration_ms: numberOf("duration_ms", fields.duration_ms) };
    if (![commitNumber("step", fields.step), commitNumber("duration_ms", fields.duration_ms)].every(Boolean)) return null;
    try {
      const { kind, version, operation, expected, actual, code } = fields;
      const step = numbers.step?.ok ? String(numbers.step.value) : "";
      const duration_ms = numbers.duration_ms?.ok ? String(numbers.duration_ms.value) : "";
      requestId.current ??= crypto.randomUUID();
      const keep = { keepFragments: true };
      const request = parseCadIssue({
        p_request_id: requestId.current,
        p_report: {
          // kolo 17b (mask, rozhodnutí majitele): text beze změny, jen tajemství a kontakty (stejné jádro jako hlášení agenta);
          // soukromý odkaz s # nechá, aby ho kontrola parseCadIssue odmítla a člověk ho viděl a smazal
          source: "browser", kind, version: version.trim() || "unknown", operation: redactSecrets(operation, keep), expected: redactSecrets(expected, keep), actual: redactSecrets(actual, keep),
          ...(code.trim() ? { code } : {}),
          ...(step !== "" ? { step: Number(step) } : {}),
          ...(duration_ms !== "" ? { duration_ms: Number(duration_ms) } : {}),
        },
      });
      setInvalid(false);
      return request;
    } catch {
      setInvalid(true);
      return null;
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || delivery?.state === "received") return;
    const request = prepareRequest();
    if (!request) return;

    sending.current = true;
    if (!delivery) {
      requestId.current = null;
      setFields(empty);
    }
    savePending(request);
    setPending(readPending());
    setDelivery({ state: "sending", request });
    try {
      const { id } = await submitCadIssue(request);
      clearPending(request);
      setPending(readPending());
      setDelivery({ state: "received", request, id });
    } catch {
      setDelivery({ state: "failed", request });
    } finally {
      sending.current = false;
    }
  }

  function download() {
    const request = prepareRequest();
    if (!request) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(request, null, 2) + "\n"], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `mcad-report-${request.p_request_id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  return (
    <main id="obsah" lang={locale} className="min-h-screen bg-steel-100 px-5 py-8 text-ink-700 md:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <a href={cadAppHref(locale)} className="font-medium text-brand-600 underline underline-offset-4">{t.back}</a>
          <nav aria-label={t.language} className="flex flex-wrap gap-3 text-sm">
            {(Object.keys(languages) as Locale[]).map((lang) => (
              <button key={lang} type="button" onClick={() => chooseLanguage(lang)} lang={lang} aria-pressed={lang === locale} className="underline underline-offset-4 aria-pressed:font-bold">{languages[lang]}</button>
            ))}
          </nav>
        </div>
        <h1 className="mt-8 font-display text-4xl font-bold md:text-5xl">{t.title}</h1>
        <p className="mt-3 text-ink-700/80">{t.privacy}</p>
        <a href={docs[locale]} className="mt-3 inline-block font-medium text-brand-600 underline underline-offset-4">{t.guide}</a>
        <form onSubmit={send} className="card mt-6 space-y-5">
          {pending.length > 0 && (
            <label className="block">
              <span className="label">{t.pending}</span>
              <select className="input" value={persisted ? delivery?.request.p_request_id : ""} disabled={delivery?.state === "sending"} onChange={(event) => chooseReport(event.target.value)}>
                <option value="">{t.select}</option>
                {pending.map((request) => (
                  <option key={request.p_request_id} value={request.p_request_id}>
                    {request.p_report.operation.slice(0, 80)} ({request.p_request_id.slice(0, 8)})
                  </option>
                ))}
              </select>
            </label>
          )}
          <fieldset disabled={!ready || delivery !== null} className="space-y-4">
            <label className="block">
              <span className="label">{t.kind}</span>
              <select className="input" name="kind" value={active.kind} onChange={(event) => change("kind", event.target.value as Fields["kind"])}>
                {kinds.map((kind) => <option key={kind} value={kind}>{t.kinds[kind]}</option>)}
              </select>
            </label>
            {textFields.map((field) => (
              <label key={field} className="block">
                <span className="label">{t[field]}</span>
                {field === "expected" || field === "actual" ? (
                  <textarea className="input min-h-24" name={field} required maxLength={CAD_ISSUE_LIMITS[field]} value={active[field]} onChange={(event) => change(field, event.target.value)} />
                ) : (
                  <input className="input" name={field} required={field === "operation"} maxLength={CAD_ISSUE_LIMITS[field]} value={active[field]} onChange={(event) => change(field, event.target.value)} />
                )}
              </label>
            ))}
            <div className="grid gap-4 sm:grid-cols-2">
              {numberFields.map((field) => (
                <label key={field} className="block">
                  <span className="label">{t[field]}</span>
                  {/* M26-04: číslo i vzorec (15-5, 2*60*1000) – po Enter / opuštění pole se vyhodnotí; chyba = hláška u pole, zadání zůstane */}
                  <input
                    className="input"
                    name={field}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    data-issue-number={field}
                    aria-invalid={numberErrors[field] ? true : undefined}
                    value={active[field]}
                    onChange={(event) => {
                      change(field, event.target.value);
                      setNumberErrors((current) => ({ ...current, [field]: undefined }));
                    }}
                    onBlur={(event) => commitNumber(field, event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault(); // Enter v číselném poli vyhodnotí vzorec, formulář neodešle
                      commitNumber(field, event.currentTarget.value);
                    }}
                  />
                  {numberErrors[field] && <span role="alert" data-issue-number-error={field} className="mt-1 block text-sm font-medium text-brand-600">{numberErrors[field]}</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-2">
            {invalid && <p role="alert" className="font-medium text-brand-600">{t.invalid}</p>}
            <div role="status" aria-live="polite">
              {delivery?.state === "sending" && <p>{t.sending}</p>}
              {delivery?.state === "failed" && <p className="font-medium text-brand-600">{t.failed}</p>}
              {(delivery?.state === "pending" || delivery?.state === "failed") && <p>{persisted ? t.saved : t.saveJson}</p>}
              {delivery?.state === "received" && <p>{t.confirmed} <code className="break-all font-mono">{delivery.id}</code></p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {delivery?.state !== "received" && (
              <button type="submit" disabled={!ready || delivery?.state === "sending"} className="btn-primary bg-brand-600 disabled:opacity-60">
                {delivery ? t.resend : t.submit}
              </button>
            )}
            <button type="button" onClick={download} disabled={!ready} className="btn-ghost">{t.download}</button>
            {delivery && delivery.state !== "sending" && (
              <button type="button" onClick={() => chooseReport("")} className="btn-ghost">{t.restart}</button>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
