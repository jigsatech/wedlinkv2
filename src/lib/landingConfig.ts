import { EDITORIAL_ASSETS } from '../constants/assets.ts';
import type { LandingConfig } from '../types/domain.ts';

export const DEFAULT_LANDING_CONFIG: LandingConfig = {
  palette: {
    bg: '#FAF8F5',
    surface: '#F4F0E9',
    text: '#1C1917',
    mutedText: '#57534E',
    accent: '#8C6A4A',
  },
  header: {
    navCatalogLabel: 'Katalog Tema',
    navPricingLabel: 'Paket Harga',
    navFeaturesLabel: 'Keunggulan',
    navFaqLabel: 'Tanya Jawab',
    loginButtonLabel: 'Masuk Akun',
  },
  hero: {
    showSection: true,
    eyebrow: 'Undangan Pernikahan Digital',
    highlights: [
      {
        id: 'hl-1',
        title: 'Pilihan Desain',
        description: 'Tema adat, minimalis, dan interaktif siap pakai',
      },
      {
        id: 'hl-2',
        title: 'Nama Tamu Otomatis',
        description: 'Tautan khusus tiap tamu siap kirim ke WhatsApp',
      },
      {
        id: 'hl-3',
        title: 'Bisa Diedit Sendiri',
        description: 'Ubah jadwal, foto, dan rekening kapan saja',
      },
    ],
    showPhonePreview: true,
    phoneTopLabel: 'Undangan Pernikahan',
    phoneGuestIntro: 'Kepada Yth. Bapak/Ibu/Saudara/i',
    phoneSampleGuest: 'Budi Santoso & Keluarga',
    phoneSampleDate: 'Sabtu, 19 Juni 2027',
    phoneCtaLabel: 'Lihat Contoh Undangan',
  },
  catalog: {
    showSection: true,
    eyebrow: 'Katalog Tema',
    title: 'Pilih karakter visual yang selaras dengan suasana hari bahagia Anda',
    demoButtonLabel: 'Lihat Demo',
    orderButtonLabel: 'Pesan Tema Ini',
  },
  features: {
    showSection: true,
    eyebrow: 'Fitur Utama',
    title: 'Semua kebutuhan undangan di satu tempat',
    subtitle:
      'Praktis dipakai calon pengantin maupun wedding organizer, dan tetap ringan dibuka di ponsel tamu.',
    imageUrl: EDITORIAL_ASSETS.featuresShowcase,
    items: [
      {
        id: 'feat-1',
        title: 'Tautan personal untuk setiap tamu',
        description:
          'Masukkan daftar tamu satu per satu atau tempel sekaligus. Sistem langsung membuat tautan unik (?to=Nama+Tamu) yang siap dikirim lewat WhatsApp.',
      },
      {
        id: 'feat-2',
        title: 'Buku tamu & rekap kehadiran langsung',
        description:
          'Ucapan doa, status kehadiran (Hadir, Tidak Hadir, atau Ragu), serta jumlah tamu otomatis tercatat dan bisa diunduh ke berkas CSV untuk katering.',
      },
      {
        id: 'feat-3',
        title: 'Amplop digital & alamat kado fisik',
        description:
          'Tampilkan nomor rekening bank atau e-wallet dengan tombol salin cepat, gambar QRIS, serta alamat pengiriman hadiah fisik secara rapi.',
      },
      {
        id: 'feat-4',
        title: 'Bisa diperbarui kapan saja dari dasbor',
        description:
          'Ubah jadwal akad, foto galeri, urutan kisah cinta, musik latar, hingga tema undangan tanpa mengganti tautan yang sudah dibagikan.',
      },
    ],
  },
  pricing: {
    showSection: true,
    eyebrow: 'Paket & Harga',
    title: 'Harga jelas, bayar sekali per acara',
    subtitle:
      'Pilih paket yang sesuai kebutuhan. Setelah pemesanan dikonfirmasi, akun dasbor langsung aktif dan siap diisi.',
    ctaPrefix: 'Pesan Paket',
  },
  faq: {
    showSection: true,
    eyebrow: 'Tanya Jawab',
    title: 'Pertanyaan yang sering diajukan',
    subtitle: 'Ada pertanyaan soal tema atau cara pemesanan? Langsung tanya tim kami lewat WhatsApp.',
    ctaLabel: 'Chat WhatsApp',
  },
  footer: {
    description: '',
    loginLabel: 'Masuk Akun',
    copyrightText: '',
    whatsappMessageTemplate: '',
  },
};

