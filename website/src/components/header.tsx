"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CAD_LINKS, cadAppHref, cadDocsHref, isCadAppPath } from "@/content/cad-links";
import type { Dict } from "@/content/cs";
import { LOCALES, LOCALE_META, alternates, href, resolvePath, type Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";
import { Logo } from "./logo";

/** Přepínač jazyků — vede na stejnou stránku v jiném jazyce (lokalizované adresy). */
function LangSwitch({ locale, label, className }: { locale: Locale; label: string; className?: string }) {
  const pathname = usePathname() || "/";
  const r = resolvePath(pathname);
  const alt = r ? alternates(r.key, r.serviceId ?? r.caseId) : alternates("home");
  return (
    <div className={cn("flex items-center rounded-full border border-ink-700/10 bg-white p-0.5", className)} role="navigation" aria-label={label}>
      {LOCALES.map((l) => (
        <a
          key={l}
          href={alt[l]}
          hrefLang={LOCALE_META[l].hreflang}
          lang={l}
          aria-current={l === locale ? "true" : undefined}
          title={LOCALE_META[l].label}
          className={cn("inline-flex min-h-[26px] min-w-[32px] items-center justify-center rounded-full px-2.5 py-1 font-mono text-[11px] font-medium transition", l === locale ? "bg-ink-700 text-white" : "text-ink-700/55 hover:text-ink-700")}
        >
          {LOCALE_META[l].short}
        </a>
      ))}
    </div>
  );
}

export function Header({ locale, t, note, mailHref, phone, phoneHref }: { locale: Locale; t: Dict["nav"]; note: string; mailHref: string; phone?: string; phoneHref?: string }) {
  const pathname = usePathname() || "/";
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const docsActive = pathname.startsWith(cadDocsHref(locale)) || pathname.startsWith(CAD_LINKS.docs);
  const cadActive = !docsActive && isCadAppPath(pathname);
  const nav = [
    { href: href(locale, "services"), label: t.services },
    { href: href(locale, "cases"), label: t.cases },
    { href: href(locale, "machinery"), label: t.machinery },
    { href: href(locale, "references"), label: t.references },
    { href: href(locale, "about"), label: t.about },
    { href: href(locale, "contact"), label: t.contact },
  ];

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-all duration-500", scrolled || open ? "py-2.5" : "py-5")}>
      <div className="container">
        <div
          className={cn(
            "flex items-center justify-between gap-1.5 rounded-full px-1 transition-all duration-500 sm:gap-4 sm:px-3 md:px-4",
            scrolled || open ? "border border-ink-700/10 bg-white/85 py-2 shadow-[0_12px_40px_-20px_rgba(39,36,37,.35)] backdrop-blur-xl" : "border border-transparent py-1",
          )}
        >
          <Link href={href(locale, "home")} aria-label={t.homeAria} className="shrink-0 pl-1">
            <Logo tone="dark" animate className="h-[5.5vw] w-auto sm:h-7 md:h-8" />
          </Link>

          {/* Online CAD je hlavní produkt: hned za logem, vidět i na mobilu bez otevření menu */}
          <div className="mr-auto flex shrink-0 items-center whitespace-nowrap rounded-full bg-ink-700 text-[13px] font-semibold text-white shadow-[0_10px_24px_-14px_rgba(39,36,37,.8)] sm:text-[14px] xl:mr-0" role="group" aria-label={t.cadGroup}>
            <Link href={cadAppHref(locale)} aria-current={cadActive ? "page" : undefined} className="inline-flex min-h-[40px] items-center gap-2 rounded-full pl-3 pr-3.5 transition hover:bg-brand sm:pl-3.5">
              <Icon name="cube" className="h-[18px] w-[18px] max-[350px]:hidden" />
              {t.cad}
            </Link>
            <Link href={cadDocsHref(locale)} title={t.cadDocsLong} aria-label={t.cadDocsLong} aria-current={docsActive ? "page" : undefined} className="hidden min-h-[40px] items-center gap-1.5 rounded-full px-3 text-white/75 transition hover:bg-white/15 hover:text-white lg:inline-flex xl:hidden min-[1360px]:inline-flex">
              <Icon name="book" className="h-4 w-4" />
              <span className="xl:hidden 2xl:inline">{t.cadDocs}</span>
            </Link>
          </div>

          <nav className="hidden items-center gap-0.5 xl:flex" aria-label={t.main}>
            {nav.map((n) => {
              const active = pathname === n.href || pathname.startsWith(n.href + "/");
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cn("relative whitespace-nowrap rounded-full px-3 py-2 text-[14px] font-medium transition-colors", active ? "bg-ink-700/[0.06] text-ink-700" : "text-ink-700/65 hover:text-ink-700")}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <LangSwitch locale={locale} label={t.language} className="hidden sm:flex" />
            {/* telefon se vedle menu, CADu s návodem a poptávky už nevejde (kontejner max. 1320 px) – je v mobilním menu a v patičce */}
            <a href={mailHref} className="btn-primary hidden whitespace-nowrap !px-5 !py-2.5 !text-[14px] md:inline-flex">
              {t.rfq} <Icon name="arrow" className="h-4 w-4" />
            </a>
            <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-700 xl:hidden" aria-label={open ? t.closeMenu : t.openMenu} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              <Icon name={open ? "x" : "menu"} />
            </button>
          </div>
        </div>
      </div>

      {/* Mobilní menu */}
      <div className={cn("fixed inset-x-0 bottom-0 top-[72px] bg-white transition-all duration-500 xl:hidden", open ? "visible opacity-100" : "invisible opacity-0")}>
        <div className="bg-grid-light absolute inset-0" />
        <nav className="container relative flex h-full flex-col gap-1 overflow-y-auto pb-10 pt-6" aria-label={t.mobile}>
          <Link href={cadAppHref(locale)} className="flex items-center justify-between rounded-2xl bg-ink-700 px-5 py-5 text-white">
            <span className="h-display flex items-center gap-3 text-3xl"><Icon name="cube" className="h-7 w-7" /> {t.cad}</span>
            <Icon name="arrow" className="h-6 w-6" />
          </Link>
          {/* dokumentace a příručka CADu hned pod tlačítkem Online CAD */}
          <div
            style={{ transitionDelay: open ? "80ms" : "0ms" }}
            className={cn("flex flex-wrap gap-2 border-b border-ink-700/10 py-4 transition-all duration-500", open ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0")}
          >
            <Link href={cadDocsHref(locale)} className="inline-flex items-center gap-2 rounded-full border border-ink-700/15 px-4 py-2.5 text-[14px] font-medium text-ink-700">
              <Icon name="book" className="h-4 w-4 text-brand" /> {t.cadDocsLong}
            </Link>
            <a href={CAD_LINKS.pdf} download className="inline-flex items-center gap-2 rounded-full border border-ink-700/15 px-4 py-2.5 text-[14px] font-medium text-ink-700">
              <Icon name="download" className="h-4 w-4 text-brand" /> {t.cadPdfLong}
            </a>
          </div>
          {nav.map((n, i) => (
            <Link
              key={n.href}
              href={n.href}
              style={{ transitionDelay: open ? `${80 + i * 50}ms` : "0ms" }}
              className={cn("h-display border-b border-ink-700/10 py-4 text-3xl text-ink-700 transition-all duration-500", open ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0")}
            >
              {n.label}
            </Link>
          ))}
          <a href={mailHref} className="btn-primary mt-8 w-full !py-4">
            {t.rfq} <Icon name="arrow" className="h-4 w-4" />
          </a>
          {phone && (
            <a href={phoneHref} className="btn-ghost mt-3 w-full !py-4">
              <Icon name="phone" className="h-4 w-4 text-brand" /> {phone}
            </a>
          )}
          <LangSwitch locale={locale} label={t.language} className="mt-6 self-start" />
          <p className="mt-6 font-mono text-xs uppercase tracking-widest text-ink-700/40">{note}</p>
        </nav>
      </div>
    </header>
  );
}
