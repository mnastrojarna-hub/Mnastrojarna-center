/** Vzdálený MCP server MNCADu: část stránky pro asistenty a stránka podmínek (vlna 27, PL26-08) */
import type { Metadata } from "next";
import Link from "next/link";
import { IconB } from "@/components/cad/icons-b";
import { CopyCommand } from "@/components/latest-command";
import { RemoteStatus } from "@/components/remote-status";
import { CAD_ASSISTANTS } from "@/content/cad-assistants";
import { CAD_REMOTE, REMOTE_URL } from "@/content/cad-remote";
import { href, type Locale } from "@/i18n/config";
import { pageMeta } from "@/lib/seo";

export function CadRemoteSection({ locale }: { locale: Locale }) {
  const t = CAD_REMOTE[locale];
  const copy = CAD_ASSISTANTS[locale];
  return (
    <section className="section border-b border-ink-700/10" aria-labelledby="remote">
      <div className="container">
        <h2 id="remote" className="h-display text-4xl md:text-5xl">{t.title}</h2>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink-700/80">{t.text}</p>
        <div className="mt-6 max-w-2xl" data-remote-url>
          <strong className="text-[15px]">{t.addressLabel}</strong>
          <CopyCommand text={REMOTE_URL} t={copy} />
          <RemoteStatus t={t} />
        </div>
        <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-2">
          {t.hosts.map((h) => (
            <article key={h.id} data-remote-host={h.id} className="min-w-0">
              <h3 className="flex items-center gap-3 font-display text-2xl font-bold">
                <IconB name={h.icon} className="h-10 w-10 shrink-0" /> {h.name}
              </h3>
              <ol className="mt-3 list-decimal space-y-3 pl-5">
                {h.steps.map((s) => (
                  <li key={s.text} className="leading-relaxed">
                    {s.text}
                    {s.cmd && <CopyCommand text={s.cmd.replace("{url}", REMOTE_URL)} t={copy} />}
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
        <p className="mt-8 max-w-2xl text-[14.5px] leading-relaxed text-ink-700/80">{t.untested}</p>
        <h3 className="mt-12 font-display text-2xl font-bold">{t.compareTitle}</h3>
        <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label={t.compareTitle}>
          <table className="w-full min-w-[560px] border-collapse text-left text-[15px]">
            <thead>
              <tr>
                {t.compareHead.map((x, i) => (
                  <th key={i} scope="col" className="border-b-2 border-ink-700/30 py-2 pr-6 font-bold">{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.compare.map(([a, b, c]) => (
                <tr key={a} className="border-b border-ink-700/15 align-top">
                  <th scope="row" className="py-2.5 pr-6 font-semibold">{a}</th>
                  <td className="py-2.5 pr-6">{b}</td>
                  <td className="py-2.5 pr-6">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Link href={href(locale, "cadAssistantsTerms")} className="mt-6 inline-flex min-h-[44px] items-center font-medium underline decoration-ink-700/35 underline-offset-4 hover:text-brand-600">
          {t.termsLink}
        </Link>
      </div>
    </section>
  );
}

export function cadRemoteTermsMeta(locale: Locale): Metadata {
  const { title, description } = CAD_REMOTE[locale].terms;
  return pageMeta({ locale, page: "cadAssistantsTerms", title, description });
}

export function CadRemoteTermsView({ locale }: { locale: Locale }) {
  const t = CAD_REMOTE[locale].terms;
  return (
    <section className="pb-24 pt-36 md:pt-44">
      <div className="container max-w-3xl">
        <h1 className="h-display text-[clamp(2.2rem,5vw,3.6rem)]">{t.title}</h1>
        <p className="mt-6 text-lg leading-relaxed text-ink-700/80">{t.intro}</p>
        <div className="mt-10 space-y-8 leading-relaxed text-ink-700/80">
          {t.sections.map((s) => (
            <div key={s.h}>
              <h2 className="mb-2 font-display text-2xl font-bold text-ink-700">{s.h}</h2>
              <p>{s.p}</p>
            </div>
          ))}
        </div>
        <Link href={href(locale, "cadAssistants")} className="mt-10 inline-flex min-h-[44px] items-center font-medium underline decoration-ink-700/35 underline-offset-4 hover:text-brand-600">
          {CAD_ASSISTANTS[locale].headline}
        </Link>
      </div>
    </section>
  );
}