function sanitizeHexColor(val: unknown, fallback: string): string {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

export function mergeLandingConfig(raw?: Partial<LandingConfig> | null): LandingConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<LandingConfig>;
  return {
    palette: {
      bg: sanitizeHexColor(r.palette?.bg, DEFAULT_LANDING_CONFIG.palette.bg),
      surface: sanitizeHexColor(r.palette?.surface, DEFAULT_LANDING_CONFIG.palette.surface),
      text: sanitizeHexColor(r.palette?.text, DEFAULT_LANDING_CONFIG.palette.text),
      mutedText: sanitizeHexColor(r.palette?.mutedText, DEFAULT_LANDING_CONFIG.palette.mutedText),
      accent: sanitizeHexColor(r.palette?.accent, DEFAULT_LANDING_CONFIG.palette.accent),
    },
    header: {
      navCatalogLabel:
        typeof r.header?.navCatalogLabel === 'string' && r.header.navCatalogLabel.trim()
          ? r.header.navCatalogLabel
          : DEFAULT_LANDING_CONFIG.header.navCatalogLabel,
      navPricingLabel:
        typeof r.header?.navPricingLabel === 'string' && r.header.navPricingLabel.trim()
          ? r.header.navPricingLabel
          : DEFAULT_LANDING_CONFIG.header.navPricingLabel,
      navFeaturesLabel:
        typeof r.header?.navFeaturesLabel === 'string' && r.header.navFeaturesLabel.trim()
          ? r.header.navFeaturesLabel
          : DEFAULT_LANDING_CONFIG.header.navFeaturesLabel,
      navFaqLabel:
        typeof r.header?.navFaqLabel === 'string' && r.header.navFaqLabel.trim()
          ? r.header.navFaqLabel
          : DEFAULT_LANDING_CONFIG.header.navFaqLabel,
      loginButtonLabel:
        typeof r.header?.loginButtonLabel === 'string' && r.header.loginButtonLabel.trim()
          ? r.header.loginButtonLabel
          : DEFAULT_LANDING_CONFIG.header.loginButtonLabel,
    },
    hero: {
      showSection:
        typeof r.hero?.showSection === 'boolean'
          ? r.hero.showSection
          : DEFAULT_LANDING_CONFIG.hero.showSection,
      eyebrow:
        typeof r.hero?.eyebrow === 'string'
          ? r.hero.eyebrow
          : DEFAULT_LANDING_CONFIG.hero.eyebrow,
      highlights: Array.isArray(r.hero?.highlights)
        ? r.hero.highlights.map((h, i) => ({
            id: String(h?.id || `hl-${i + 1}`),
            title: String(h?.title || ''),
            description: String(h?.description || ''),
          }))
        : DEFAULT_LANDING_CONFIG.hero.highlights,
      showPhonePreview:
        typeof r.hero?.showPhonePreview === 'boolean'
          ? r.hero.showPhonePreview
          : DEFAULT_LANDING_CONFIG.hero.showPhonePreview,
      phoneTopLabel:
        typeof r.hero?.phoneTopLabel === 'string'
          ? r.hero.phoneTopLabel
          : DEFAULT_LANDING_CONFIG.hero.phoneTopLabel,
      phoneGuestIntro:
        typeof r.hero?.phoneGuestIntro === 'string'
          ? r.hero.phoneGuestIntro
          : DEFAULT_LANDING_CONFIG.hero.phoneGuestIntro,
      phoneSampleGuest:
        typeof r.hero?.phoneSampleGuest === 'string'
          ? r.hero.phoneSampleGuest
          : DEFAULT_LANDING_CONFIG.hero.phoneSampleGuest,
      phoneSampleDate:
        typeof r.hero?.phoneSampleDate === 'string'
          ? r.hero.phoneSampleDate
          : DEFAULT_LANDING_CONFIG.hero.phoneSampleDate,
      phoneCtaLabel:
        typeof r.hero?.phoneCtaLabel === 'string'
          ? r.hero.phoneCtaLabel
          : DEFAULT_LANDING_CONFIG.hero.phoneCtaLabel,
    },
    catalog: {
      showSection:
        typeof r.catalog?.showSection === 'boolean'
          ? r.catalog.showSection
          : DEFAULT_LANDING_CONFIG.catalog.showSection,
      eyebrow:
        typeof r.catalog?.eyebrow === 'string'
          ? r.catalog.eyebrow
          : DEFAULT_LANDING_CONFIG.catalog.eyebrow,
      title:
        typeof r.catalog?.title === 'string'
          ? r.catalog.title
          : DEFAULT_LANDING_CONFIG.catalog.title,
      demoButtonLabel:
        typeof r.catalog?.demoButtonLabel === 'string'
          ? r.catalog.demoButtonLabel
          : DEFAULT_LANDING_CONFIG.catalog.demoButtonLabel,
      orderButtonLabel:
        typeof r.catalog?.orderButtonLabel === 'string'
          ? r.catalog.orderButtonLabel
          : DEFAULT_LANDING_CONFIG.catalog.orderButtonLabel,
    },
    features: {
      showSection:
        typeof r.features?.showSection === 'boolean'
          ? r.features.showSection
          : DEFAULT_LANDING_CONFIG.features.showSection,
      eyebrow:
        typeof r.features?.eyebrow === 'string'
          ? r.features.eyebrow
          : DEFAULT_LANDING_CONFIG.features.eyebrow,
      title:
        typeof r.features?.title === 'string'
          ? r.features.title
          : DEFAULT_LANDING_CONFIG.features.title,
      subtitle:
        typeof r.features?.subtitle === 'string'
          ? r.features.subtitle
          : DEFAULT_LANDING_CONFIG.features.subtitle,
      imageUrl:
        typeof r.features?.imageUrl === 'string' && r.features.imageUrl.trim()
          ? r.features.imageUrl
          : DEFAULT_LANDING_CONFIG.features.imageUrl,
      items: Array.isArray(r.features?.items)
        ? r.features.items.map((item, i) => ({
            id: String(item?.id || `feat-${i + 1}`),
            title: String(item?.title || ''),
            description: String(item?.description || ''),
          }))
        : DEFAULT_LANDING_CONFIG.features.items,
    },
    pricing: {
      showSection:
        typeof r.pricing?.showSection === 'boolean'
          ? r.pricing.showSection
          : DEFAULT_LANDING_CONFIG.pricing.showSection,
      eyebrow:
        typeof r.pricing?.eyebrow === 'string'
          ? r.pricing.eyebrow
          : DEFAULT_LANDING_CONFIG.pricing.eyebrow,
      title:
        typeof r.pricing?.title === 'string'
          ? r.pricing.title
          : DEFAULT_LANDING_CONFIG.pricing.title,
      subtitle:
        typeof r.pricing?.subtitle === 'string'
          ? r.pricing.subtitle
          : DEFAULT_LANDING_CONFIG.pricing.subtitle,
      ctaPrefix:
        typeof r.pricing?.ctaPrefix === 'string'
          ? r.pricing.ctaPrefix
          : DEFAULT_LANDING_CONFIG.pricing.ctaPrefix,
    },
    faq: {
      showSection:
        typeof r.faq?.showSection === 'boolean'
          ? r.faq.showSection
          : DEFAULT_LANDING_CONFIG.faq.showSection,
      eyebrow:
        typeof r.faq?.eyebrow === 'string'
          ? r.faq.eyebrow
          : DEFAULT_LANDING_CONFIG.faq.eyebrow,
      title:
        typeof r.faq?.title === 'string' ? r.faq.title : DEFAULT_LANDING_CONFIG.faq.title,
      subtitle:
        typeof r.faq?.subtitle === 'string'
          ? r.faq.subtitle
          : DEFAULT_LANDING_CONFIG.faq.subtitle,
      ctaLabel:
        typeof r.faq?.ctaLabel === 'string'
          ? r.faq.ctaLabel
          : DEFAULT_LANDING_CONFIG.faq.ctaLabel,
    },
    footer: {
      description:
        typeof r.footer?.description === 'string'
          ? r.footer.description
          : DEFAULT_LANDING_CONFIG.footer.description,
      loginLabel:
        typeof r.footer?.loginLabel === 'string' && r.footer.loginLabel.trim()
          ? r.footer.loginLabel
          : DEFAULT_LANDING_CONFIG.footer.loginLabel,
      copyrightText:
        typeof r.footer?.copyrightText === 'string'
          ? r.footer.copyrightText
          : DEFAULT_LANDING_CONFIG.footer.copyrightText,
      whatsappMessageTemplate:
        typeof r.footer?.whatsappMessageTemplate === 'string'
          ? r.footer.whatsappMessageTemplate
          : DEFAULT_LANDING_CONFIG.footer.whatsappMessageTemplate,
    },
  };
}
