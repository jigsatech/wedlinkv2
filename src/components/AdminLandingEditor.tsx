import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { SafeImage } from './SafeImage.tsx';
import { EDITORIAL_ASSETS } from '../constants/assets.ts';
import { DEFAULT_LANDING_CONFIG, mergeLandingConfig } from '../lib/landingConfig.ts';
import { uploadCompressedImage } from '../lib/mediaUpload.ts';
import type {
  FaqItem,
  LandingConfig,
  LandingFeatureItem,
  LandingHighlightItem,
  PricingPlan,
  SiteSettingsRecord,
} from '../types/domain.ts';

type EditorSection = 'brand' | 'hero' | 'catalog-features' | 'pricing' | 'faq-footer';

interface AdminLandingEditorProps {
  settings: SiteSettingsRecord;
  setSettings: React.Dispatch<React.SetStateAction<SiteSettingsRecord | null>>;
  saving: boolean;
  onSave: (e: React.FormEvent) => void;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  flash: (type: 'success' | 'error', text: string) => void;
}

const SUBTABS: { id: EditorSection; label: string }[] = [
  { id: 'brand', label: 'Identitas, Warna & Header' },
  { id: 'hero', label: 'Hero & Pratinjau HP' },
  { id: 'catalog-features', label: 'Katalog & Fitur' },
  { id: 'pricing', label: 'Paket Harga' },
  { id: 'faq-footer', label: 'FAQ & Footer' },
];

