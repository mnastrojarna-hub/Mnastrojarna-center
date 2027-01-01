import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CadSample } from "@/components/cad-sample";
import { IconB } from "@/components/cad/icons-b";
import { Icon } from "@/components/icons";
import { JsonLd } from "@/components/json-ld";
import { CAD_ASSISTANTS } from "@/content/cad-assistants";
import { CAD_LINKS, cadAppHref, cadAssistantsHref, cadDocsHref } from "@/content/cad-links";
import { CAD_OVERVIEW } from "@/content/cad-overview";
import { SITE } from "@/content/site";
import type { Locale } from "@/i18n/config";
import { pageMeta } from "@/lib/seo";

export function cadOverviewMeta(locale: Locale): Metadata {
  const { title, description, socialAlt } = CAD_OVERVIEW[locale];
  const meta = pageMeta({ locale, page: "cadOverview", title, description });
  const image = `${SITE.url}/cad/docs/og.jpg`;
  return {
    ...meta,
    openGraph: { ...meta.openGraph, images: [{ url: image, width: 1200, height: 630, alt: socialAlt }] },
    twitter: { ...meta.twitter, images: [image] },
  };
}

export function CadOverviewView({ locale }: { locale: Locale }) {
  const t = CAD_OVERVIEW[locale];
  const app = cadAppHref(locale);
  const docs = cadDocsHref(locale);
  const agentGuide = locale === "cs" ? CAD_LINKS.agent : `/cad/tahak.${locale}.md`;

  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: t.title,
        description: t.description,
        inLanguage: locale,
        about: { "@type": "WebApplication", name: "Mnástrojárna CAD", url: `${SITE.url}${app}` },
      }} />
      <section className="relative overflow-hidden border-b border-ink-700/10 pb-16 pt-32 md:pb-24 md:pt-40">
        <div className="bg-grid-light absolute inset-0 opacity-60" aria-hidden />
        <div className="container relative grid items-center gap-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-12">
          <div>
            <p className="eyebrow">Mnástrojárna CAD</p>
            <h1 className="h-display mt-5 text-[clamp(2.5rem,5vw,4.75rem)]">
              {t.headline} <span className="mt-1 block text-brand-600">{t.headlineDetail}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-700/75">{t.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={app} prefetch={false} className="btn-primary !bg-brand-600">
                {t.open} <Icon name="arrow" className="h-5 w-5 shrink-0" />
              </Link>
              <Link href={docs} className="btn-ghost">{t.documentation}</Link>
            </div>
          </div>
          <div className="rounded-2xl border border-ink-700/10 bg-white p-2 shadow-[0_30px_70px_-45px_rgba(39,36,37,.55)] sm:p-3">
            <Image
              src="/cad/docs/sestava-ram-formy.webp"
              alt={t.modelAlt}
              width={1600}
              height={950}
              sizes="(min-width: 1440px) 730px, (min-width: 1024px) 57vw, 100vw"
              priority
              className="h-auto w-full rounded-lg"
            />
          </div>
        </div>
      </section>

      <CadSample locale={locale} sample="motor" />

      <CadSample locale={locale} />

      <section className="section border-t border-ink-700/10 container" aria-labelledby="cad-features">
        <h2 id="cad-features" className="h-display text-4xl md:text-5xl">{t.featuresTitle}</h2>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {t.features.map(({ icon, title, text }) => (
            <div key={icon} className="card md:p-8">
              <Icon name={icon} className="h-7 w-7 text-brand-600" />
              <h3 className="mt-5 font-display text-2xl font-bold">{title}</h3>
              <p className="mt-3 leading-relaxed text-ink-700/75">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section border-y border-ink-700/10 bg-steel-100" aria-labelledby="cad-formats">
        <div className="container grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
          <div className="lg:order-2">
            <h2 id="cad-formats" className="h-display text-4xl md:text-5xl">{t.formatsTitle}</h2>
            <dl className="mt-6 divide-y divide-ink-700/10">
              {t.formats.map(({ name, text }) => (
                <div key={name} className="py-4">
                  <dt className="font-mono text-sm font-bold text-brand-600">{name}</dt>
                  <dd className="mt-1 text-[15px] leading-relaxed text-ink-700/75">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Image
            src="/cad/docs/vykres.webp"
            alt={t.drawingAlt}
            width={1600}
            height={950}
            sizes="(min-width: 1440px) 660px, (min-width: 1024px) 53vw, 100vw"
            className="h-auto w-full rounded-xl border border-ink-700/15 shadow-sm"
          />
        </div>
      </section>

      <div className="section container grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <section className="rounded-2xl border border-ink-700/10 bg-white p-6 sm:p-9" aria-labelledby="cad-search">
          <h2 id="cad-search" className="h-display text-3xl md:text-4xl">{t.searchTitle}</h2>
          <form action={`${docs}#docs-search`} method="get" role="search" aria-labelledby="cad-search" className="mt-6">
            <label htmlFor="cad-search-query" className="label">{t.searchLabel}</label>
            <input id="cad-search-query" name="q" type="search" required placeholder={t.searchPlaceholder} className="input placeholder:text-steel-500" />
            <button type="submit" className="btn-primary mt-4 !bg-brand-600">
              {t.searchButton} <Icon name="arrow" className="h-4 w-4 shrink-0" />
            </button>
          </form>
          <Link href={cadAssistantsHref(locale)} className="mr-6 mt-5 inline-flex items-center gap-2 text-sm font-medium text-ink-700 underline decoration-ink-700/35 underline-offset-4 hover:text-brand-600">
            <IconB name="assistant" className="h-6 w-6 shrink-0" /> {CAD_ASSISTANTS[locale].headline}
          </Link>
          <a href={agentGuide} className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-ink-700 underline decoration-ink-700/35 underline-offset-4 hover:text-brand-600">
            <Icon name="book" className="h-4 w-4 shrink-0" /> {t.agentGuide}
          </a>
        </section>
        <section aria-labelledby="cad-faq">
          <h2 id="cad-faq" className="h-display text-3xl md:text-4xl">{t.faqTitle}</h2>
          <div className="mt-5 divide-y divide-ink-700/10 border-y border-ink-700/10">
            {t.faq.map(({ q, a }) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer items-start justify-between gap-4 font-medium marker:content-none [&::-webkit-details-marker]:hidden">
                  {q}
                  <span className="shrink-0 text-brand-600 transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-3 leading-relaxed text-ink-700/75">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
