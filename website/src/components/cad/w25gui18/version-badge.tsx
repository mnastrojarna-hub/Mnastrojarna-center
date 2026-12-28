"use client";

/**
 * Kolo 18 (gui, VERZE): verze MNCADu v patičce GUI + stav „nasazeno X / tato stránka Y“ (načte /cad/cli/latest.json bez
 * mezipaměti). Rozdíl verzí = červené upozornění v patičce. Klik ukáže podrobnosti (totéž jako Nápověda → O aplikaci).
 */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { MNCAD_VERSION, npmLine, npmState, parseLatestVersion, parseNpmPackage, type NpmVersion, versionLines, versionState } from "@/cad/w25gui18/app-version";
import { quiet } from "@/cad/w28hlaseni/quiet";

type Deployed = { version: string | null; built?: string | null; error: string | null; done: boolean };
let cache: Promise<Deployed> | null = null;
let last: Deployed = { version: null, error: null, done: false };

/** nasazená verze (jeden dotaz na stránku) */
export function loadDeployedVersion(): Promise<Deployed> {
  if (!cache) {
    cache = fetch(`/cad/cli/latest.json?t=${Date.now()}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return { version: null, error: `HTTP ${r.status}`, done: true };
        const j = (await r.json()) as { built?: unknown };
        const v = parseLatestVersion(j);
        return v ? { version: v, built: typeof j.built === "string" ? j.built : null, error: null, done: true } : { version: null, error: tr("neplatný latest.json"), done: true };
      })
      .catch((e: unknown) => ({ version: null, error: e instanceof Error ? e.message : String(e), done: true }))
      .then((d) => (last = d));
  }
  return cache;
}

let npm: Promise<NpmVersion | null> | null = null;
/** verze na npm (vlna 26, M26-02) – ptá se, až když si člověk verzi otevře; nejdéle 4 s */
export function loadNpmVersion(): Promise<NpmVersion | null> {
  npm ??= fetch("https://registry.npmjs.org/mncad", { signal: AbortSignal.timeout(4000), credentials: "omit", referrerPolicy: "no-referrer" })
    .then(async (r) => (r.ok ? parseNpmPackage(await r.json()) : null))
    .catch((bug0) => quiet(bug0, "version-badge.loadNpmVersion", null))
    .then((v) => {
      if (!v) npm = null; // příště zkusit znovu
      return v;
    });
  return npm;
}

/** text pro Nápověda → O aplikaci */
export async function aboutVersionText(): Promise<string> {
  const [d, n] = await Promise.all([loadDeployedVersion(), loadNpmVersion()]);
  return [...versionLines(MNCAD_VERSION, d.version, d.error), npmLine(n, d.version, d.built ?? null)].join("\n");
}

export function useDeployedVersion(): Deployed {
  const [d, setD] = useState<Deployed>(last);
  useEffect(() => {
    let alive = true;
    void loadDeployedVersion().then((x) => alive && setD(x));
    return () => {
      alive = false;
    };
  }, []);
  return d;
}

export function VersionBadge() {
  const d = useDeployedVersion();
  const [open, setOpen] = useState(false);
  const [n, setN] = useState<NpmVersion | null | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void loadNpmVersion().then((v) => alive && setN(v));
    return () => {
      alive = false;
    };
  }, [open]);
  const st = versionState(MNCAD_VERSION, d.version);
  const lines = versionLines(MNCAD_VERSION, d.version, d.error);
  if (n !== undefined) lines.push(npmLine(n, d.version, d.built ?? null));
  return (
    <span className="relative ml-auto inline-flex shrink-0 items-center">
      <button
        type="button"
        data-mncad-version={MNCAD_VERSION}
        data-mncad-deployed={d.version ?? ""}
        data-version-state={st}
        title={lines.join("\n")}
        onClick={() => setOpen((v) => !v)}
        className={st === "differs" ? "rounded bg-[#fde3e1] px-1.5 text-[11.5px] tabular-nums font-semibold text-[#b3261e]" : "rounded px-1 text-[11.5px] tabular-nums text-[#5b6776] hover:bg-[#eef2f6]"}
      >
        {st === "differs" ? tr("⚠ jiná verze webu: nasazeno {0} / stránka {1}", d.version!, MNCAD_VERSION) : `MNCAD ${MNCAD_VERSION}`}
      </button>
      {open && (
        <span data-version-info data-npm-state={npmState(n ?? null, d.version, d.built ?? null)} role="dialog" className="cad-okno-telo cad-male absolute bottom-6 right-0 z-50 w-[min(320px,90vw)] whitespace-pre-line rounded-md border border-[#cfd6de] bg-white p-2 text-[11px] leading-snug text-[#33404d] shadow-xl">
          {lines.join("\n")}
        </span>
      )}
    </span>
  );
}