export function AdminLandingEditor({
  settings,
  setSettings,
  saving,
  onSave,
  authFetch,
  flash,
}: AdminLandingEditorProps) {
  const [subTab, setSubTab] = useState<EditorSection>('brand');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const cfg = useMemo(() => mergeLandingConfig(settings.landingConfig), [settings.landingConfig]);

  const updateLanding = (updater: (current: LandingConfig) => LandingConfig) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const base = mergeLandingConfig(prev.landingConfig);
      return {
        ...prev,
        landingConfig: updater(base),
      };
    });
  };

  const handleImageUpload = async (
    key: string,
    file: File | undefined,
    onDone: (url: string) => void,
  ) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const url = await uploadCompressedImage(file, authFetch);
      onDone(url);
      flash('success', 'Gambar berhasil diunggah. Klik Simpan Pengaturan untuk menerapkan.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleResetLandingDefaults = () => {
    updateLanding(() => structuredClone(DEFAULT_LANDING_CONFIG));
    flash(
      'success',
      'Tampilan beranda dikembalikan ke pengaturan bawaan. Klik Simpan Pengaturan untuk menyimpan ke database.',
    );
  };

  return (
    <form onSubmit={onSave} className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-lg font-semibold text-neutral-900">
            Pengaturan Website &amp; Editor Beranda
          </h1>
          <p className="text-xs text-neutral-500">
            Atur seluruh tampilan, warna, teks, gambar, paket harga, FAQ, dan footer halaman beranda langsung ke database.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-700 rounded-md hover:border-neutral-400"
          >
            <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Lihat Beranda</span>
          </a>
          <button
            type="button"
            onClick={handleResetLandingDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-700 rounded-md hover:border-neutral-400"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Reset Tampilan</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="overflow-x-auto no-scrollbar">
        <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 border border-neutral-200 rounded-lg">
          {SUBTABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: BRAND, CONTACTS, PALETTE & HEADER */}
      {subTab === 'brand' && (
        <div className="space-y-5">
          {/* Brand & Contacts */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-900">
              Identitas Brand &amp; Kontak CS
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-md border border-neutral-200 bg-white p-1.5 flex items-center justify-center shrink-0">
                  <SafeImage
                    src={settings.logoUrl || EDITORIAL_ASSETS.brandLogo}
                    alt="Logo Website"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-neutral-700">Logo Website</p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400">
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{uploadingKey === 'logo' ? 'Mengunggah...' : 'Ganti Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload('logo', e.target.files?.[0], (url) =>
                          setSettings((prev) => (prev ? { ...prev, logoUrl: url } : prev)),
                        )
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-md border border-neutral-200 bg-white p-2 flex items-center justify-center shrink-0">
                  <SafeImage
                    src={settings.faviconUrl || settings.logoUrl || EDITORIAL_ASSETS.brandLogo}
                    alt="Favicon Website"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-neutral-700">Ikon Tab Browser (Favicon)</p>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400">
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{uploadingKey === 'favicon' ? 'Mengunggah...' : 'Ganti Favicon'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload('favicon', e.target.files?.[0], (url) =>
                          setSettings((prev) => (prev ? { ...prev, faviconUrl: url } : prev)),
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Nama Website</label>
                <input
                  type="text"
                  value={settings.siteName}
                  onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">WhatsApp CS (kode 62)</label>
                <input
                  type="text"
                  value={settings.whatsappCs}
                  onChange={(e) => setSettings({ ...settings, whatsappCs: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Email Kontak</label>
                <input
                  type="email"
                  value={settings.contactEmail}
                  onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Instagram</label>
                <input
                  type="text"
                  value={settings.instagram}
                  onChange={(e) => setSettings({ ...settings, instagram: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs text-neutral-600">Deskripsi SEO / Meta</label>
                <input
                  type="text"
                  value={settings.seoDescription}
                  onChange={(e) => setSettings({ ...settings, seoDescription: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Color Palette */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">Palet Warna Beranda</h2>
                <p className="text-xs text-neutral-500">
                  Ubah warna latar belakang, seksi permukaan, teks, dan aksen halaman utama.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateLanding((c) => ({ ...c, palette: { ...DEFAULT_LANDING_CONFIG.palette } }))
                }
                className="text-xs text-neutral-600 hover:text-neutral-900 underline underline-offset-2"
              >
                Reset Warna
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(
                [
                  { key: 'bg', label: 'Latar Utama' },
                  { key: 'surface', label: 'Latar Seksi' },
                  { key: 'text', label: 'Teks & Tombol' },
                  { key: 'mutedText', label: 'Teks Sekunder' },
                  { key: 'accent', label: 'Warna Aksen' },
                ] as const
              ).map((item) => (
                <div key={item.key} className="space-y-1">
                  <label className="text-xs text-neutral-600">{item.label}</label>
                  <div className="flex items-center gap-2 border border-neutral-200 rounded-md px-2 py-1.5">
                    <input
                      type="color"
                      value={cfg.palette[item.key]}
                      onChange={(e) =>
                        updateLanding((c) => ({
                          ...c,
                          palette: { ...c.palette, [item.key]: e.target.value },
                        }))
                      }
                      className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent shrink-0"
                    />
                    <input
                      type="text"
                      value={cfg.palette[item.key]}
                      onChange={(e) =>
                        updateLanding((c) => ({
                          ...c,
                          palette: { ...c.palette, [item.key]: e.target.value },
                        }))
                      }
                      className="w-full text-xs font-mono text-neutral-800 focus:outline-none uppercase"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Header & Navigation Labels */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-900">Teks Menu Header &amp; Navigasi</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Menu Katalog</label>
                <input
                  type="text"
                  value={cfg.header.navCatalogLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      header: { ...c.header, navCatalogLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Menu Harga</label>
                <input
                  type="text"
                  value={cfg.header.navPricingLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      header: { ...c.header, navPricingLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Menu Fitur</label>
                <input
                  type="text"
                  value={cfg.header.navFeaturesLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      header: { ...c.header, navFeaturesLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Menu FAQ</label>
                <input
                  type="text"
                  value={cfg.header.navFaqLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      header: { ...c.header, navFaqLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Tombol Masuk</label>
                <input
                  type="text"
                  value={cfg.header.loginButtonLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      header: { ...c.header, loginButtonLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HERO & PHONE PREVIEW */}
      {subTab === 'hero' && (
        <div className="space-y-5">
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-900">Bagian Hero Utama</h2>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.hero.showSection}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, showSection: e.target.checked },
                    }))
                  }
                  className="rounded border-neutral-300"
                />
                <span>Tampilkan seksi Hero</span>
              </label>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Atas (Eyebrow)</label>
                <input
                  type="text"
                  value={cfg.hero.eyebrow}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Judul Utama (Headline)</label>
                <input
                  type="text"
                  value={settings.heroData.headline}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      heroData: { ...settings.heroData, headline: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Subjudul (Subheadline)</label>
                <textarea
                  rows={2}
                  value={settings.heroData.subheadline}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      heroData: { ...settings.heroData, subheadline: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-neutral-600">Teks Tombol Utama (CTA 1)</label>
                  <input
                    type="text"
                    value={settings.heroData.ctaPrimary}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        heroData: { ...settings.heroData, ctaPrimary: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-600">Teks Tombol Sekunder (CTA 2 / WA)</label>
                  <input
                    type="text"
                    value={settings.heroData.ctaSecondary}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        heroData: { ...settings.heroData, ctaSecondary: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Hero Highlights */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">Poin Keunggulan di Hero</h2>
                <p className="text-xs text-neutral-500">
                  Ditampilkan tepat di bawah tombol utama Hero (disarankan 3 poin).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextItem: LandingHighlightItem = {
                    id: `hl-${Date.now()}`,
                    title: 'Poin Baru',
                    description: 'Keterangan singkat keunggulan.',
                  };
                  updateLanding((c) => ({
                    ...c,
                    hero: { ...c.hero, highlights: [...c.hero.highlights, nextItem] },
                  }));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-neutral-200 rounded-md hover:border-neutral-400"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Tambah Poin</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {cfg.hero.highlights.map((hl, idx) => (
                <div key={hl.id} className="p-3.5 border border-neutral-200 rounded-md space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={hl.title}
                      onChange={(e) =>
                        updateLanding((c) => {
                          const next = [...c.hero.highlights];
                          next[idx] = { ...next[idx], title: e.target.value };
                          return { ...c, hero: { ...c.hero, highlights: next } };
                        })
                      }
                      placeholder="Judul poin"
                      className="flex-1 px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateLanding((c) => ({
                          ...c,
                          hero: {
                            ...c.hero,
                            highlights: c.hero.highlights.filter((item) => item.id !== hl.id),
                          },
                        }))
                      }
                      className="p-1.5 text-neutral-400 hover:text-red-600"
                      aria-label="Hapus poin"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={hl.description}
                    onChange={(e) =>
                      updateLanding((c) => {
                        const next = [...c.hero.highlights];
                        next[idx] = { ...next[idx], description: e.target.value };
                        return { ...c, hero: { ...c.hero, highlights: next } };
                      })
                    }
                    placeholder="Deskripsi singkat"
                    className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Phone Preview */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-neutral-900">Pratinjau HP Interaktif</h2>
                <p className="text-xs text-neutral-500">
                  Teks yang tampil pada bingkai ponsel pratinjau tema di sisi kanan Hero.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.hero.showPhonePreview}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, showPhonePreview: e.target.checked },
                    }))
                  }
                  className="rounded border-neutral-300"
                />
                <span>Tampilkan pratinjau HP</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Atas Layar</label>
                <input
                  type="text"
                  value={cfg.hero.phoneTopLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, phoneTopLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Sapaan Tamu</label>
                <input
                  type="text"
                  value={cfg.hero.phoneGuestIntro}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, phoneGuestIntro: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Contoh Nama Tamu</label>
                <input
                  type="text"
                  value={cfg.hero.phoneSampleGuest}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, phoneSampleGuest: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Contoh Tanggal</label>
                <input
                  type="text"
                  value={cfg.hero.phoneSampleDate}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, phoneSampleDate: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs text-neutral-600">Label Tombol Pratinjau</label>
                <input
                  type="text"
                  value={cfg.hero.phoneCtaLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      hero: { ...c.hero, phoneCtaLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CATALOG & FEATURES */}
      {subTab === 'catalog-features' && (
        <div className="space-y-5">
          {/* Catalog Section Settings */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-900">Bagian Katalog Tema</h2>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.catalog.showSection}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      catalog: { ...c.catalog, showSection: e.target.checked },
                    }))
                  }
                  className="rounded border-neutral-300"
                />
                <span>Tampilkan seksi Katalog Tema</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Atas (Eyebrow)</label>
                <input
                  type="text"
                  value={cfg.catalog.eyebrow}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      catalog: { ...c.catalog, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Judul Seksi Katalog</label>
                <input
                  type="text"
                  value={cfg.catalog.title}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      catalog: { ...c.catalog, title: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Teks Tombol Demo di Kartu Tema</label>
                <input
                  type="text"
                  value={cfg.catalog.demoButtonLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      catalog: { ...c.catalog, demoButtonLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Teks Tombol Pesan di Kartu Tema</label>
                <input
                  type="text"
                  value={cfg.catalog.orderButtonLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      catalog: { ...c.catalog, orderButtonLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>
          </div>

          {/* Features Section Settings */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-900">Bagian Fitur Utama (Grid 2×2)</h2>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.features.showSection}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      features: { ...c.features, showSection: e.target.checked },
                    }))
                  }
                  className="rounded border-neutral-300"
                />
                <span>Tampilkan seksi Fitur</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Atas (Eyebrow)</label>
                <input
                  type="text"
                  value={cfg.features.eyebrow}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      features: { ...c.features, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Judul Seksi Fitur</label>
                <input
                  type="text"
                  value={cfg.features.title}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      features: { ...c.features, title: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs text-neutral-600">Subjudul Seksi Fitur</label>
                <textarea
                  rows={2}
                  value={cfg.features.subtitle}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      features: { ...c.features, subtitle: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>

            {/* Feature Illustration Image */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 border border-neutral-200 rounded-md bg-neutral-50/60">
              <div className="w-28 aspect-[4/3] rounded overflow-hidden border border-neutral-200 bg-white shrink-0">
                <SafeImage
                  src={cfg.features.imageUrl || EDITORIAL_ASSETS.featuresShowcase}
                  alt="Ilustrasi fitur"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 space-y-2">
                <label className="text-xs font-medium text-neutral-700 block">
                  Gambar Ilustrasi Kolom Fitur
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cfg.features.imageUrl}
                    onChange={(e) =>
                      updateLanding((c) => ({
                        ...c,
                        features: { ...c.features, imageUrl: e.target.value },
                      }))
                    }
                    placeholder="URL gambar atau unggah..."
                    className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-neutral-200 rounded-md"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400 whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{uploadingKey === 'feature-img' ? 'Mengunggah...' : 'Unggah'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload('feature-img', e.target.files?.[0], (url) =>
                          updateLanding((c) => ({
                            ...c,
                            features: { ...c.features, imageUrl: url },
                          })),
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Feature Cards List */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-neutral-700">Kartu Fitur</p>
                <button
                  type="button"
                  onClick={() => {
                    const nextFeat: LandingFeatureItem = {
                      id: `feat-${Date.now()}`,
                      title: 'Fitur Baru',
                      description: 'Deskripsi singkat manfaat fitur.',
                    };
                    updateLanding((c) => ({
                      ...c,
                      features: { ...c.features, items: [...c.features.items, nextFeat] },
                    }));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-neutral-200 rounded-md hover:border-neutral-400"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Tambah Kartu Fitur</span>
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {cfg.features.items.map((item, idx) => (
                  <div key={item.id} className="p-3.5 border border-neutral-200 rounded-md space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) =>
                          updateLanding((c) => {
                            const next = [...c.features.items];
                            next[idx] = { ...next[idx], title: e.target.value };
                            return { ...c, features: { ...c.features, items: next } };
                          })
                        }
                        placeholder="Judul fitur"
                        className="flex-1 px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateLanding((c) => ({
                            ...c,
                            features: {
                              ...c.features,
                              items: c.features.items.filter((f) => f.id !== item.id),
                            },
                          }))
                        }
                        className="p-1.5 text-neutral-400 hover:text-red-600"
                        aria-label="Hapus fitur"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={item.description}
                      onChange={(e) =>
                        updateLanding((c) => {
                          const next = [...c.features.items];
                          next[idx] = { ...next[idx], description: e.target.value };
                          return { ...c, features: { ...c.features, items: next } };
                        })
                      }
                      placeholder="Deskripsi fitur"
                      className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PRICING */}
      {subTab === 'pricing' && (
        <div className="space-y-5">
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-900">Teks Bagian Paket &amp; Harga</h2>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.pricing.showSection}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      pricing: { ...c.pricing, showSection: e.target.checked },
                    }))
                  }
                  className="rounded border-neutral-300"
                />
                <span>Tampilkan seksi Paket Harga</span>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Atas (Eyebrow)</label>
                <input
                  type="text"
                  value={cfg.pricing.eyebrow}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      pricing: { ...c.pricing, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Judul Seksi Harga</label>
                <input
                  type="text"
                  value={cfg.pricing.title}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      pricing: { ...c.pricing, title: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Awalan Tombol Pesan</label>
                <input
                  type="text"
                  value={cfg.pricing.ctaPrefix}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      pricing: { ...c.pricing, ctaPrefix: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Pesan Paket"
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                <label className="text-xs text-neutral-600">Subjudul Seksi Harga</label>
                <textarea
                  rows={2}
                  value={cfg.pricing.subtitle}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      pricing: { ...c.pricing, subtitle: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-neutral-900">Daftar Paket Harga</h2>
              <button
                type="button"
                onClick={() => {
                  const nextPlan: PricingPlan = {
                    id: `plan-${Date.now()}`,
                    name: 'Paket Baru',
                    audience: 'Untuk kebutuhan acara spesial',
                    price: 199000,
                    duration: 'Aktif 12 bulan',
                    highlighted: false,
                    features: ['Fitur 1', 'Fitur 2'],
                  };
                  setSettings({
                    ...settings,
                    pricingPlans: [...settings.pricingPlans, nextPlan],
                  });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-neutral-200 rounded-md hover:border-neutral-400"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Tambah Paket</span>
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {settings.pricingPlans.map((plan, idx) => {
                const updatePlan = (patch: Partial<PricingPlan>) => {
                  const next = [...settings.pricingPlans];
                  next[idx] = { ...next[idx], ...patch };
                  setSettings({ ...settings, pricingPlans: next });
                };
                return (
                  <div
                    key={plan.id}
                    className={`p-4 border rounded-md space-y-3 ${
                      plan.highlighted
                        ? 'border-neutral-900 bg-neutral-50/70'
                        : 'border-neutral-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-neutral-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(plan.highlighted)}
                          onChange={(e) => updatePlan({ highlighted: e.target.checked })}
                          className="rounded border-neutral-300"
                        />
                        <span>Kartu Unggulan</span>
                      </label>
                      {settings.pricingPlans.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              pricingPlans: settings.pricingPlans.filter((p) => p.id !== plan.id),
                            })
                          }
                          className="p-1 text-neutral-400 hover:text-red-600"
                          aria-label="Hapus paket"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-neutral-500">Nama Paket</label>
                      <input
                        type="text"
                        value={plan.name}
                        onChange={(e) => updatePlan({ name: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-sm font-semibold border border-neutral-200 rounded bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-neutral-500">Keterangan / Target</label>
                      <input
                        type="text"
                        value={plan.audience}
                        onChange={(e) => updatePlan({ audience: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] text-neutral-500">Harga (Rp)</label>
                        <input
                          type="number"
                          value={plan.price}
                          onChange={(e) => updatePlan({ price: Number(e.target.value) || 0 })}
                          className="w-full px-2.5 py-1.5 text-sm font-mono border border-neutral-200 rounded tabular-nums bg-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-neutral-500">Masa Aktif</label>
                        <input
                          type="text"
                          value={plan.duration}
                          onChange={(e) => updatePlan({ duration: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded bg-white"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-neutral-500">
                        Daftar Fitur (1 baris per poin)
                      </label>
                      <textarea
                        rows={5}
                        value={plan.features.join('\n')}
                        onChange={(e) =>
                          updatePlan({
                            features: e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="Satu fitur per baris"
                        className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded bg-white"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: FAQ & FOOTER */}
      {subTab === 'faq-footer' && (
        <div className="space-y-5">
          {/* FAQ Header & Items */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-neutral-900">Bagian Tanya Jawab (FAQ)</h2>
              <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.faq.showSection}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      faq: { ...c.faq, showSection: e.target.checked },
                    }))
                  }
                  className="rounded border-neutral-300"
                />
                <span>Tampilkan seksi FAQ</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-neutral-100">
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Atas</label>
                <input
                  type="text"
                  value={cfg.faq.eyebrow}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      faq: { ...c.faq, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Judul Seksi FAQ</label>
                <input
                  type="text"
                  value={cfg.faq.title}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      faq: { ...c.faq, title: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Teks Tombol WhatsApp</label>
                <input
                  type="text"
                  value={cfg.faq.ctaLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      faq: { ...c.faq, ctaLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1 sm:col-span-3">
                <label className="text-xs text-neutral-600">Subjudul Seksi FAQ</label>
                <textarea
                  rows={2}
                  value={cfg.faq.subtitle}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      faq: { ...c.faq, subtitle: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-neutral-700">Daftar Pertanyaan</p>
              <button
                type="button"
                onClick={() => {
                  const nextFaq: FaqItem = {
                    id: `faq-${Date.now()}`,
                    question: '',
                    answer: '',
                  };
                  setSettings({ ...settings, faqs: [...settings.faqs, nextFaq] });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-neutral-200 rounded-md hover:border-neutral-400"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Tambah FAQ</span>
              </button>
            </div>
            <div className="divide-y divide-neutral-200">
              {settings.faqs.map((faq, idx) => (
                <div key={faq.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={faq.question}
                      onChange={(e) => {
                        const next = [...settings.faqs];
                        next[idx] = { ...next[idx], question: e.target.value };
                        setSettings({ ...settings, faqs: next });
                      }}
                      placeholder="Pertanyaan"
                      className="flex-1 px-3 py-1.5 text-sm font-medium border border-neutral-200 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          faqs: settings.faqs.filter((f) => f.id !== faq.id),
                        })
                      }
                      className="p-2 text-neutral-400 hover:text-red-600"
                      aria-label="Hapus FAQ"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={faq.answer}
                    onChange={(e) => {
                      const next = [...settings.faqs];
                      next[idx] = { ...next[idx], answer: e.target.value };
                      setSettings({ ...settings, faqs: next });
                    }}
                    placeholder="Jawaban"
                    className="w-full px-3 py-1.5 text-xs border border-neutral-200 rounded-md"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer & WhatsApp Template */}
          <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-900">Footer &amp; Pesan WhatsApp</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs text-neutral-600">
                  Deskripsi Footer (kosongkan untuk memakai Deskripsi SEO)
                </label>
                <textarea
                  rows={2}
                  value={cfg.footer.description}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      footer: { ...c.footer, description: e.target.value },
                    }))
                  }
                  placeholder="Deskripsi singkat di footer..."
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">Label Link Masuk di Footer</label>
                <input
                  type="text"
                  value={cfg.footer.loginLabel}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      footer: { ...c.footer, loginLabel: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-600">
                  Teks Hak Cipta (kosongkan untuk otomatis © Tahun Nama Website)
                </label>
                <input
                  type="text"
                  value={cfg.footer.copyrightText}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      footer: { ...c.footer, copyrightText: e.target.value },
                    }))
                  }
                  placeholder={`© ${new Date().getFullYear()} ${settings.siteName}`}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs text-neutral-600">
                  Template Pesan WhatsApp Otomatis (opsional — gunakan {'{site_name}'} dan {'{paket}'})
                </label>
                <textarea
                  rows={2}
                  value={cfg.footer.whatsappMessageTemplate}
                  onChange={(e) =>
                    updateLanding((c) => ({
                      ...c,
                      footer: { ...c.footer, whatsappMessageTemplate: e.target.value },
                    }))
                  }
                  placeholder="Contoh: Halo tim {site_name}, saya ingin tanya soal {paket}."
                  className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-md"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
