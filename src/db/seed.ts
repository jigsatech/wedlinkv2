import { eq, inArray, sql } from 'drizzle-orm';
import { db, ensureSchemaReady } from './index.ts';
import {
  galleryImages,
  guests,
  invitations,
  profiles,
  rsvps,
  siteSettings,
  themes,
} from './schema.ts';
import { EDITORIAL_ASSETS } from '../constants/assets.ts';
import { DEFAULT_LANDING_CONFIG } from '../lib/landingConfig.ts';
import type {
  CoupleData,
  GiftsData,
  LoveStoryItem,
  SectionConfig,
  WeddingEvent,
} from '../types/domain.ts';

let seedPromise: Promise<void> | null = null;

export const DEFAULT_WHATSAPP_TEMPLATE = `Yth. {nama_tamu},

Tanpa mengurangi rasa hormat, perkenankan kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara pernikahan kami:

*{mempelai}*

Informasi lengkap acara serta konfirmasi kehadiran dapat diakses melalui tautan berikut:
{link_undangan}

Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir untuk memberikan doa restu.

Terima kasih.`;

export const DEFAULT_SECTION_CONFIG: SectionConfig = {
  showCouple: true,
  showEvents: true,
  showCountdown: true,
  showLoveStory: true,
  showGallery: true,
  showGifts: true,
  showRsvp: true,
  showMusic: true,
};

export function createDefaultInvitationContent(
  groomNick = 'Raka',
  brideNick = 'Nadia',
): {
  coupleData: CoupleData;
  eventsData: WeddingEvent[];
  loveStory: LoveStoryItem[];
  giftsData: GiftsData;
} {
  const groomHandle = `${groomNick.toLowerCase().replace(/[^a-z0-9]/g, '') || 'raka'}mahendra`;
  const brideHandle = `${brideNick.toLowerCase().replace(/[^a-z0-9]/g, '') || 'nadia'}larasati`;
  return {
    coupleData: {
      groom: {
        nickname: groomNick,
        fullName: `${groomNick} Mahendra Putra`,
        fatherName: 'Bapak Ir. Hendra Wijaya',
        motherName: 'Ibu Ratna Kusuma',
        childOrder: 'Putra pertama dari',
        photoUrl: EDITORIAL_ASSETS.groomPortrait,
        instagram: groomHandle,
      },
      bride: {
        nickname: brideNick,
        fullName: `${brideNick} Larasati Putri`,
        fatherName: 'Bapak Drs. Bambang Santoso',
        motherName: 'Ibu Sri Wahyuni',
        childOrder: 'Putri kedua dari',
        photoUrl: EDITORIAL_ASSETS.bridePortrait,
        instagram: brideHandle,
      },
      openingQuote:
        'Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan-pasangan dari jenismu sendiri, agar kamu cenderung dan merasa tenteram kepadanya.',
      quoteSource: 'QS. Ar-Rum: 21',
      weddingDateLabel: 'Sabtu, 19 Juni 2027',
      city: 'Bandung, Jawa Barat',
    },
    eventsData: [
      {
        id: 'evt-akad',
        title: 'Akad Nikah',
        date: '2027-06-19',
        startTime: '08:00',
        endTime: '10:00',
        timezone: 'WIB',
        venueName: 'Pendopo Agung Villa Isola',
        address: 'Jl. Dr. Setiabudi No. 229, Isola, Kec. Sukasari, Kota Bandung',
        mapsUrl: 'https://maps.google.com/?q=Villa+Isola+Bandung',
      },
      {
        id: 'evt-resepsi',
        title: 'Resepsi Pernikahan',
        date: '2027-06-19',
        startTime: '11:30',
        endTime: '14:30',
        timezone: 'WIB',
        venueName: 'Taman Sangkuriang Glasshouse',
        address: 'Jl. Sangkuriang No. 12, Dago, Kecamatan Coblong, Kota Bandung',
        mapsUrl: 'https://maps.google.com/?q=Dago+Bandung',
      },
    ],
    loveStory: [
      {
        id: 'story-1',
        year: '2021',
        title: 'Pertemuan Pertama di Bandung',
        description:
          'Berawal dari sebuah diskusi buku arsitektur di ruang baca kecil kawasan Ciumbuleuit, percakapan singkat sore itu berlanjut menjadi persahabatan hangat.',
      },
      {
        id: 'story-2',
        year: '2023',
        title: 'Menyusuri Waktu Bersama',
        description:
          'Dari perjalanan lintas kota hingga berbagi rencana hidup sehari-hari, kami belajar bahwa rumah bukan sekadar tempat, melainkan orang yang berjalan di samping kita.',
      },
      {
        id: 'story-3',
        year: '2026',
        title: 'Lamaran Keluarga',
        description:
          'Di hadapan kedua keluarga besar, kami mengikat niat baik untuk memulai babak baru kehidupan dalam ikatan pernikahan yang sah.',
      },
    ],
    giftsData: {
      banks: [
        {
          id: 'bank-1',
          bankName: 'Bank Central Asia (BCA)',
          accountNumber: '2830194821',
          accountHolder: `${groomNick} Mahendra Putra`,
        },
        {
          id: 'bank-2',
          bankName: 'Bank Mandiri',
          accountNumber: '1310019284710',
          accountHolder: `${brideNick} Larasati Putri`,
        },
      ],
      qrisUrl: '',
      physicalAddress: 'Jl. Hegarmanah Tengah No. 18, Kec. Cidadap, Kota Bandung, 40141',
      recipientName: `${groomNick} & ${brideNick}`,
    },
  };
}

