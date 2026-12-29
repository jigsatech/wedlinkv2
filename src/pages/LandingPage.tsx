import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Instagram,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { ThemeThumbnail } from '../components/ThemeThumbnail.tsx';
import { EDITORIAL_ASSETS } from '../constants/assets.ts';
import { mergeLandingConfig } from '../lib/landingConfig.ts';
import type { SiteSettingsRecord, ThemeRecord } from '../types/domain.ts';

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function LandingPage() {
  const { profile } = useAuth();
  const [settings, setSettings] = useState<SiteSettingsRecord | null>(null);
  const [themes, setThemes] = useState<ThemeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [previewThemeIdx, setPreviewThemeIdx] = useState(0);
  const [isPreviewPaused, setIsPreviewPaused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollCatalog = (dir: -1 | 1) => {
    const el = catalogScrollRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  useEffect(() => {
    let active = true;
    fetch('/api/public/landing')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.settings) {
          setSettings(data.settings);
          if (data.settings.faqs?.[0]?.id) {
            setOpenFaqId(data.settings.faqs[0].id);
          }
        }
        if (Array.isArray(data.themes)) {
          setThemes(data.themes);
        }
      })
      .catch((err) => console.error('Landing fetch error:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!settings) return;
    if (settings.siteName) {
      document.title = settings.siteName;
    }
    if (settings.faviconUrl) {
      const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (link) link.href = settings.faviconUrl;
    }
  }, [settings]);

  useEffect(() => {
    if (themes.length <= 1 || isPreviewPaused) return;
    const id = window.setInterval(() => {
      setPreviewThemeIdx((prev) => (prev + 1) % themes.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [themes.length, isPreviewPaused, previewThemeIdx]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(themes.map((t) => t.category).filter(Boolean)));
    return ['Semua', ...unique];
  }, [themes]);

  const filteredThemes = useMemo(() => {
    if (selectedCategory === 'Semua') return themes;
    return themes.filter((t) => t.category === selectedCategory);
  }, [themes, selectedCategory]);

  const cfg = useMemo(() => mergeLandingConfig(settings?.landingConfig), [settings?.landingConfig]);
  const { palette } = cfg;

  const activePreviewTheme = themes[previewThemeIdx] || themes[0] || null;
  const siteName = settings?.siteName || 'JIGSA TECH';
  const brandLogoUrl = settings?.logoUrl || EDITORIAL_ASSETS.brandLogo;
  const whatsappCs = settings?.whatsappCs || '6281234567890';
  const hero = settings?.heroData || {
    headline: 'Buat undangan pernikahan yang rapi, personal, dan gampang dibagikan.',
    subheadline:
      'Pilih desain sesuai suasana acara, kirim tautan dengan nama masing-masing tamu lewat WhatsApp, dan pantau konfirmasi kehadiran dari satu dasbor.',
    ctaPrimary: 'Lihat Contoh Tema',
    ctaSecondary: 'Tanya via WhatsApp',
  };

  const makeOrderLink = (planName?: string) => {
    const customTemplate = cfg.footer.whatsappMessageTemplate.trim();
    const text = customTemplate
      ? customTemplate
          .replace(/\{site_name\}/gi, siteName)
          .replace(/\{paket\}/gi, planName || 'Undangan Digital')
      : planName
        ? `Halo tim ${siteName}, saya tertarik memesan undangan digital paket ${planName}. Mohon informasinya.`
        : `Halo tim ${siteName}, saya ingin berkonsultasi untuk pemesanan undangan pernikahan digital.`;
    return `https://wa.me/${whatsappCs}?text=${encodeURIComponent(text)}`;
  };

  const dashboardHref = profile
    ? profile.role === 'admin'
      ? '/admin'
      : '/dashboard'
    : '/login';

  const handleScrollToTop = () => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinks = [
    ...(cfg.catalog.showSection ? [{ href: '#katalog', label: cfg.header.navCatalogLabel }] : []),
    ...(cfg.pricing.showSection ? [{ href: '#harga', label: cfg.header.navPricingLabel }] : []),
    ...(cfg.features.showSection ? [{ href: '#keunggulan', label: cfg.header.navFeaturesLabel }] : []),
    ...(cfg.faq.showSection ? [{ href: '#faq', label: cfg.header.navFaqLabel }] : []),
  ];

  const footerDescription =
    cfg.footer.description.trim() ||
    settings?.seoDescription ||
    'Layanan pembuatan undangan pernikahan digital dengan daftar tamu personal, amplop digital, dan rekap RSVP.';

  const copyrightLabel =
    cfg.footer.copyrightText.trim() || `© ${new Date().getFullYear()} ${siteName}`;

  return (
    <div
      className="min-h-screen overflow-x-clip"
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
      }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-40 backdrop-blur-sm border-b"
        style={{
          backgroundColor: `${palette.bg}F2`,
          borderColor: `${palette.text}1A`,
        }}
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <Link
            to="/"
            onClick={handleScrollToTop}
            aria-label={`${siteName} — kembali ke paling atas`}
            className="inline-flex items-center gap-2 sm:gap-2.5 font-serif text-xl sm:text-2xl font-semibold tracking-tight hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            style={{ color: palette.text }}
          >
            <img
              src={brandLogoUrl}
              alt={`${siteName} logo`}
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain mix-blend-multiply shrink-0"
            />
            <span>{siteName}</span>
          </Link>

          <nav
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm"
            style={{ color: palette.mutedText }}
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:opacity-75 transition-opacity whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={dashboardHref}
              className="px-3 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-medium rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              style={{
                backgroundColor: palette.text,
                color: palette.bg,
              }}
            >
              {profile
                ? profile.role === 'admin'
                  ? 'Dasbor Admin'
                  : 'Dasbor Klien'
                : cfg.header.loginButtonLabel}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-9 h-9 inline-flex items-center justify-center rounded-md border transition-colors"
              style={{
                borderColor: `${palette.text}26`,
                color: palette.text,
              }}
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Menu className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && navLinks.length > 0 && (
          <nav
            className="md:hidden border-t px-4 py-3 space-y-1"
            style={{
              borderColor: `${palette.text}1A`,
              backgroundColor: palette.bg,
            }}
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 text-sm font-medium rounded-md transition-opacity hover:opacity-75"
                style={{ color: palette.text }}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* Hero Section */}
      {cfg.hero.showSection && (
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            <div
              className={
                cfg.hero.showPhonePreview
                  ? 'lg:col-span-7 space-y-6 sm:space-y-7'
                  : 'lg:col-span-10 space-y-6 sm:space-y-7'
              }
            >
              {cfg.hero.eyebrow.trim() && (
                <p
                  className="text-[11px] sm:text-xs font-medium tracking-[0.12em] uppercase"
                  style={{ color: palette.mutedText }}
                >
                  {cfg.hero.eyebrow}
                </p>
              )}
              <h1
                className="font-serif font-medium leading-[1.08] tracking-tight"
                style={{
                  fontSize: 'clamp(2.1rem, 4.3vw, 3.85rem)',
                  color: palette.text,
                }}
              >
                {hero.headline}
              </h1>
              <p
                className="text-sm sm:text-base lg:text-lg leading-relaxed max-w-[58ch]"
                style={{ color: palette.mutedText }}
              >
                {hero.subheadline}
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 pt-2">
                {hero.ctaPrimary.trim() && (
                  <a
                    href={cfg.catalog.showSection ? '#katalog' : '#harga'}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 text-sm font-medium rounded-md hover:opacity-90 transition-opacity whitespace-nowrap"
                    style={{
                      backgroundColor: palette.text,
                      color: palette.bg,
                    }}
                  >
                    <span>{hero.ctaPrimary}</span>
                    <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
                  </a>
                )}
                {hero.ctaSecondary.trim() && (
                  <a
                    href={makeOrderLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 text-sm font-medium border rounded-md hover:opacity-80 transition-opacity whitespace-nowrap"
                    style={{
                      borderColor: `${palette.text}33`,
                      color: palette.text,
                    }}
                  >
                    <span>{hero.ctaSecondary}</span>
                  </a>
                )}
              </div>

              {cfg.hero.highlights.length > 0 && (
                <div
                  className="pt-6 sm:pt-8 border-t grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 max-w-xl"
                  style={{ borderColor: `${palette.text}1A` }}
                >
                  {cfg.hero.highlights.map((hl) => (
                    <div key={hl.id}>
                      <p className="text-sm font-semibold" style={{ color: palette.text }}>
                        {hl.title}
                      </p>
                      <p
                        className="text-xs mt-1 leading-relaxed"
                        style={{ color: palette.mutedText }}
                      >
                        {hl.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Invitation Live Frame */}
            {cfg.hero.showPhonePreview && (
              <div
                className="lg:col-span-5 flex flex-col items-center"
                onMouseEnter={() => setIsPreviewPaused(true)}
                onMouseLeave={() => setIsPreviewPaused(false)}
              >
                <div
                  className="w-full max-w-[295px] sm:max-w-[330px] rounded-[2.1rem] sm:rounded-[2.25rem] border p-2.5 shadow-sm"
                  style={{
                    borderColor: `${palette.text}26`,
                    backgroundColor: palette.text,
                  }}
                >
                  <div
                    className="relative rounded-[1.75rem] overflow-hidden aspect-[9/16] flex flex-col justify-between transition-colors duration-500"
                    style={{
                      backgroundColor: activePreviewTheme?.defaultColors?.bg || palette.bg,
                    }}
                  >
                    <div
                      key={activePreviewTheme?.id || 'default-preview'}
                      className="absolute inset-0 w-full h-full transition-opacity duration-500"
                    >
                      <ThemeThumbnail
                        theme={activePreviewTheme}
                        alt={activePreviewTheme?.name || 'Pratinjau undangan digital'}
                        className="w-full h-full relative overflow-hidden"
                        imgClassName="w-full h-full object-cover"
                      />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20" />

                    <div className="relative z-10 p-6 text-center text-[#FAF8F5]/90">
                      <p className="text-xs tracking-[0.2em] uppercase">{cfg.hero.phoneTopLabel}</p>
                    </div>

                    <div className="relative z-10 p-6 text-center text-[#FAF8F5] space-y-3">
                      <p className="text-xs text-[#FAF8F5]/80">{cfg.hero.phoneGuestIntro}</p>
                      <p className="text-sm font-medium">{cfg.hero.phoneSampleGuest}</p>
                      <h2 className="font-serif text-4xl font-normal tracking-tight leading-none pt-1">
                        Raka &amp; Nadia
                      </h2>
                      <p className="text-xs text-[#FAF8F5]/80">{cfg.hero.phoneSampleDate}</p>
                      <div className="pt-2">
                        <Link
                          to={`/${activePreviewTheme?.previewSlug || 'dimas-nadia'}?to=${encodeURIComponent(cfg.hero.phoneSampleGuest || 'Tamu Kehormatan')}`}
                          className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 px-4 text-xs font-medium bg-[#FAF8F5] text-[#1C1917] rounded-md hover:bg-[#EFEAE1] transition-colors"
                        >
                          <span>{cfg.hero.phoneCtaLabel}</span>
                          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>

                {themes.length > 0 && (
                  <div className="mt-4 w-full max-w-[295px] sm:max-w-[330px] flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewThemeIdx((prev) => (prev - 1 + themes.length) % themes.length)
                      }
                      aria-label="Tema pratinjau sebelumnya"
                      disabled={themes.length <= 1}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md border disabled:opacity-40 transition-opacity hover:opacity-80 shrink-0"
                      style={{
                        borderColor: `${palette.text}26`,
                        backgroundColor: palette.bg,
                        color: palette.text,
                      }}
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <div className="min-w-0 text-center">
                      <p className="text-xs font-medium truncate" style={{ color: palette.text }}>
                        {activePreviewTheme?.name || 'Pratinjau Tema'}
                      </p>
                      {activePreviewTheme?.category && (
                        <p className="text-[11px] truncate" style={{ color: palette.mutedText }}>
                          {activePreviewTheme.category}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewThemeIdx((prev) => (prev + 1) % themes.length)}
                      aria-label="Tema pratinjau berikutnya"
                      disabled={themes.length <= 1}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-md border disabled:opacity-40 transition-opacity hover:opacity-80 shrink-0"
                      style={{
                        borderColor: `${palette.text}26`,
                        backgroundColor: palette.bg,
                        color: palette.text,
                      }}
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Katalog Tema */}
      {cfg.catalog.showSection && (
        <section
          id="katalog"
          className="border-t py-16 sm:py-20 lg:py-24"
          style={{
            borderColor: `${palette.text}1A`,
            backgroundColor: `${palette.surface}99`,
          }}
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 sm:mb-12">
              <div className="space-y-3 max-w-xl">
                {cfg.catalog.eyebrow.trim() && (
                  <p className="text-sm" style={{ color: palette.mutedText }}>
                    {cfg.catalog.eyebrow}
                  </p>
                )}
                <h2
                  className="font-serif text-3xl sm:text-4xl font-medium leading-tight"
                  style={{ color: palette.text }}
                >
                  {cfg.catalog.title}
                </h2>
              </div>

              <div className="w-full lg:w-auto max-w-full overflow-x-auto no-scrollbar">
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-lg"
                  style={{ backgroundColor: `${palette.text}12` }}
                >
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        catalogScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                      }}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0"
                      style={
                        selectedCategory === cat
                          ? {
                              backgroundColor: palette.bg,
                              color: palette.text,
                            }
                          : {
                              color: palette.mutedText,
                            }
                      }
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-4 animate-pulse">
                    <div
                      className="aspect-[3/4] rounded-md"
                      style={{ backgroundColor: `${palette.text}14` }}
                    />
                    <div
                      className="h-5 w-1/2 rounded"
                      style={{ backgroundColor: `${palette.text}14` }}
                    />
                    <div
                      className="h-4 w-3/4 rounded"
                      style={{ backgroundColor: `${palette.text}14` }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredThemes.length > 1 && (
                  <div className="flex items-center justify-between gap-3">
                    <p
                      className="text-xs tabular-nums"
                      style={{ color: palette.mutedText }}
                    >
                      Geser ke samping untuk melihat {filteredThemes.length} tema
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => scrollCatalog(-1)}
                        aria-label="Geser katalog ke kiri"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-md border hover:opacity-80 transition-opacity"
                        style={{
                          borderColor: `${palette.text}26`,
                          backgroundColor: palette.bg,
                          color: palette.text,
                        }}
                      >
                        <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollCatalog(1)}
                        aria-label="Geser katalog ke kanan"
                        className="w-8 h-8 inline-flex items-center justify-center rounded-md border hover:opacity-80 transition-opacity"
                        style={{
                          borderColor: `${palette.text}26`,
                          backgroundColor: palette.bg,
                          color: palette.text,
                        }}
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                )}

                <div
                  ref={catalogScrollRef}
                  className="flex gap-4 sm:gap-5 overflow-x-auto pb-4 snap-x snap-mandatory"
                >
                  {filteredThemes.map((theme) => (
                    <article
                      key={theme.id}
                      className="group snap-start shrink-0 w-[215px] sm:w-[235px] lg:w-[250px] flex flex-col justify-between border rounded-md overflow-hidden"
                      style={{
                        backgroundColor: palette.bg,
                        borderColor: `${palette.text}1A`,
                      }}
                    >
                      <div>
                        <div
                          className="aspect-[4/5] overflow-hidden"
                          style={{ backgroundColor: palette.surface }}
                        >
                          <ThemeThumbnail
                            theme={theme}
                            alt={`Tema ${theme.name}`}
                            className="w-full h-full relative overflow-hidden"
                            imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="p-4 space-y-1.5">
                          <p
                            className="text-[11px] truncate"
                            style={{ color: palette.mutedText }}
                          >
                            {theme.category}
                          </p>
                          <h3
                            className="font-serif text-lg font-medium leading-snug line-clamp-1"
                            style={{ color: palette.text }}
                          >
                            {theme.name}
                          </h3>
                          <p
                            className="text-xs leading-relaxed line-clamp-2"
                            style={{ color: palette.mutedText }}
                          >
                            {theme.description}
                          </p>
                        </div>
                      </div>

                      <div
                        className="px-4 pb-4 pt-2.5 flex items-center justify-between gap-2 border-t mt-auto"
                        style={{ borderColor: `${palette.text}14` }}
                      >
                        <Link
                          to={`/${theme.previewSlug || 'dimas-nadia'}?to=Tamu+Kehormatan`}
                          className="inline-flex items-center gap-1 text-xs font-medium hover:underline underline-offset-4 whitespace-nowrap"
                          style={{ color: palette.text }}
                        >
                          <span>{cfg.catalog.demoButtonLabel}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </Link>
                        <a
                          href={makeOrderLink(`Tema ${theme.name}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium hover:opacity-80 transition-opacity whitespace-nowrap"
                          style={{ color: palette.mutedText }}
                        >
                          {cfg.catalog.orderButtonLabel}
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Fitur Utama — Editorial Split Header + Balanced Photo & 2x2 Grid */}
      {cfg.features.showSection && (
        <section
          id="keunggulan"
          className="py-16 sm:py-20 lg:py-24 max-w-[1200px] mx-auto px-4 sm:px-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-end mb-10 sm:mb-12">
            <div className="lg:col-span-6 space-y-2.5">
              {cfg.features.eyebrow.trim() && (
                <p className="text-sm" style={{ color: palette.mutedText }}>
                  {cfg.features.eyebrow}
                </p>
              )}
              <h2
                className="font-serif text-3xl sm:text-4xl font-medium leading-[1.15] tracking-tight text-balance"
                style={{ color: palette.text }}
              >
                {cfg.features.title}
              </h2>
            </div>

            {cfg.features.subtitle.trim() && (
              <div className="lg:col-span-6 lg:flex lg:justify-end">
                <p
                  className="text-sm sm:text-base leading-relaxed max-w-md"
                  style={{ color: palette.mutedText }}
                >
                  {cfg.features.subtitle}
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
            {cfg.features.imageUrl.trim() && (
              <div className="lg:col-span-5">
                <div
                  className="relative w-full h-full aspect-[4/3] lg:aspect-auto lg:min-h-[360px] rounded-lg overflow-hidden border"
                  style={{
                    borderColor: `${palette.text}1A`,
                    backgroundColor: palette.surface,
                  }}
                >
                  <SafeImage
                    src={cfg.features.imageUrl}
                    alt={cfg.features.title || 'Ilustrasi fitur undangan pernikahan digital'}
                    className="lg:absolute lg:inset-0 w-full h-full object-cover"
                  />
                </div>
              </div>
            )}

            <div
              className={`${
                cfg.features.imageUrl.trim() ? 'lg:col-span-7' : 'lg:col-span-12'
              } grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5`}
            >
              {cfg.features.items.map((cap, idx) => (
                <article
                  key={cap.id}
                  className="h-full p-6 sm:p-7 rounded-lg border flex flex-col gap-3"
                  style={{
                    backgroundColor: `${palette.surface}8C`,
                    borderColor: `${palette.text}18`,
                  }}
                >
                  <span
                    className="text-xs font-mono tabular-nums tracking-wider"
                    style={{ color: palette.accent }}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="space-y-2">
                    <h3
                      className="font-serif text-xl sm:text-[1.35rem] font-medium leading-snug text-balance"
                      style={{ color: palette.text }}
                    >
                      {cap.title}
                    </h3>
                    <p
                      className="text-sm leading-relaxed"
                      style={{ color: palette.mutedText }}
                    >
                      {cap.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Daftar Paket & Harga */}
      {cfg.pricing.showSection && (
        <section
          id="harga"
          className="border-t py-16 sm:py-20 lg:py-24"
          style={{
            borderColor: `${palette.text}1A`,
            backgroundColor: `${palette.surface}99`,
          }}
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-xl space-y-3 mb-10 sm:mb-14">
              {cfg.pricing.eyebrow.trim() && (
                <p className="text-sm" style={{ color: palette.mutedText }}>
                  {cfg.pricing.eyebrow}
                </p>
              )}
              <h2
                className="font-serif text-3xl sm:text-4xl font-medium leading-tight"
                style={{ color: palette.text }}
              >
                {cfg.pricing.title}
              </h2>
              <p className="text-sm sm:text-base" style={{ color: palette.mutedText }}>
                {cfg.pricing.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {(settings?.pricingPlans || []).map((plan) => (
                <div
                  key={plan.id}
                  className="flex flex-col justify-between p-6 sm:p-7 rounded-md border"
                  style={
                    plan.highlighted
                      ? {
                          backgroundColor: palette.text,
                          color: palette.bg,
                          borderColor: palette.text,
                        }
                      : {
                          backgroundColor: palette.bg,
                          color: palette.text,
                          borderColor: `${palette.text}1F`,
                        }
                  }
                >
                  <div className="space-y-5">
                    <div className="space-y-1">
                      <p
                        className="text-xs"
                        style={{
                          color: plan.highlighted ? `${palette.bg}B3` : palette.mutedText,
                        }}
                      >
                        {plan.audience}
                      </p>
                      <h3 className="font-serif text-3xl font-medium">{plan.name}</h3>
                    </div>

                    <div className="pb-5 border-b border-current/12">
                      <p className="font-serif text-4xl font-medium tabular-nums">
                        {formatRupiah(plan.price)}
                      </p>
                      <p
                        className="text-xs mt-1"
                        style={{
                          color: plan.highlighted ? `${palette.bg}B3` : palette.mutedText,
                        }}
                      >
                        {plan.duration}
                      </p>
                    </div>

                    <ul className="space-y-3 text-sm">
                      {plan.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 leading-snug">
                          <Check
                            className="w-4 h-4 mt-0.5 shrink-0"
                            style={{
                              color: plan.highlighted ? '#D6BC9B' : palette.accent,
                            }}
                            strokeWidth={1.75}
                          />
                          <span
                            style={{
                              color: plan.highlighted ? `${palette.bg}E6` : palette.mutedText,
                            }}
                          >
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-8">
                    <a
                      href={makeOrderLink(plan.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md hover:opacity-90 transition-opacity whitespace-nowrap"
                      style={
                        plan.highlighted
                          ? {
                              backgroundColor: palette.bg,
                              color: palette.text,
                            }
                          : {
                              backgroundColor: palette.text,
                              color: palette.bg,
                            }
                      }
                    >
                      <span>
                        {cfg.pricing.ctaPrefix} {plan.name}
                      </span>
                      <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ Section */}
      {cfg.faq.showSection && (
        <section id="faq" className="py-16 sm:py-20 lg:py-24 max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="lg:col-span-4 space-y-3">
              {cfg.faq.eyebrow.trim() && (
                <p className="text-sm" style={{ color: palette.mutedText }}>
                  {cfg.faq.eyebrow}
                </p>
              )}
              <h2
                className="font-serif text-3xl sm:text-4xl font-medium leading-tight"
                style={{ color: palette.text }}
              >
                {cfg.faq.title}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: palette.mutedText }}>
                {cfg.faq.subtitle}
              </p>
              {cfg.faq.ctaLabel.trim() && (
                <div className="pt-3">
                  <a
                    href={makeOrderLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4 hover:opacity-75 transition-opacity"
                    style={{ color: palette.text }}
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={1.5} />
                    <span>{cfg.faq.ctaLabel}</span>
                  </a>
                </div>
              )}
            </div>

            <div
              className="lg:col-span-8 divide-y border-y"
              style={{ borderColor: `${palette.text}1F` }}
            >
              {(settings?.faqs || []).map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} style={{ borderColor: `${palette.text}1F` }}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full py-4 sm:py-5 flex items-center justify-between gap-4 text-left"
                      aria-expanded={isOpen}
                    >
                      <span
                        className="text-sm sm:text-base font-medium"
                        style={{ color: palette.text }}
                      >
                        {faq.question}
                      </span>
                      {isOpen ? (
                        <ChevronUp
                          className="w-4 h-4 shrink-0"
                          style={{ color: palette.mutedText }}
                          strokeWidth={1.5}
                        />
                      ) : (
                        <ChevronDown
                          className="w-4 h-4 shrink-0"
                          style={{ color: palette.mutedText }}
                          strokeWidth={1.5}
                        />
                      )}
                    </button>
                    {isOpen && (
                      <div
                        className="pb-5 pr-4 sm:pr-8 text-sm leading-relaxed"
                        style={{ color: palette.mutedText }}
                      >
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer
        className="border-t"
        style={{
          borderColor: `${palette.text}1A`,
          backgroundColor: `${palette.surface}66`,
        }}
      >
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-3">
            <Link
              to="/"
              onClick={handleScrollToTop}
              aria-label={`${siteName} — kembali ke paling atas`}
              className="inline-flex items-center gap-3 hover:opacity-80 transition-opacity cursor-pointer"
            >
              <img
                src={brandLogoUrl}
                alt={`${siteName} logo`}
                className="w-9 h-9 object-contain mix-blend-multiply shrink-0"
              />
              <span
                className="font-serif text-2xl font-semibold leading-none block"
                style={{ color: palette.text }}
              >
                {siteName}
              </span>
            </Link>
            <p className="text-xs max-w-md" style={{ color: palette.mutedText }}>
              {footerDescription}
            </p>
          </div>

          <div
            className="flex flex-wrap items-center gap-6 text-xs"
            style={{ color: palette.mutedText }}
          >
            <a
              href={makeOrderLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:opacity-75 transition-opacity"
            >
              <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>+{whatsappCs}</span>
            </a>
            {settings?.contactEmail && (
              <a
                href={`mailto:${settings.contactEmail}`}
                className="inline-flex items-center gap-1.5 hover:opacity-75 transition-opacity"
              >
                <Mail className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{settings.contactEmail}</span>
              </a>
            )}
            <Link to="/login" className="hover:opacity-75 transition-opacity">
              {cfg.footer.loginLabel}
            </Link>
          </div>
        </div>
        <div className="border-t" style={{ borderColor: `${palette.text}14` }}>
          <div
            className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-center sm:text-left"
            style={{ color: palette.mutedText }}
          >
            <span>{copyrightLabel}</span>
            {(() => {
              const rawIg = String(settings?.instagram || '@jigsatech').trim();
              const cleanHandle = rawIg
                .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
                .replace(/^@+/, '')
                .replace(/[/?#].*$/, '')
                .trim() || 'jigsatech';
              const igLabel = `@${cleanHandle}`;
              const igHref = `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`;
              return (
                <a
                  href={igHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Instagram ${igLabel}`}
                  className="inline-flex items-center gap-1.5 hover:opacity-75 transition-opacity"
                >
                  <Instagram className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  <span>{igLabel}</span>
                </a>
              );
            })()}
          </div>
        </div>
      </footer>
    </div>
  );
}
