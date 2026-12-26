"use client";
/** Stránka „MNCAD pro AI asistenty“ (PL26-08): verze a adresa balíku z nasazeného /cad/cli/latest.json, příkaz s tlačítkem Kopírovat. */
import { useEffect, useRef, useState } from "react";
import { LATEST_URL, NPX_FALLBACK } from "@/content/cad-assistants";
import { SITE } from "@/content/site";

type Latest = { version: string; tgz: string; date?: string };
let once: Promise<Latest | null> | undefined;
const read = () =>
  (once ??= fetch(LATEST_URL, { cache: "no-cache" })
    .then(async (r) => {
      if (!r.ok) return null;
      const j = (await r.json()) as Partial<Latest>;
      // jen tvar, který vyrábí scripts/cad-cli-build.mjs – cizí obsah se do příkazu nedostane
      if (!/^\d+\.\d+\.\d+-[0-9a-f]{8}$/.test(j.version ?? "") || !/^[\w./-]+\.tgz$/.test(j.tgz ?? "") || j.tgz!.includes("..")) return null;
      const t = Date.parse(r.headers.get("last-modified") ?? "");
      return { version: j.version!, tgz: j.tgz!, date: Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined };
    })
    .catch(() => null));

function useLatest() {
  const [v, set] = useState<Latest | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    void read().then((x) => on && set(x));
    return () => void (on = false);
  }, []);
  return v;
}

export function LatestVersion({ loading, failed, built, locale }: { loading: string; failed: string; built: string; locale: string }) {
  const v = useLatest();
  return (
    <span data-latest-version={v?.version ?? (v === null ? "failed" : "")} aria-live="polite">
      {v ? (
        <>
          <strong className="font-mono">{v.version}</strong>
          {v.date && ` · ${built} ${new Date(`${v.date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale)}`}
        </>
      ) : v === null ? (
        failed
      ) : (
        loading
      )}
    </span>
  );
}

export function CopyCommand({ text, t, plain }: { text: string; t: { copy: string; copied: string; copyFailed: string; copyAria: string }; plain?: boolean }) {
  const v = useLatest();
  const [state, setState] = useState<"" | "ok" | "fail">("");
  const code = useRef<HTMLElement>(null);
  const cmd = text.replace("{mncad}", v ? `npx -y ${SITE.url}/cad/cli/${v.tgz}` : NPX_FALLBACK);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cmd);
      setState("ok");
    } catch {
      // schránka zakázaná prohlížečem: text se označí, stačí Ctrl+C
      if (code.current) getSelection()?.selectAllChildren(code.current);
      setState("fail");
    }
    setTimeout(() => setState(""), 4000);
  };
  return (
    <div className="mt-2 flex items-stretch overflow-hidden max-sm:flex-col rounded-lg border border-ink-700/20 bg-ink-700 text-white">
      <code ref={code} data-command className={`min-w-0 flex-1 self-center whitespace-pre-wrap px-4 py-3 text-[13.5px] leading-relaxed ${plain ? "font-sans text-[15px]" : "font-mono [overflow-wrap:anywhere]"}`}>
        {cmd}
      </code>
      <button type="button" onClick={() => void copy()} aria-label={`${t.copyAria}: ${cmd}`} className="min-h-[44px] min-w-[104px] shrink-0 border-white/20 max-sm:border-t sm:border-l px-3 text-[13px] font-bold hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white">
        <span role="status">{state === "ok" ? t.copied : state === "fail" ? t.copyFailed : t.copy}</span>
      </button>
    </div>
  );
}