async function runSeed(): Promise<void> {
  await ensureSchemaReady();
  try {
    await db.execute(sql`
      ALTER TABLE public.themes
      ADD COLUMN IF NOT EXISTS editable_config jsonb
    `);
    await db.execute(sql`
      ALTER TABLE public.themes
      ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_themes_sort_order
      ON public.themes(sort_order ASC, created_at ASC)
    `);
    await db.execute(sql`
      ALTER TABLE public.site_settings
      ADD COLUMN IF NOT EXISTS landing_config jsonb
    `);
  } catch (_e) {}

  // 1. Seed Site Settings
  const existingSettings = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.id, 1))
    .limit(1);

  const isFreshDatabase = existingSettings.length === 0;

  if (isFreshDatabase) {
    await db
      .insert(siteSettings)
      .values({
        id: 1,
        siteName: 'JIGSA TECH',
        logoUrl: EDITORIAL_ASSETS.brandLogo,
        faviconUrl: EDITORIAL_ASSETS.brandLogo,
        seoDescription:
          'Layanan undangan pernikahan digital dengan pilihan tema siap pakai, tautan nama tamu personal untuk WhatsApp, amplop digital, dan rekap RSVP.',
        whatsappCs: '6281234567890',
        instagram: '@jigsatech.id',
        contactEmail: 'jigsatech@gmail.com',
        heroData: {
          headline: 'Buat undangan pernikahan yang rapi, personal, dan gampang dibagikan.',
          subheadline:
            'Pilih desain sesuai suasana acara, kirim tautan dengan nama masing-masing tamu lewat WhatsApp, dan pantau konfirmasi kehadiran dari satu dasbor.',
          ctaPrimary: 'Lihat Contoh Tema',
          ctaSecondary: 'Tanya via WhatsApp',
        },
        pricingPlans: [
          {
            id: 'plan-silver',
            name: 'Silver',
            audience: 'Untuk akad intim & resepsi keluarga',
            price: 149000,
            duration: 'Aktif 6 bulan',
            highlighted: false,
            features: [
              '1 template tema desain pilihan admin',
              'Hingga 150 nama tamu personal',
              'Detail acara, peta lokasi & Google Calendar',
              'Buku tamu & konfirmasi RSVP real-time',
              'Galeri hingga 6 foto pre-wedding',
            ],
          },
          {
            id: 'plan-gold',
            name: 'Gold',
            audience: 'Pilihan favorit calon pengantin',
            price: 279000,
            duration: 'Aktif 12 bulan',
            highlighted: true,
            features: [
              'Template tema premium pilihan admin',
              'Tamu personal & generator WhatsApp tanpa batas',
              'Amplop digital (rekening, QRIS & alamat kado)',
              'Lini masa Love Story & musik latar kustom',
              'Ekspor rekap RSVP ke CSV / Excel',
            ],
          },
          {
            id: 'plan-platinum',
            name: 'Platinum',
            audience: 'Untuk Wedding Organizer & fleksibilitas penuh',
            price: 499000,
            duration: 'Aktif selamanya',
            highlighted: false,
            features: [
              'Seluruh fitur paket Gold',
              'Bebas ganti template tema desain sendiri di Dasbor Client',
              'Galeri foto resolusi tinggi hingga 24 foto',
              'Asistensi input data & unggah media oleh tim',
              'Moderasi ucapan & pengelompokan tamu VIP',
            ],
          },
        ],
        faqs: [
          {
            id: 'faq-1',
            question: 'Bagaimana proses pemesanan dan aktivasi akun klien?',
            answer:
              'Setelah Anda memilih paket dan menghubungi tim kami melalui WhatsApp, admin akan langsung mendaftarkan akun klien beserta tautan undangan pilihan Anda. Anda segera menerima akses dasbor untuk mengisi detail acara secara mandiri.',
          },
          {
            id: 'faq-2',
            question: 'Apakah nama tamu bisa tampil berbeda di setiap tautan yang dikirim?',
            answer:
              'Ya. Di dalam Dasbor Klien tersedia fitur Buku Tamu & Generator Link. Cukup masukkan daftar nama tamu (bisa tempel banyak nama sekaligus), sistem otomatis membuat tautan personal (?to=Nama+Tamu) lengkap dengan tombol kirim langsung ke WhatsApp.',
          },
          {
            id: 'faq-3',
            question: 'Apakah saya masih bisa mengubah jadwal, foto, atau tema setelah undangan terbit?',
            answer:
              'Bisa kapan saja. Seluruh perubahan data mempelai, alamat acara, foto galeri, rekening amplop digital, hingga pergantian tema akan langsung diperbarui pada tautan undangan yang sama.',
          },
          {
            id: 'faq-4',
            question: 'Apakah foto yang diunggah akan membuat undangan lambat dibuka di ponsel?',
            answer:
              'Tidak. Sistem secara otomatis mengompresi foto di peramban sebelum diunggah agar ukuran berkas tetap ringan namun tajam saat dibuka tamu melalui jaringan seluler.',
          },
          {
            id: 'faq-5',
            question: 'Bagaimana cara melihat dan mengunduh rekap kehadiran (RSVP) tamu?',
            answer:
              'Seluruh konfirmasi kehadiran (Hadir, Tidak Hadir, Ragu) dan jumlah tamu langsung masuk ke menu Daftar RSVP di Dasbor Klien. Anda dapat memfilter status, memoderasi ucapan, dan mengekspornya ke berkas CSV untuk keperluan katering atau penerima tamu.',
          },
        ],
        landingConfig: DEFAULT_LANDING_CONFIG,
      })
      .onConflictDoNothing();
  } else if (existingSettings[0].contactEmail === 'halo@jigsatech.id') {
    await db
      .update(siteSettings)
      .set({ contactEmail: 'jigsatech@gmail.com', updatedAt: new Date() })
      .where(eq(siteSettings.id, 1));
  }

  // 2. Seed Themes
  const existingThemes = await db.select().from(themes);
  const themeMap = new Map<string, string>();
  for (const t of existingThemes) {
    themeMap.set(t.slug, t.id);
  }

  const defaultThemes = [
    {
      name: 'Lembah Mineral (Harvest Moon)',
      slug: 'lembah-mineral-harvestmoon',
      category: 'Animasi Interaktif',
      description:
        'Dunia lembah pastoral 2.5D interaktif ala Harvest Moon dengan karakter berjalan, kincir angin berputar, hewan ladang, musik pastoral, dan Kapel Bulu Biru.',
      thumbnailUrl: EDITORIAL_ASSETS.themeHarvestmoon,
      componentKey: 'harvestmoon-village',
      defaultColors: {
        bg: '#FBF2DC',
        surface: '#EEDCB8',
        text: '#3A2818',
        accent: '#4F8A4B',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Cherry Grove (Minecraft)',
      slug: 'cherry-grove-minecraft',
      category: 'Animasi Interaktif',
      description:
        'Dunia voxel 2.5D interaktif bertema Minecraft Cherry Grove dengan hotbar navigasi 5 slot, pohon sakura blok, rubah tidur, bijih berlian, dan piano ambient.',
      thumbnailUrl: EDITORIAL_ASSETS.themeMinecraft,
      componentKey: 'minecraft-voxel',
      defaultColors: {
        bg: '#FCEEF3',
        surface: '#F4DCE5',
        text: '#2B2420',
        accent: '#D86B94',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Lembah Senja II (Storybook)',
      slug: 'lembah-senja-2',
      category: 'Animasi Interaktif',
      description:
        'Petualangan taman botani cat air 2.5D edisi lengkap dengan karakter artikulasi halus, mini-map interaktif, sakura tepi danau, dan buku tamu mengambang.',
      thumbnailUrl: EDITORIAL_ASSETS.themeAnimasi2,
      componentKey: 'animasi-petualangan-2',
      defaultColors: {
        bg: '#FBF4EC',
        surface: '#EFE1D0',
        text: '#35271F',
        accent: '#C46F7D',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Lembah Senja I (Storybook)',
      slug: 'lembah-senja-1',
      category: 'Animasi Interaktif',
      description:
        'Undangan dunia cerita cat air 2.5D edisi klasik dengan kontrol geser lembut, gazebo tepi danau, narasi kisah cinta, dan musik ambient hangat.',
      thumbnailUrl: EDITORIAL_ASSETS.themeAnimasi1,
      componentKey: 'animasi-petualangan-1',
      defaultColors: {
        bg: '#FAF5EE',
        surface: '#ECE3D5',
        text: '#352A22',
        accent: '#B57B63',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Keraton Senja Jawa',
      slug: 'keraton-senja-jawa',
      category: 'Adat Nusantara',
      description:
        'Terinspirasi arsitektur Joglo, ukiran Gebyok, dan motif Wayang dalam palet Sogan Keraton serta mode Malam Kraton.',
      thumbnailUrl: EDITORIAL_ASSETS.themeJawa,
      componentKey: 'jawa-keraton',
      defaultColors: {
        bg: '#FAF3E6',
        surface: '#EFE0C7',
        text: '#332016',
        accent: '#C9953B',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Rumah Bapang Betawi',
      slug: 'rumah-bapang-betawi',
      category: 'Adat Nusantara',
      description:
        'Nuansa heritage Jakarta dengan ornamen Gigi Balang zamrud, aksen emas Surya Betawi, dan mode Malam Batavia.',
      thumbnailUrl: EDITORIAL_ASSETS.themeBetawi,
      componentKey: 'betawi-bapang',
      defaultColors: {
        bg: '#FDF6EA',
        surface: '#F2E2C7',
        text: '#3D241C',
        accent: '#146356',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Pura Senja Bali',
      slug: 'pura-senja-bali',
      category: 'Adat Nusantara',
      description:
        'Siluet Candi Bentar dan hangatnya batu terakota Ubud berpadu hijau zamrud dengan pilihan mode Purnama Nusa.',
      thumbnailUrl: EDITORIAL_ASSETS.themeBali,
      componentKey: 'bali-pura',
      defaultColors: {
        bg: '#FAF4E8',
        surface: '#EFE1C8',
        text: '#3B281E',
        accent: '#C99542',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Lentera Senja Kyoto',
      slug: 'lentera-senja-kyoto',
      category: 'Kultur & Kertas',
      description:
        'Estetika kertas sakura dan gerbang Torii dalam nuansa merah marun lembut serta mode Malam Indigo yang puitis.',
      thumbnailUrl: EDITORIAL_ASSETS.themeKyoto,
      componentKey: 'kyoto-sakura',
      defaultColors: {
        bg: '#FDF2F0',
        surface: '#F4D9D4',
        text: '#472329',
        accent: '#9B2C3E',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Alabaster Minimalist',
      slug: 'alabaster-minimalist',
      category: 'Minimalis',
      description:
        'Gaya quiet luxury editorial berpalet Alabaster Linen, Sand, Espresso, dan Warm Taupe dengan ruang kosong yang lapang.',
      thumbnailUrl: EDITORIAL_ASSETS.themeMinimalist,
      componentKey: 'minimalist-alabaster',
      defaultColors: {
        bg: '#FAF8F5',
        surface: '#F2EDE6',
        text: '#23201C',
        accent: '#9A8470',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Blush Editorial',
      slug: 'blush-editorial',
      category: 'Editorial',
      description:
        'Tata letak majalah editorial dua kontras berwarna Deep Sage dan Alabaster dengan aksen Berry Rose dan Blush Pink.',
      thumbnailUrl: EDITORIAL_ASSETS.themeBlush,
      componentKey: 'template-blush',
      defaultColors: {
        bg: '#F6F2E9',
        surface: '#2F4843',
        text: '#23201C',
        accent: '#8E2448',
      },
      defaultFont: 'Instrument Serif',
      isActive: true,
    },
    {
      name: 'Violet Heritage',
      slug: 'violet-heritage',
      category: 'Heritage',
      description:
        'Nuansa klasik anggun berpalet Royal Plum, Champagne Gold, dan Warm Ivory lengkap dengan ornamen bingkai lengkung.',
      thumbnailUrl: EDITORIAL_ASSETS.themeViolet,
      componentKey: 'template-violet',
      defaultColors: {
        bg: '#F5EFEA',
        surface: '#EADFE4',
        text: '#4A3E43',
        accent: '#7A3E5C',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Kala Ivory',
      slug: 'kala-ivory',
      category: 'Editorial',
      description:
        'Tipografi serif bergaya majalah cetak di atas kanvas gading hangat dengan tata letak asimetris yang lapang.',
      thumbnailUrl: EDITORIAL_ASSETS.themeIvory,
      componentKey: 'ivory-editorial',
      defaultColors: {
        bg: '#FAF8F5',
        surface: '#F2EDE4',
        text: '#1C1917',
        accent: '#8C6A4A',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Rimba Sage',
      slug: 'rimba-sage',
      category: 'Botanical',
      description:
        'Nuansa taman tropis bernada hijau sage lembut dan garis tipis organik untuk resepsi ruang terbuka.',
      thumbnailUrl: EDITORIAL_ASSETS.themeSage,
      componentKey: 'sage-botanical',
      defaultColors: {
        bg: '#F4F6F2',
        surface: '#E6ECE2',
        text: '#1D2921',
        accent: '#4A6351',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
    {
      name: 'Senja Nocturne',
      slug: 'senja-nocturne',
      category: 'Evening',
      description:
        'Keanggunan resepsi malam bernuansa batu gelap dan aksen sampanye hangat yang intim dan tenang.',
      thumbnailUrl: EDITORIAL_ASSETS.themeObsidian,
      componentKey: 'obsidian-evening',
      defaultColors: {
        bg: '#161513',
        surface: '#211F1C',
        text: '#F5F1E8',
        accent: '#C9A978',
      },
      defaultFont: 'Cormorant Garamond',
      isActive: true,
    },
  ];

  if (isFreshDatabase) {
    for (let idx = 0; idx < defaultThemes.length; idx++) {
      const t = defaultThemes[idx];
      if (!themeMap.has(t.slug)) {
        const [inserted] = await db
          .insert(themes)
          .values({ ...t, sortOrder: idx + 1 })
          .onConflictDoNothing()
          .returning();
        if (inserted) {
          themeMap.set(inserted.slug, inserted.id);
        }
      }
    }
  } else {
    // Idempotent initial sort_order backfill (1..N) if all themes still default to 0
    try {
      await db.execute(sql`
        WITH ordered AS (
          SELECT id, ROW_NUMBER() OVER (ORDER BY sort_order ASC, created_at ASC) AS new_pos
          FROM public.themes
        )
        UPDATE public.themes t
        SET sort_order = ordered.new_pos
        FROM ordered
        WHERE t.id = ordered.id
          AND NOT EXISTS (SELECT 1 FROM public.themes WHERE sort_order > 0)
      `);
    } catch (_e) {}
  }

  // 3. Seed Showcase Demo Account & Published Showcase Invitations (fresh database only)
  if (!isFreshDatabase) {
    await normalizeLegacyPlanTiers();
    return;
  }
  const showcaseEmail = 'showcase@jigsatech.id';
  let showcaseProfile = (
    await db
      .select()
      .from(profiles)
      .where(inArray(profiles.email, [showcaseEmail, 'showcase@seremoni.id']))
      .limit(1)
  )[0];

  if (!showcaseProfile) {
    const [created] = await db
      .insert(profiles)
      .values({
        email: showcaseEmail,
        fullName: 'Kurasi Editorial JIGSA TECH',
        phone: '6281234567890',
        role: 'client',
        planName: 'Platinum',
        isActive: true,
      })
      .onConflictDoNothing()
      .returning();
    showcaseProfile = created;
  }

  if (!showcaseProfile) {
    showcaseProfile = (
      await db
        .select()
        .from(profiles)
        .where(inArray(profiles.email, [showcaseEmail, 'showcase@seremoni.id']))
        .limit(1)
    )[0];
  }

  if (showcaseProfile) {
    const showcaseDefs = [
      {
        slug: 'nadia-raka-mineral',
        themeSlug: 'lembah-mineral-harvestmoon',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeHarvestmoon,
        city: 'Bogor Selatan',
        musicUrl: '',
        musicTitle: 'Melodi Pastoral Lembah Mineral',
      },
      {
        slug: 'nadia-raka-voxel',
        themeSlug: 'cherry-grove-minecraft',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeMinecraft,
        city: 'Cherry Grove, Bogor',
        musicUrl: '',
        musicTitle: 'Piano Ambient Cherry Grove',
      },
      {
        slug: 'bima-saraswati',
        themeSlug: 'lembah-senja-2',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeAnimasi2,
        city: 'Bandung, Jawa Barat',
        musicUrl: '',
        musicTitle: 'Senandung Lembah Senja',
      },
      {
        slug: 'gilang-citra',
        themeSlug: 'lembah-senja-1',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeAnimasi1,
        city: 'Yogyakarta',
        musicUrl: '',
        musicTitle: 'Melodi Taman Danau',
      },
      {
        slug: 'raden-ayu',
        themeSlug: 'keraton-senja-jawa',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeJawa,
        city: 'Yogyakarta',
        musicUrl: 'preset:lantunan-klasik',
        musicTitle: 'Lantunan Klasik — Kamar Dawai',
      },
      {
        slug: 'zaenal-fatimah',
        themeSlug: 'rumah-bapang-betawi',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeBetawi,
        city: 'Jakarta Selatan',
        musicUrl: 'preset:melodi-pagi',
        musicTitle: 'Melodi Pagi — Akustik Harpa',
      },
      {
        slug: 'putu-dewi',
        themeSlug: 'pura-senja-bali',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeBali,
        city: 'Ubud, Bali',
        musicUrl: 'preset:senja-teduh',
        musicTitle: 'Senja Teduh — Piano Minimalis',
      },
      {
        slug: 'kenji-hana',
        themeSlug: 'lentera-senja-kyoto',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeKyoto,
        city: 'Bandung, Jawa Barat',
        musicUrl: 'preset:senja-teduh',
        musicTitle: 'Senja Teduh — Piano Minimalis',
      },
      {
        slug: 'alya-raka',
        themeSlug: 'alabaster-minimalist',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeMinimalist,
        city: 'Jakarta Selatan',
        musicUrl: 'preset:melodi-pagi',
        musicTitle: 'Melodi Pagi — Akustik Harpa',
      },
      {
        slug: 'alya-bagas-blush',
        themeSlug: 'blush-editorial',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeBlush,
        city: 'Yogyakarta',
        musicUrl: 'preset:senja-teduh',
        musicTitle: 'Senja Teduh — Piano Minimalis',
      },
      {
        slug: 'nadia-pratama-violet',
        themeSlug: 'violet-heritage',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeViolet,
        city: 'Bogor, Jawa Barat',
        musicUrl: 'preset:lantunan-klasik',
        musicTitle: 'Lantunan Klasik — Kamar Dawai',
      },
      {
        slug: 'dimas-nadia',
        themeSlug: 'kala-ivory',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.heroCouple,
        city: 'Bandung, Jawa Barat',
        musicUrl: 'preset:melodi-pagi',
        musicTitle: 'Melodi Pagi — Akustik Harpa',
      },
      {
        slug: 'arya-kirana',
        themeSlug: 'rimba-sage',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeSage,
        city: 'Ubud, Bali',
        musicUrl: 'preset:senja-teduh',
        musicTitle: 'Senja Teduh — Piano Minimalis',
      },
      {
        slug: 'bagas-laras',
        themeSlug: 'senja-nocturne',
        groom: 'Raka',
        bride: 'Nadia',
        cover: EDITORIAL_ASSETS.themeObsidian,
        city: 'Jakarta Selatan',
        musicUrl: 'preset:lantunan-klasik',
        musicTitle: 'Lantunan Klasik — Kamar Dawai',
      },
    ];

    for (const def of showcaseDefs) {
      const existingInv = await db
        .select()
        .from(invitations)
        .where(eq(invitations.slug, def.slug))
        .limit(1);

      if (existingInv.length === 0) {
        const defaults = createDefaultInvitationContent(def.groom, def.bride);
        defaults.coupleData.city = def.city;
        const themeId = themeMap.get(def.themeSlug) ?? null;

        const [createdInv] = await db
          .insert(invitations)
          .values({
            userId: showcaseProfile.id,
            themeId,
            slug: def.slug,
            status: 'published',
            expiresAt: new Date('2028-12-31T23:59:59Z'),
            coverImageUrl: def.cover,
            coupleData: defaults.coupleData,
            eventsData: defaults.eventsData,
            loveStory: defaults.loveStory,
            giftsData: defaults.giftsData,
            musicUrl: def.musicUrl,
            musicTitle: def.musicTitle,
            whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
            sectionConfig: DEFAULT_SECTION_CONFIG,
          })
          .onConflictDoNothing()
          .returning();

        if (createdInv) {
          await db.insert(galleryImages).values([
            {
              invitationId: createdInv.id,
              imageUrl: EDITORIAL_ASSETS.heroCouple,
              caption: 'Sesi pagi di halaman batu',
              sortOrder: 1,
            },
            {
              invitationId: createdInv.id,
              imageUrl: EDITORIAL_ASSETS.themeIvory,
              caption: 'Detail kertas undangan dan pita sutra',
              sortOrder: 2,
            },
            {
              invitationId: createdInv.id,
              imageUrl: EDITORIAL_ASSETS.themeSage,
              caption: 'Rangkaian meja taman untuk makan siang',
              sortOrder: 3,
            },
            {
              invitationId: createdInv.id,
              imageUrl: EDITORIAL_ASSETS.themeObsidian,
              caption: 'Suasana jamuan lilin malam hari',
              sortOrder: 4,
            },
          ]);

          await db.insert(guests).values([
            {
              invitationId: createdInv.id,
              name: 'Bapak Budi Santoso & Keluarga',
              phone: '6281211112222',
              groupName: 'Keluarga Besar',
              isSent: true,
            },
            {
              invitationId: createdInv.id,
              name: 'Siti Rahmawati',
              phone: '6281322223333',
              groupName: 'Sahabat Kuliah',
              isSent: true,
            },
            {
              invitationId: createdInv.id,
              name: 'Andi Pratama',
              phone: '6281533334444',
              groupName: 'Rekan Kerja',
              isSent: false,
            },
          ]);

          await db.insert(rsvps).values([
            {
              invitationId: createdInv.id,
              guestName: 'Raka & Dinda',
              attendance: 'hadir',
              guestCount: 2,
              message:
                'Selamat menempuh hidup baru untuk kalian berdua. Semoga selalu saling menjaga dan dipenuhi kebahagiaan.',
              isVisible: true,
            },
            {
              invitationId: createdInv.id,
              guestName: 'Keluarga Besar Bapak Suryo',
              attendance: 'hadir',
              guestCount: 4,
              message:
                'InsyaAllah kami sekeluarga hadir tepat waktu saat Akad Nikah. Doa terbaik menyertai langkah baru kalian.',
              isVisible: true,
            },
            {
              invitationId: createdInv.id,
              guestName: 'Farah Nabila',
              attendance: 'ragu',
              guestCount: 1,
              message:
                'Masih menyesuaikan jadwal dinas luar kota, namun doa terbaik selalu untuk kalian berdua.',
              isVisible: true,
            },
          ]);
        }
      }
    }
  }
}

async function normalizeLegacyPlanTiers(): Promise<void> {
  // Idempotent normalization: rename legacy plan tiers (Esensial/Editorial/Eksklusif -> Silver/Gold/Platinum)
  await db.update(profiles).set({ planName: 'Silver' }).where(eq(profiles.planName, 'Esensial'));
  await db.update(profiles).set({ planName: 'Gold' }).where(eq(profiles.planName, 'Editorial'));
  await db.update(profiles).set({ planName: 'Platinum' }).where(eq(profiles.planName, 'Eksklusif'));

  const currentSettingsRow = (
    await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1)
  )[0];
  if (currentSettingsRow && Array.isArray(currentSettingsRow.pricingPlans)) {
    const legacyPlanRegex = /^(esensial|editorial|eksklusif)$/i;
    const needsPlanMigration = currentSettingsRow.pricingPlans.some(
      (p) =>
        legacyPlanRegex.test(String(p?.name || '').trim()) ||
        ['plan-esensial', 'plan-editorial', 'plan-eksklusif'].includes(String(p?.id || '')),
    );
    if (needsPlanMigration) {
      const migratedPlans = currentSettingsRow.pricingPlans.map((p) => {
        const lowerName = String(p?.name || '').trim().toLowerCase();
        if (lowerName === 'esensial' || p.id === 'plan-esensial') {
          return {
            ...p,
            id: 'plan-silver',
            name: 'Silver',
            features: (p.features || []).map((f) =>
              f.replace(/paket\s+esensial/gi, 'paket Silver').replace(/tema editorial standar/gi, 'template tema pilihan admin'),
            ),
          };
        }
        if (lowerName === 'editorial' || p.id === 'plan-editorial') {
          return {
            ...p,
            id: 'plan-gold',
            name: 'Gold',
            features: (p.features || []).map((f) =>
              f
                .replace(/paket\s+editorial/gi, 'paket Gold')
                .replace(/Akses seluruh katalog tema editorial/gi, 'Template tema premium pilihan admin'),
            ),
          };
        }
        if (lowerName === 'eksklusif' || p.id === 'plan-eksklusif') {
          return {
            ...p,
            id: 'plan-platinum',
            name: 'Platinum',
            features: (p.features || []).map((f) =>
              f
                .replace(/paket\s+editorial/gi, 'paket Gold')
                .replace(
                  /Kustomisasi tata letak & prioritas dukungan/gi,
                  'Bebas ganti template tema desain sendiri di Dasbor Client',
                ),
            ),
          };
        }
        return p;
      });
      await db
        .update(siteSettings)
        .set({ pricingPlans: migratedPlans, updatedAt: new Date() })
        .where(eq(siteSettings.id, 1));
    }
  }

  // Idempotent copy normalization: replace old default hero/SEO copy without overwriting custom admin edits
  if (currentSettingsRow) {
    const legacyHeadline = 'Undangan pernikahan digital yang tenang, hangat, dan berkesan.';
    const legacySeoPrefix = 'SMART DIGITAL SOLUTION — Platform undangan pernikahan digital bergaya editorial';
    const patch: Partial<typeof siteSettings.$inferInsert> = {};

    if (String(currentSettingsRow.heroData?.headline || '').trim() === legacyHeadline) {
      patch.heroData = {
        headline: 'Buat undangan pernikahan yang rapi, personal, dan gampang dibagikan.',
        subheadline:
          'Pilih desain sesuai suasana acara, kirim tautan dengan nama masing-masing tamu lewat WhatsApp, dan pantau konfirmasi kehadiran dari satu dasbor.',
        ctaPrimary: 'Lihat Contoh Tema',
        ctaSecondary: 'Tanya via WhatsApp',
      };
    }

    if (String(currentSettingsRow.seoDescription || '').trim().startsWith(legacySeoPrefix)) {
      patch.seoDescription =
        'Layanan undangan pernikahan digital dengan pilihan tema siap pakai, tautan nama tamu personal untuk WhatsApp, amplop digital, dan rekap RSVP.';
    }

    if (
      currentSettingsRow.landingConfig?.features?.imageUrl === EDITORIAL_ASSETS.heroCouple
    ) {
      patch.landingConfig = {
        ...currentSettingsRow.landingConfig,
        features: {
          ...currentSettingsRow.landingConfig.features,
          imageUrl: EDITORIAL_ASSETS.featuresShowcase,
        },
      };
    }

    if (Object.keys(patch).length > 0) {
      await db
        .update(siteSettings)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(siteSettings.id, 1));
    }
  }

  // Idempotent normalization: unify couple names across all catalog showcase demo invitations
  // (only affects demo invitations owned by the showcase demo profile, never real client invitations)
  const showcaseProfiles = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(inArray(profiles.email, ['showcase@jigsatech.id', 'showcase@seremoni.id']));
  const showcaseIds = showcaseProfiles.map((p) => p.id);
  if (showcaseIds.length > 0) {
    const demoInvs = await db
      .select()
      .from(invitations)
      .where(inArray(invitations.userId, showcaseIds));

    const uniform = createDefaultInvitationContent('Raka', 'Nadia');
    for (const inv of demoInvs) {
      const c = inv.coupleData || uniform.coupleData;
      const g = c.groom || uniform.coupleData.groom;
      const b = c.bride || uniform.coupleData.bride;
      const gifts = inv.giftsData || uniform.giftsData;
      const banks = Array.isArray(gifts.banks) ? gifts.banks : uniform.giftsData.banks;

      const needsCoupleUpdate =
        g.nickname !== 'Raka' ||
        g.fullName !== 'Raka Mahendra Putra' ||
        g.instagram !== 'rakamahendra' ||
        b.nickname !== 'Nadia' ||
        b.fullName !== 'Nadia Larasati Putri' ||
        b.instagram !== 'nadialarasati' ||
        gifts.recipientName !== 'Raka & Nadia' ||
        (banks[0] && banks[0].accountHolder !== 'Raka Mahendra Putra') ||
        (banks[1] && banks[1].accountHolder !== 'Nadia Larasati Putri');

      if (!needsCoupleUpdate) continue;

      const nextCouple: CoupleData = {
        ...c,
        groom: {
          ...g,
          nickname: 'Raka',
          fullName: 'Raka Mahendra Putra',
          fatherName: g.fatherName || 'Bapak Ir. Hendra Wijaya',
          motherName: g.motherName || 'Ibu Ratna Kusuma',
          childOrder: g.childOrder || 'Putra pertama dari',
          instagram: 'rakamahendra',
        },
        bride: {
          ...b,
          nickname: 'Nadia',
          fullName: 'Nadia Larasati Putri',
          fatherName: b.fatherName || 'Bapak Drs. Bambang Santoso',
          motherName: b.motherName || 'Ibu Sri Wahyuni',
          childOrder: b.childOrder || 'Putri kedua dari',
          instagram: 'nadialarasati',
        },
      };

      const nextBanks = banks.map((bk, idx) =>
        idx === 0
          ? { ...bk, accountHolder: 'Raka Mahendra Putra' }
          : idx === 1
            ? { ...bk, accountHolder: 'Nadia Larasati Putri' }
            : bk,
      );

      const nextGifts: GiftsData = {
        ...gifts,
        recipientName: 'Raka & Nadia',
        banks: nextBanks,
      };

      await db
        .update(invitations)
        .set({
          coupleData: nextCouple,
          giftsData: nextGifts,
          updatedAt: new Date(),
        })
        .where(eq(invitations.id, inv.id));
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      console.error('Lazy seed error:', err);
      throw err;
    });
  }
  await seedPromise;
}
