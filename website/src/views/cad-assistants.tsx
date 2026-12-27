import type { Metadata } from "next";
import Link from "next/link";
import { encodeQr, qrSvg } from "@/cad/qr";
import { IconB } from "@/components/cad/icons-b";
import { Icon } from "@/components/icons";
import { JsonLd } from "@/components/json-ld";
import { CopyCommand, LatestVersion } from "@/components/latest-command";
import { CAD_ASSISTANTS } from "@/content/cad-assistants";
import { cadAppHref, cadDocsHref } from "@/content/cad-links";
import { CadRemoteSection } from "@/views/cad-remote";
import { SITE } from "@/content/site";
import { href, type Locale } from "@/i18n/config";
import { pageMeta } from "@/lib/seo";

export function cadAssistantsMeta(locale: Locale): Metadata {
  const { title, description } = CAD_ASSISTANTS[locale];
  return pageMeta({ locale, page: "cadAssistants", title, description });
}

const MCP_JSON = '{ "mcpServers": { "mncad": { "command": "npx", "args": ["-y", "mncad", "mcp"] } } }';

export function CadAssistantsView({ locale }: { locale: Locale }) {
  const t = CAD_ASSISTANTS[locale];
  const url = `${SITE.url}${href(locale, "cadAssistants")}`;
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "TechArticle", headline: t.title, description: t.description, inLanguage: locale, url }} />
      <section className="border-b border-ink-700/10 pb-14 pt-36 md:pb-16 md:pt-44">
        <div className="container grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h1 className="h-display text-[clamp(2.4rem,5vw,4.5rem)]">{t.headline}</h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-700/80">{t.intro}</p>
            <p className="mt-6 text-[15px] text-ink-700/80">
              {t.version}: <LatestVersion loading={t.versionLoading} failed={t.versionFailed} built={t.built} locale={locale} />
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={cadAppHref(locale)} prefetch={false} className="btn-primary !bg-brand-600">
                {t.app} <Icon name="arrow" className="h-5 w-5 shrink-0" />
              </Link>
            </div>
          </div>
          <figure className="flex max-w-[340px] items-center gap-4 rounded-xl border border-ink-700/15 bg-white p-4">
            <div role="img" aria-label={`QR: ${url}`} data-page-qr={url} className="shrink-0 [&_svg]:h-[132px] [&_svg]:w-[132px]" dangerouslySetInnerHTML={{ __html: qrSvg(encodeQr(url, "M")) }} />
            <figcaption className="text-[14px] leading-snug text-ink-700/80">
              <strong className="mb-1 block text-[15px] text-ink-700">{t.qrTitle}</strong>
              {t.qrText}
            </figcaption>
          </figure>
        </div>
      </section>

      <CadRemoteSection locale={locale} />

      <section className="section container" aria-labelledby="assistants">
        <div className="grid gap-10 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-14">
          <aside>
            <h2 className="font-display text-2xl font-bold">{t.needTitle}</h2>
            <ul className="mt-4 list-disc space-y-3 pl-5 text-[15px] leading-relaxed text-ink-700/80">
              {t.needs.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </aside>
          <div className="min-w-0">
            <h2 id="assistants" className="h-display text-4xl md:text-5xl">{t.assistantsTitle}</h2>
            <div className="mt-8 divide-y divide-ink-700/15 border-y border-ink-700/15">
              {t.assistants.map((a) => (
                <article key={a.id} id={a.id} data-assistant={a.id} className="scroll-mt-28 py-8">
                  <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <IconB name={a.icon} className="h-12 w-12 shrink-0" />
                    <h3 className="font-display text-3xl font-bold">{a.name}</h3>
                    <span data-tested={a.tested} className={`rounded-md border px-2.5 py-1 text-[13px] font-semibold ${a.tested === "install" ? "border-[#1d6b3a]/40 bg-[#e9f6ee] text-[#17572f]" : "border-[#8a5a00]/40 bg-[#fdf4e1] text-[#6b4600]"}`}>
                      {t.tested[a.tested]}
                    </span>
                  </header>
                  <p className="mt-3 leading-relaxed text-ink-700/80">{a.intro}</p>
                  <ol className="mt-5 list-decimal space-y-5 pl-5">
                    {a.steps.map((s) => (
                      <li key={s.text} className="leading-relaxed">
                        {s.text}
                        {s.cmd && <CopyCommand text={s.cmd} t={t} />}
                        {s.download && (
                          <a href={s.download} download className="btn-ghost mt-3 flex w-fit items-center gap-2">
                            <Icon name="download" className="h-5 w-5 shrink-0" /> mncad.mcpb
                          </a>
                        )}
                      </li>
                    ))}
                  </ol>
                  {a.note && <p className="mt-5 text-[14.5px] leading-relaxed text-ink-700/80">{a.note}</p>}
                </article>
              ))}
            </div>
            <div className="mt-10 grid gap-10">
              <div>
                <h3 className="font-display text-2xl font-bold">{t.otherTitle}</h3>
                <p className="mt-2 leading-relaxed text-ink-700/80">{t.otherText}</p>
                <CopyCommand text={MCP_JSON} t={t} />
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold">{t.shortTitle}</h3>
                <p className="mt-2 leading-relaxed text-ink-700/80">{t.shortText}</p>
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold">{t.firstTitle}</h3>
                <p className="mt-2 leading-relaxed text-ink-700/80">{t.firstText}</p>
                <CopyCommand text={t.prompt} t={t} plain />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section border-t border-ink-700/10 bg-steel-100" aria-labelledby="cheat">
        <div className="container">
          <h2 id="cheat" className="h-display text-4xl md:text-5xl">{t.cheatTitle}</h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-ink-700/80">{t.cheatText}</p>
          <ul data-cheat className="mt-8 grid gap-px overflow-hidden rounded-xl border border-ink-700/15 bg-ink-700/15 sm:grid-cols-2 lg:grid-cols-3">
            {t.cheat.map((c) => (
              <li key={c.cmd} className="flex items-center gap-4 bg-white p-4">
                <IconB name={c.icon} className="h-12 w-12 shrink-0" />
                <span className="min-w-0">
                  <strong className="block">{c.name}</strong>
                  <code className="break-words font-mono text-[13px] text-ink-700/80">{c.cmd}</code>
                </span>
              </li>
            ))}
          </ul>
          <h2 className="mt-14 font-display text-2xl font-bold">{t.linksTitle}</h2>
          <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
            {[...t.links, { icon: "web", label: locale === "cs" ? "Návod a dokumentace MNCADu" : locale === "en" ? "MNCAD documentation" : "MNCAD-Dokumentation", href: cadDocsHref(locale) }].map((l) => (
              <li key={l.href}>
                <a href={l.href} className="flex min-h-[56px] items-center gap-3 font-medium underline decoration-ink-700/35 underline-offset-4 hover:text-brand-600">
                  <IconB name={l.icon} className="h-9 w-9 shrink-0" /> {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
