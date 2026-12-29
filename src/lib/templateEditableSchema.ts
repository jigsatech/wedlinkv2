import type { EditableFieldItem, ThemeEditableConfig } from '../types/domain.ts';

function item(
  path: string,
  kind: 'text' | 'image',
  label: string,
  section: string,
  sampleText?: string,
  sampleImageUrl?: string,
  enabled = true,
): EditableFieldItem {
  return {
    path,
    kind,
    label,
    section,
    enabled,
    ...(sampleText ? { sampleText } : {}),
    ...(sampleImageUrl ? { sampleImageUrl } : {}),
  };
}

const CORE_COUPLE_TEXT_FIELDS: EditableFieldItem[] = [
  item('coupleData.groom.nickname', 'text', 'Nama Panggilan Mempelai Pria', 'Mempelai Pria', 'Raka'),
  item('coupleData.groom.fullName', 'text', 'Nama Lengkap & Gelar Mempelai Pria', 'Mempelai Pria', 'Raka Mahendra Putra'),
  item('coupleData.groom.childOrder', 'text', 'Urutan Anak Mempelai Pria', 'Mempelai Pria', 'Putra pertama dari'),
  item('coupleData.groom.fatherName', 'text', 'Nama Ayah Mempelai Pria', 'Mempelai Pria', 'Bapak Ir. Hendra Wijaya'),
  item('coupleData.groom.motherName', 'text', 'Nama Ibu Mempelai Pria', 'Mempelai Pria', 'Ibu Ratna Kusuma'),
  item('coupleData.groom.instagram', 'text', 'Instagram Mempelai Pria', 'Mempelai Pria', 'rakamahendra'),
  item('coupleData.bride.nickname', 'text', 'Nama Panggilan Mempelai Wanita', 'Mempelai Wanita', 'Nadia'),
  item('coupleData.bride.fullName', 'text', 'Nama Lengkap & Gelar Mempelai Wanita', 'Mempelai Wanita', 'Nadia Larasati Putri'),
  item('coupleData.bride.childOrder', 'text', 'Urutan Anak Mempelai Wanita', 'Mempelai Wanita', 'Putri kedua dari'),
  item('coupleData.bride.fatherName', 'text', 'Nama Ayah Mempelai Wanita', 'Mempelai Wanita', 'Bapak Drs. Bambang Santoso'),
  item('coupleData.bride.motherName', 'text', 'Nama Ibu Mempelai Wanita', 'Mempelai Wanita', 'Ibu Sri Wahyuni'),
  item('coupleData.bride.instagram', 'text', 'Instagram Mempelai Wanita', 'Mempelai Wanita', 'nadialarasati'),
];

const CORE_QUOTE_DATE_TEXT_FIELDS: EditableFieldItem[] = [
  item('coupleData.weddingDateLabel', 'text', 'Label Tanggal di Sampul', 'Sampul & Info', 'Sabtu, 19 Juni 2027'),
  item('coupleData.city', 'text', 'Kota / Lokasi Acara', 'Sampul & Info', 'Bandung, Jawa Barat'),
  item('coupleData.openingQuote', 'text', 'Kutipan Pembuka / Ayat Suci', 'Kutipan', 'Dan di antara tanda-tanda kekuasaan-Nya...'),
  item('coupleData.quoteSource', 'text', 'Sumber Kutipan', 'Kutipan', 'QS. Ar-Rum: 21'),
];

const CORE_GIFT_TEXT_FIELDS: EditableFieldItem[] = [
  item('giftsData.intro', 'text', 'Kalimat Pengantar Tanda Kasih', 'Amplop Digital', 'Doa restu Anda merupakan karunia terindah bagi kami...'),
  item('giftsData.banks', 'text', 'Daftar Rekening Bank & E-Wallet', 'Amplop Digital', 'Nama Bank, No. Rekening & Atas Nama'),
  item('giftsData.recipientName', 'text', 'Nama Penerima Kado Fisik', 'Amplop Digital', 'Raka & Nadia'),
  item('giftsData.physicalAddress', 'text', 'Alamat Kirim Kado Fisik', 'Amplop Digital', 'Jl. Hegarmanah Tengah No. 18, Bandung'),
];

const CORE_GIFT_IMAGE_FIELDS: EditableFieldItem[] = [
  item('giftsData.qrisUrl', 'image', 'Gambar Kode QRIS', 'Amplop Digital'),
];

const REACT_EDITORIAL_KEYS = new Set(['ivory-editorial', 'sage-botanical', 'obsidian-evening']);
const ADVENTURE_KEYS = new Set([
  'harvestmoon-village',
  'minecraft-voxel',
  'animasi-petualangan-2',
  'animasi-petualangan-1',
]);
const STAGE_KEYS = new Set(['jawa-keraton', 'betawi-bapang', 'bali-pura', 'kyoto-sakura']);

export function getBuiltinTemplateEditableFields(componentKey: string): EditableFieldItem[] {
  if (REACT_EDITORIAL_KEYS.has(componentKey)) {
    return [
      item('coverImageUrl', 'image', 'Foto Sampul / Hero Utama', 'Sampul & Tampilan'),
      item('coupleData.groom.photoUrl', 'image', 'Foto Profil Mempelai Pria', 'Mempelai Pria'),
      item('coupleData.bride.photoUrl', 'image', 'Foto Profil Mempelai Wanita', 'Mempelai Wanita'),
      item('gallery', 'image', 'Galeri Foto Pre-Wedding', 'Galeri Foto'),
      ...CORE_GIFT_IMAGE_FIELDS,

      ...CORE_COUPLE_TEXT_FIELDS,
      ...CORE_QUOTE_DATE_TEXT_FIELDS,
      item('coupleData.greetingText', 'text', 'Salam Pembuka Undangan', 'Teks Tambahan', "Assalamu'alaikum Wr. Wb."),
      item('coupleData.heroSubtitle', 'text', 'Subjudul Sampul / Pembuka', 'Sampul & Info', 'Merangkai kasih dalam ikatan suci pernikahan'),
      item('coupleData.dressCodeNote', 'text', 'Catatan Dress Code & Adab', 'Acara', 'Mohon mengenakan busana nuansa earth tone'),
      item('coupleData.liveStreamUrl', 'text', 'Tautan Live Streaming', 'Acara', 'https://youtube.com/live/...'),
      item('coupleData.igFilterUrl', 'text', 'Tautan Filter / Bingkai Instagram', 'Acara', 'https://instagram.com/ar/...'),
      item('eventsData', 'text', 'Jadwal Acara (Akad, Resepsi, Lokasi, Dress Code & Rundown)', 'Jadwal Acara', 'Akad Nikah & Resepsi Pernikahan'),
      item('loveStory', 'text', 'Lini Masa Love Story (Tahun, Judul & Cerita)', 'Cerita Cinta', 'Pertemuan Pertama — Lamaran Keluarga'),
      ...CORE_GIFT_TEXT_FIELDS,
    ];
  }

  if (ADVENTURE_KEYS.has(componentKey)) {
    return [
      item('gallery', 'image', 'Galeri Foto (Modal Galeri Dunia 2.5D)', 'Galeri Foto'),
      item('loveStory.photoUrl', 'image', 'Foto Momen di Lini Masa Love Story', 'Cerita Cinta'),
      ...CORE_GIFT_IMAGE_FIELDS,

      ...CORE_COUPLE_TEXT_FIELDS,
      ...CORE_QUOTE_DATE_TEXT_FIELDS,
      item('eventsData', 'text', 'Jadwal Acara (Kapel / Balai Pertemuan)', 'Jadwal Acara', 'Akad Nikah & Resepsi'),
      item('loveStory', 'text', 'Cerita Cinta (Chapter / Tahun, Judul & Kisah)', 'Cerita Cinta', 'Chapter I — Pertemuan Pertama'),
      ...CORE_GIFT_TEXT_FIELDS,
    ];
  }

  if (STAGE_KEYS.has(componentKey)) {
    return [
      item('gallery', 'image', 'Galeri Foto (Grid Galeri Panggung 2.5D)', 'Galeri Foto'),
      ...CORE_GIFT_IMAGE_FIELDS,

      item('coupleData.groom.nickname', 'text', 'Nama Panggilan Mempelai Pria', 'Mempelai Pria', 'Raka'),
      item('coupleData.groom.fullName', 'text', 'Nama Lengkap Mempelai Pria', 'Mempelai Pria', 'Raka Mahendra Putra'),
      item('coupleData.groom.childOrder', 'text', 'Urutan Anak Mempelai Pria', 'Mempelai Pria', 'Putra pertama dari'),
      item('coupleData.groom.fatherName', 'text', 'Nama Ayah Mempelai Pria', 'Mempelai Pria', 'Bapak Ir. Hendra Wijaya'),
      item('coupleData.groom.motherName', 'text', 'Nama Ibu Mempelai Pria', 'Mempelai Pria', 'Ibu Ratna Kusuma'),
      item('coupleData.bride.nickname', 'text', 'Nama Panggilan Mempelai Wanita', 'Mempelai Wanita', 'Nadia'),
      item('coupleData.bride.fullName', 'text', 'Nama Lengkap Mempelai Wanita', 'Mempelai Wanita', 'Nadia Larasati Putri'),
      item('coupleData.bride.childOrder', 'text', 'Urutan Anak Mempelai Wanita', 'Mempelai Wanita', 'Putri kedua dari'),
      item('coupleData.bride.fatherName', 'text', 'Nama Ayah Mempelai Wanita', 'Mempelai Wanita', 'Bapak Drs. Bambang Santoso'),
      item('coupleData.bride.motherName', 'text', 'Nama Ibu Mempelai Wanita', 'Mempelai Wanita', 'Ibu Sri Wahyuni'),

      ...CORE_QUOTE_DATE_TEXT_FIELDS,
      item('coupleData.greetingText', 'text', 'Salam Pembuka Adat / Cover', 'Teks Panggung', "Assalamu'alaikum / Rahayu"),
      item('coupleData.closingGreeting', 'text', 'Salam Penutup Adat', 'Teks Panggung', "Wassalamu'alaikum / Matur Nuwun"),
      item('coupleData.closingMessage', 'text', 'Pesan & Doa Penutup', 'Teks Panggung', 'Merupakan kehormatan bagi kami...'),
      item('eventsData', 'text', 'Jadwal Acara & Lokasi Panggung', 'Jadwal Acara', 'Akad Nikah & Resepsi'),
      ...CORE_GIFT_TEXT_FIELDS,
    ];
  }

  if (componentKey === 'minimalist-alabaster') {
    return [
      item('coverImageUrl', 'image', 'Foto Sampul / Hero Utama', 'Sampul & Tampilan'),
      item('coupleData.groom.photoUrl', 'image', 'Foto Profil Mempelai Pria', 'Mempelai Pria'),
      item('coupleData.bride.photoUrl', 'image', 'Foto Profil Mempelai Wanita', 'Mempelai Wanita'),
      item('gallery', 'image', 'Galeri Foto Pre-Wedding', 'Galeri Foto'),
      ...CORE_GIFT_IMAGE_FIELDS,

      ...CORE_COUPLE_TEXT_FIELDS,
      ...CORE_QUOTE_DATE_TEXT_FIELDS,
      item('eventsData', 'text', 'Jadwal Acara', 'Jadwal Acara', 'Akad Nikah & Resepsi'),
      item('loveStory', 'text', 'Lini Masa Love Story', 'Cerita Cinta', 'Kisah perjalanan cinta'),
      ...CORE_GIFT_TEXT_FIELDS,
    ];
  }

  if (componentKey === 'template-blush') {
    return [
      item('coverImageUrl', 'image', 'Foto Sampul / Hero Utama', 'Sampul & Tampilan'),
      item('coupleData.groom.photoUrl', 'image', 'Foto Profil Mempelai Pria', 'Mempelai Pria'),
      item('coupleData.bride.photoUrl', 'image', 'Foto Profil Mempelai Wanita', 'Mempelai Wanita'),
      item('gallery', 'image', 'Galeri Foto Pre-Wedding', 'Galeri Foto'),
      ...CORE_GIFT_IMAGE_FIELDS,

      ...CORE_COUPLE_TEXT_FIELDS,
      ...CORE_QUOTE_DATE_TEXT_FIELDS,
      item('coupleData.greetingText', 'text', 'Kicker / Salam Pembuka Sampul', 'Sampul & Info', 'Edisi Pernikahan'),
      item('coupleData.heroSubtitle', 'text', 'Subjudul Pembuka Undangan', 'Sampul & Info', 'Mengundang Anda merayakan hari bahagia kami'),
      item('coupleData.dressCodeNote', 'text', 'Catatan Dress Code', 'Acara', 'Earth tone & busana formal rapi'),
      item('coupleData.liveStreamUrl', 'text', 'Tautan Live Streaming', 'Acara', 'https://youtube.com/live/...'),
      item('coupleData.igFilterUrl', 'text', 'Tautan Filter / Bingkai Instagram', 'Acara', 'https://instagram.com/ar/...'),
      item('coupleData.coHosts', 'text', 'Turut Mengundang (Keluarga)', 'Penutup', 'Keluarga Besar Mempelai'),
      item('coupleData.closingMessage', 'text', 'Pesan Penutup & Ucapan Terima Kasih', 'Penutup', 'Terima kasih atas doa restu Anda'),
      item('eventsData', 'text', 'Jadwal Acara & Susunan Rundown', 'Jadwal Acara', 'Akad Nikah & Resepsi'),
      item('loveStory', 'text', 'Lini Masa Love Story', 'Cerita Cinta', 'Kisah perjalanan cinta'),
      ...CORE_GIFT_TEXT_FIELDS,
    ];
  }

  if (componentKey === 'template-violet') {
    return [
      item('coverImageUrl', 'image', 'Foto Sampul / Hero Utama', 'Sampul & Tampilan'),
      item('coupleData.groom.photoUrl', 'image', 'Foto Profil Mempelai Pria', 'Mempelai Pria'),
      item('coupleData.bride.photoUrl', 'image', 'Foto Profil Mempelai Wanita', 'Mempelai Wanita'),
      item('gallery', 'image', 'Galeri Foto Pre-Wedding', 'Galeri Foto'),
      ...CORE_GIFT_IMAGE_FIELDS,

      ...CORE_COUPLE_TEXT_FIELDS,
      item('coupleData.weddingDateLabel', 'text', 'Label Tanggal di Sampul', 'Sampul & Info', 'Sabtu, 19 Juni 2027'),
      item('coupleData.openingQuote', 'text', 'Kutipan Pembuka / Ayat Suci', 'Kutipan', 'Dan di antara tanda-tanda kekuasaan-Nya...'),
      item('coupleData.quoteSource', 'text', 'Sumber Kutipan', 'Kutipan', 'QS. Ar-Rum: 21'),
      item('coupleData.greetingText', 'text', 'Kicker / Salam Pembuka Sampul', 'Sampul & Info', 'Undangan Pernikahan'),
      item('coupleData.heroSubtitle', 'text', 'Subjudul Pembuka Undangan', 'Sampul & Info', 'Mengundang Anda merayakan hari bahagia kami'),
      item('coupleData.dressCodeNote', 'text', 'Catatan Dress Code', 'Acara', 'Busana formal & sopan'),
      item('coupleData.liveStreamUrl', 'text', 'Tautan Live Streaming', 'Acara', 'https://youtube.com/live/...'),
      item('coupleData.igFilterUrl', 'text', 'Tautan Filter / Bingkai Instagram', 'Acara', 'https://instagram.com/ar/...'),
      item('coupleData.coHosts', 'text', 'Turut Mengundang (Keluarga)', 'Penutup', 'Keluarga Besar Mempelai'),
      item('coupleData.closingMessage', 'text', 'Pesan Penutup & Ucapan Terima Kasih', 'Penutup', 'Terima kasih atas doa restu Anda'),
      item('eventsData', 'text', 'Jadwal Acara & Susunan Rundown', 'Jadwal Acara', 'Akad Nikah & Resepsi'),
      item('loveStory', 'text', 'Lini Masa Love Story', 'Cerita Cinta', 'Kisah perjalanan cinta'),
      ...CORE_GIFT_TEXT_FIELDS,
    ];
  }

  // Fallback for unknown or generic custom ZIP themes
  return [
    item('coverImageUrl', 'image', 'Foto Sampul / Hero Utama', 'Sampul & Tampilan'),
    item('coupleData.groom.photoUrl', 'image', 'Foto Mempelai Pria', 'Mempelai Pria'),
    item('coupleData.bride.photoUrl', 'image', 'Foto Mempelai Wanita', 'Mempelai Wanita'),
    item('gallery', 'image', 'Galeri Foto Pre-Wedding', 'Galeri Foto'),
    ...CORE_GIFT_IMAGE_FIELDS,
    ...CORE_COUPLE_TEXT_FIELDS,
    ...CORE_QUOTE_DATE_TEXT_FIELDS,
    item('coupleData.greetingText', 'text', 'Salam Pembuka', 'Teks Tambahan'),
    item('coupleData.heroSubtitle', 'text', 'Subjudul Sampul', 'Sampul & Info'),
    item('coupleData.closingGreeting', 'text', 'Salam Penutup', 'Teks Tambahan'),
    item('coupleData.closingMessage', 'text', 'Pesan Penutup', 'Teks Tambahan'),
    item('eventsData', 'text', 'Jadwal Acara', 'Jadwal Acara'),
    item('loveStory', 'text', 'Lini Masa Love Story', 'Cerita Cinta'),
    ...CORE_GIFT_TEXT_FIELDS,
  ];
}

export function inferFieldMetaFromPath(path: string): {
  kind: 'text' | 'image';
  label: string;
  section: string;
} {
  if (
    path === 'coverImageUrl' ||
    path === 'giftsData.qrisUrl' ||
    path.endsWith('.photoUrl') ||
    path.endsWith('.imageUrl') ||
    path.startsWith('coupleData.customImages.') ||
    path === 'gallery'
  ) {
    if (path === 'coverImageUrl') return { kind: 'image', label: 'Foto Sampul / Hero Utama', section: 'Sampul & Tampilan' };
    if (path === 'coupleData.groom.photoUrl') return { kind: 'image', label: 'Foto Mempelai Pria', section: 'Mempelai Pria' };
    if (path === 'coupleData.bride.photoUrl') return { kind: 'image', label: 'Foto Mempelai Wanita', section: 'Mempelai Wanita' };
    if (path === 'coupleData.closingPhotoUrl') return { kind: 'image', label: 'Foto Penutup', section: 'Teks & Foto Tambahan' };
    if (path === 'coupleData.liveStreamPhotoUrl') return { kind: 'image', label: 'Foto Live Stream', section: 'Teks & Foto Tambahan' };
    if (path === 'coupleData.igFilterPhotoUrl') return { kind: 'image', label: 'Foto Filter Instagram', section: 'Teks & Foto Tambahan' };
    if (path === 'giftsData.qrisUrl') return { kind: 'image', label: 'Gambar QRIS', section: 'Amplop Digital' };
    if (path === 'gallery' || path.startsWith('gallery.')) {
      return { kind: 'image', label: 'Galeri Foto Pre-Wedding', section: 'Galeri Foto' };
    }
    const rawKey = path.replace(/^coupleData\.customImages\./, '').replace(/^(bg_|img_|id_|nk_)/, '');
    const cleanLabel = rawKey.replace(/[_.-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()).trim();
    return {
      kind: 'image',
      label: cleanLabel ? `Foto ${cleanLabel}` : 'Foto Kustom Template',
      section: 'Elemen Foto Khusus Template',
    };
  }

  const knownMap: Record<string, { label: string; section: string }> = {
    'coupleData.groom.nickname': { label: 'Nama Panggilan Mempelai Pria', section: 'Mempelai Pria' },
    'coupleData.groom.fullName': { label: 'Nama Lengkap Mempelai Pria', section: 'Mempelai Pria' },
    'coupleData.groom.childOrder': { label: 'Urutan Anak Mempelai Pria', section: 'Mempelai Pria' },
    'coupleData.groom.fatherName': { label: 'Nama Ayah Mempelai Pria', section: 'Mempelai Pria' },
    'coupleData.groom.motherName': { label: 'Nama Ibu Mempelai Pria', section: 'Mempelai Pria' },
    'coupleData.groom.instagram': { label: 'Instagram Mempelai Pria', section: 'Mempelai Pria' },
    'coupleData.bride.nickname': { label: 'Nama Panggilan Mempelai Wanita', section: 'Mempelai Wanita' },
    'coupleData.bride.fullName': { label: 'Nama Lengkap Mempelai Wanita', section: 'Mempelai Wanita' },
    'coupleData.bride.childOrder': { label: 'Urutan Anak Mempelai Wanita', section: 'Mempelai Wanita' },
    'coupleData.bride.fatherName': { label: 'Nama Ayah Mempelai Wanita', section: 'Mempelai Wanita' },
    'coupleData.bride.motherName': { label: 'Nama Ibu Mempelai Wanita', section: 'Mempelai Wanita' },
    'coupleData.bride.instagram': { label: 'Instagram Mempelai Wanita', section: 'Mempelai Wanita' },
    'coupleData.weddingDateLabel': { label: 'Label Tanggal di Sampul', section: 'Sampul & Info' },
    'coupleData.city': { label: 'Kota Acara', section: 'Sampul & Info' },
    'coupleData.openingQuote': { label: 'Kutipan Pembuka / Ayat Suci', section: 'Kutipan' },
    'coupleData.quoteSource': { label: 'Sumber Kutipan', section: 'Kutipan' },
    'coupleData.greetingText': { label: 'Salam Pembuka', section: 'Teks Tambahan' },
    'coupleData.heroSubtitle': { label: 'Subjudul Sampul / Pembuka', section: 'Sampul & Info' },
    'coupleData.closingGreeting': { label: 'Salam Penutup', section: 'Teks Tambahan' },
    'coupleData.closingMessage': { label: 'Pesan Penutup', section: 'Teks Tambahan' },
    'coupleData.coHosts': { label: 'Turut Mengundang', section: 'Teks Tambahan' },
    'coupleData.dressCodeNote': { label: 'Catatan Dress Code', section: 'Acara' },
    'coupleData.liveStreamUrl': { label: 'Tautan Live Stream', section: 'Acara' },
    'coupleData.igFilterUrl': { label: 'Tautan Filter IG', section: 'Acara' },
    'giftsData.intro': { label: 'Pengantar Tanda Kasih', section: 'Amplop Digital' },
    'giftsData.recipientName': { label: 'Nama Penerima Kado Fisik', section: 'Amplop Digital' },
    'giftsData.physicalAddress': { label: 'Alamat Kirim Kado Fisik', section: 'Amplop Digital' },
    'giftsData.banks': { label: 'Daftar Rekening / E-Wallet', section: 'Amplop Digital' },
    eventsData: { label: 'Jadwal & Lokasi Acara', section: 'Jadwal Acara' },
    loveStory: { label: 'Lini Masa Love Story', section: 'Cerita Cinta' },
  };
  if (knownMap[path]) {
    return { kind: 'text', ...knownMap[path] };
  }
  if (path.startsWith('eventsData.')) {
    return { kind: 'text', label: 'Jadwal & Detail Acara', section: 'Jadwal Acara' };
  }
  if (path.startsWith('loveStory.')) {
    return { kind: 'text', label: 'Lini Masa Love Story', section: 'Cerita Cinta' };
  }
  if (path.startsWith('giftsData.banks.')) {
    return { kind: 'text', label: 'Daftar Rekening / E-Wallet', section: 'Amplop Digital' };
  }

  const rawKey = path.replace(/^coupleData\.customTexts\./, '').replace(/^(txt_|id_|nk_)/, '');
  const cleanLabel = rawKey.replace(/[_.-]+/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()).trim();
  return {
    kind: 'text',
    label: cleanLabel || 'Teks Kustom Template',
    section: 'Elemen Teks Khusus Template',
  };
}

/**
 * Normalizes raw/duplicate paths (e.g., eventsData.0.title -> eventsData, gallery.0.imageUrl -> gallery)
 * while preserving distinct customTexts.* and customImages.* keys.
 */
export function canonicalizeEditablePath(rawPath: string): string {
  const path = String(rawPath || '').trim();
  if (!path) return '';
  if (path.startsWith('gallery.') || path === 'gallery') return 'gallery';
  if (path.startsWith('eventsData.') || path === 'eventsData') return 'eventsData';
  if (path.startsWith('giftsData.banks.') || path === 'giftsData.banks') return 'giftsData.banks';
  if (path.startsWith('loveStory.')) {
    if (path.endsWith('.photoUrl')) return 'loveStory.photoUrl';
    return 'loveStory';
  }
  return path;
}

export const STANDARD_SLOT_MAPPING_OPTIONS: Array<{
  value: string;
  label: string;
  kind: 'text' | 'image' | 'any';
  group: string;
}> = [
  { value: 'guestName', label: 'Nama Tamu (?to= / ?kepada=)', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.weddingDateLabel', label: 'Tanggal Utama Pernikahan', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.city', label: 'Kota / Lokasi Acara', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.greetingText', label: 'Salam Pembuka', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.heroSubtitle', label: 'Subjudul Sampul', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.openingQuote', label: 'Kutipan / Ayat Pembuka', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.quoteSource', label: 'Sumber Kutipan', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.closingGreeting', label: 'Salam Penutup', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.closingMessage', label: 'Pesan Penutup', kind: 'text', group: 'Tamu & Sampul' },
  { value: 'coupleData.groom.nickname', label: 'Nama Panggilan Pria', kind: 'text', group: 'Mempelai Pria' },
  { value: 'coupleData.groom.fullName', label: 'Nama Lengkap Pria', kind: 'text', group: 'Mempelai Pria' },
  { value: 'coupleData.groom.childOrder', label: 'Urutan Putra (Mempelai Pria)', kind: 'text', group: 'Mempelai Pria' },
  { value: 'coupleData.groom.fatherName', label: 'Nama Ayah Mempelai Pria', kind: 'text', group: 'Mempelai Pria' },
  { value: 'coupleData.groom.motherName', label: 'Nama Ibu Mempelai Pria', kind: 'text', group: 'Mempelai Pria' },
  { value: 'coupleData.groom.instagram', label: 'Instagram Mempelai Pria', kind: 'text', group: 'Mempelai Pria' },
  { value: 'coupleData.bride.nickname', label: 'Nama Panggilan Wanita', kind: 'text', group: 'Mempelai Wanita' },
  { value: 'coupleData.bride.fullName', label: 'Nama Lengkap Wanita', kind: 'text', group: 'Mempelai Wanita' },
  { value: 'coupleData.bride.childOrder', label: 'Urutan Putri (Mempelai Wanita)', kind: 'text', group: 'Mempelai Wanita' },
  { value: 'coupleData.bride.fatherName', label: 'Nama Ayah Mempelai Wanita', kind: 'text', group: 'Mempelai Wanita' },
  { value: 'coupleData.bride.motherName', label: 'Nama Ibu Mempelai Wanita', kind: 'text', group: 'Mempelai Wanita' },
  { value: 'coupleData.bride.instagram', label: 'Instagram Mempelai Wanita', kind: 'text', group: 'Mempelai Wanita' },
  { value: 'eventsData.0.title', label: 'Judul Acara 1 (Akad)', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.0.date', label: 'Tanggal Acara 1 (Akad)', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.0.startTime', label: 'Jam Mulai Acara 1', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.0.endTime', label: 'Jam Selesai Acara 1', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.0.venueName', label: 'Nama Venue Acara 1 (Akad)', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.0.address', label: 'Alamat Acara 1 (Akad)', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.0.mapsUrl', label: 'Link GMaps Acara 1 (Akad)', kind: 'text', group: 'Acara 1 (Akad)' },
  { value: 'eventsData.1.title', label: 'Judul Acara 2 (Resepsi)', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'eventsData.1.date', label: 'Tanggal Acara 2 (Resepsi)', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'eventsData.1.startTime', label: 'Jam Mulai Acara 2', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'eventsData.1.endTime', label: 'Jam Selesai Acara 2', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'eventsData.1.venueName', label: 'Nama Venue Acara 2 (Resepsi)', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'eventsData.1.address', label: 'Alamat Acara 2 (Resepsi)', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'eventsData.1.mapsUrl', label: 'Link GMaps Acara 2 (Resepsi)', kind: 'text', group: 'Acara 2 (Resepsi)' },
  { value: 'giftsData.banks.0.bankName', label: 'Nama Bank 1', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.banks.0.accountNumber', label: 'No. Rekening 1', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.banks.0.accountHolder', label: 'Atas Nama Rekening 1', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.banks.1.bankName', label: 'Nama Bank 2', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.banks.1.accountNumber', label: 'No. Rekening 2', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.banks.1.accountHolder', label: 'Atas Nama Rekening 2', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.recipientName', label: 'Nama Penerima Kado Fisik', kind: 'text', group: 'Amplop Digital' },
  { value: 'giftsData.physicalAddress', label: 'Alamat Kado Fisik', kind: 'text', group: 'Amplop Digital' },
  { value: 'coverImageUrl', label: 'Foto Sampul Utama', kind: 'image', group: 'Foto Standar' },
  { value: 'coupleData.groom.photoUrl', label: 'Foto Mempelai Pria', kind: 'image', group: 'Foto Standar' },
  { value: 'coupleData.bride.photoUrl', label: 'Foto Mempelai Wanita', kind: 'image', group: 'Foto Standar' },
  { value: 'giftsData.qrisUrl', label: 'Gambar QRIS', kind: 'image', group: 'Foto Standar' },
  { value: 'gallery.0.imageUrl', label: 'Foto Galeri #1', kind: 'image', group: 'Foto Standar' },
  { value: 'gallery.1.imageUrl', label: 'Foto Galeri #2', kind: 'image', group: 'Foto Standar' },
  { value: 'gallery.2.imageUrl', label: 'Foto Galeri #3', kind: 'image', group: 'Foto Standar' },
  { value: 'gallery.3.imageUrl', label: 'Foto Galeri #4', kind: 'image', group: 'Foto Standar' },
];

const ALLOWED_SLOT_MAPPING_TARGETS = new Set(STANDARD_SLOT_MAPPING_OPTIONS.map((o) => o.value));

export function sanitizeSlotMappings(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 250) break;
    const key = String(k || '').trim();
    const target = String(v || '').trim();
    if (!key || !target) continue;
    if (!/^[a-zA-Z0-9_.:-]{1,120}$/.test(key)) continue;
    if (!ALLOWED_SLOT_MAPPING_TARGETS.has(target)) continue;
    clean[key] = target;
    count++;
  }
  return clean;
}

export function sanitizeEditableConfig(raw: unknown): ThemeEditableConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawFields = Array.isArray(obj.fields) ? obj.fields : [];
  const seen = new Set<string>();
  const fields: EditableFieldItem[] = [];

  for (const entry of rawFields) {
    if (!entry || typeof entry !== 'object') continue;
    const itemObj = entry as Record<string, unknown>;
    const path = canonicalizeEditablePath(String(itemObj.path || ''));
    if (!path || path.length > 160 || seen.has(path)) continue;
    seen.add(path);

    const inferred = inferFieldMetaFromPath(path);
    const kind: 'text' | 'image' =
      itemObj.kind === 'image' || inferred.kind === 'image' ? 'image' : 'text';
    const label = String(itemObj.label || inferred.label).trim().slice(0, 120) || inferred.label;
    const section =
      String(itemObj.section || inferred.section).trim().slice(0, 60) || inferred.section;
    const enabled = Boolean(itemObj.enabled);
    const sampleText =
      typeof itemObj.sampleText === 'string' && itemObj.sampleText.trim()
        ? itemObj.sampleText.trim().slice(0, 220)
        : undefined;
    const sampleImageUrl =
      typeof itemObj.sampleImageUrl === 'string' && itemObj.sampleImageUrl.trim()
        ? itemObj.sampleImageUrl.trim().slice(0, 500)
        : undefined;

    fields.push({
      path,
      kind,
      label,
      section,
      enabled,
      ...(sampleText ? { sampleText } : {}),
      ...(sampleImageUrl ? { sampleImageUrl } : {}),
    });
  }

  const slotMappings = sanitizeSlotMappings(obj.slotMappings);

  return {
    verified: Boolean(obj.verified ?? true),
    verifiedAt:
      typeof obj.verifiedAt === 'string' && obj.verifiedAt.trim()
        ? obj.verifiedAt.trim()
        : new Date().toISOString(),
    fields,
    ...(Object.keys(slotMappings).length > 0 ? { slotMappings } : {}),
  };
}

/**
 * Checks whether a field or prefix is editable according to a verified editableConfig.
 * Unverified themes fallback to true for standard fields so legacy themes keep working.
 */
export function isFieldEditableByConfig(
  config: ThemeEditableConfig | null | undefined,
  path: string,
): boolean {
  if (!config || !config.verified) return true;
  if (!Array.isArray(config.fields) || config.fields.length === 0) return false;
  const canonical = canonicalizeEditablePath(path);
  return config.fields.some(
    (f) => f.enabled && (f.path === path || f.path === canonical),
  );
}

export type CustomFieldCategory =
  | 'nama_tanggal'
  | 'lokasi_gmaps'
  | 'video'
  | 'tamu_pesan'
  | 'rekening_kado'
  | 'foto'
  | 'konten';

const BOILERPLATE_EXACT_TEXTS = new Set([
  'hari', 'jam', 'menit', 'detik', 'days', 'hours', 'minutes', 'seconds',
  'galeri', 'gallery', 'momen', 'momen kami', 'cuplikan', 'video', 'videos',
  'kisah', 'kisah kami', 'cerita', 'cerita kami', 'cerita cinta', 'love story',
  'doa & ucapan', 'doa dan ucapan', 'ucapan', 'ucapan & doa', 'buku tamu',
  'rsvp', 'konfirmasi', 'konfirmasi kehadiran', 'amplop digital', 'amplop',
  'tanda kasih', 'kado', 'hadiah', 'kado fisik', 'wedding gift', 'gifts',
  'mempelai', 'kedua mempelai', 'mempelai pria', 'mempelai wanita',
  'groom', 'bride', 'the groom', 'the bride',
  'acara', 'jadwal', 'jadwal acara', 'rangkaian acara', 'detail acara',
  'waktu & lokasi', 'waktu dan lokasi', 'save the date', 'simpan ke kalender',
  'simpan kalender', 'add to calendar', 'kalender',
  'turut mengundang', 'penutup', 'terima kasih', 'terimakasih',
  'lokasi', 'alamat', 'waktu', 'tanggal', 'dress code', 'dresscode',
  'live streaming', 'live stream', 'filter ig', 'filter instagram',
  'salin', 'salin nomor', 'salin rekening', 'salin nomor rekening', 'salin alamat',
  'bagikan', 'buka undangan', 'tutup', 'kirim', 'kirim ucapan', 'batal',
  'lihat lokasi', 'buka peta', 'buka google maps', 'google maps', 'arah lokasi',
  'the wedding of', 'undangan pernikahan', 'wedding invitation',
  'kepada yth', 'kepada yth.', 'bapak/ibu/saudara/i',
  'scroll', 'tap', 'geser', 'klik', 'mulai', 'selanjutnya', 'sebelumnya',
  'putar musik', 'musik', 'hening', 'hitung mundur', 'countdown',
  'menuju hari bahagia', 'menghitung hari bahagia', 'hari bahagia',
  'hari ini hari bahagia kami', 'acara telah berlangsung',
  'acara telah berlangsung. terima kasih atas doa restunya.',
  'sebagian momen yang ingin kami bagi bersama anda.',
  'mohon maaf apabila ada kesalahan penulisan nama atau gelar.',
  'merupakan suatu kehormatan dan kebahagiaan bagi kami',
  'kirim konfirmasi', 'nama lengkap', 'jumlah tamu', 'status kehadiran',
  'hadir', 'tidak hadir', 'berhalangan', 'masih ragu', 'pesan', 'doa',
  'transfer digital', 'kirim kado', 'kembali', 'menu', 'beranda',
  'copy', 'copied', 'close', 'open', 'next', 'prev', 'previous',
]);

const BOILERPLATE_PATTERNS = [
  /^(hari ini|acara telah|menuju hari|menghitung hari)\b/i,
  /^(sebagian momen|ketuk foto|klik foto|geser untuk|scroll untuk|tekan panah)\b/i,
  /^(salin|buka google|lihat peta|simpan ke kalender|tambah ke kalender|tampilkan kartu|sembunyikan kartu)\b/i,
  /^(copyright|\u00A9|made with|powered by|designed by|created by)\b/i,
  /^(kirim|tulis)\s+(ucapan|doa|pesan|konfirmasi)/i,
  /^(bagian|section)\s*\d*$/i,
  /^(isi|masukkan|tuliskan)\s+(nama|pesan|ucapan|doa|alamat|nomor)/i,
];

export function isDateOrCoupleNameText(
  textToCheck: string,
  coupleContext?: {
    groomNickname?: string;
    brideNickname?: string;
    groomFullName?: string;
    brideFullName?: string;
    weddingDateLabel?: string;
  },
): boolean {
  if (!textToCheck) return false;
  const t = textToCheck.trim();
  const lower = t.toLowerCase();

  // 1. Wedding Date patterns
  // Full Indonesian / English date, e.g. "25 Oktober 2026", "25 OKTOBER 2026", "19 Juni 2027", "14 Februari 2027"
  if (
    /\b\d{1,2}\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/i.test(
      t,
    )
  ) {
    return true;
  }
  // Date with Day, e.g. "Minggu, 24 Oktober 2027", "Sabtu, 19 Juni 2027"
  if (
    /\b(Senin|Selasa|Rabu|Kamis|Jum['’]?at|Sabtu|Minggu|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,.\s]+\d{1,2}\b/i.test(
      t,
    )
  ) {
    return true;
  }
  // Separated date, e.g. "19 · 06 · 27", "25.10.2026", "25-10-2026", "25/10/2026"
  if (/^\s*\d{1,2}\s*([·•./-])\s*\d{1,2}\s*\1\s*\d{2,4}\s*$/.test(t)) {
    return true;
  }
  // Month & Year only, e.g. "Februari 2027", "Oktober 2026"
  if (
    /^\s*(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\s*$/i.test(
      t,
    )
  ) {
    return true;
  }
  // Matching user's weddingDateLabel
  if (
    coupleContext?.weddingDateLabel &&
    coupleContext.weddingDateLabel.trim().length >= 4 &&
    lower.includes(coupleContext.weddingDateLabel.trim().toLowerCase())
  ) {
    return true;
  }

  // 2. Couple Name patterns
  // Pair pattern: "A & B", "A and B", "A dan B", "A + B"
  // e.g. "Dina & Farhan", "DINA & FARHAN", "DINA & FARHAN RESMI BERSATU", "DINA RAHMA & FARHAN ARIEF"
  const pairMatch = t.match(/\b([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)\s*(?:&|and|dan|\+)\s*([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)\b/i);
  if (
    pairMatch &&
    !/(syarat|ketentuan|kebijakan|privacy|terms|condition|doa|ucapan|restu|waktu|lokasi|tempat|ayah|ibu|bapak|orang\s*tua|keluarga|sdr|sdri|rekening|kado|hadiah|tamu|undangan)/i.test(
      lower,
    )
  ) {
    return true;
  }
  // Check if matches the current filled groom / bride names
  const gNick = coupleContext?.groomNickname?.trim().toLowerCase();
  const bNick = coupleContext?.brideNickname?.trim().toLowerCase();
  const gFull = coupleContext?.groomFullName?.trim().toLowerCase();
  const bFull = coupleContext?.brideFullName?.trim().toLowerCase();
  if (gNick && gNick.length >= 3 && (lower === gNick || lower.includes(` ${gNick} `))) return true;
  if (bNick && bNick.length >= 3 && (lower === bNick || lower.includes(` ${bNick} `))) return true;
  if (gFull && gFull.length >= 4 && (lower === gFull || lower.includes(gFull))) return true;
  if (bFull && bFull.length >= 4 && (lower === bFull || lower.includes(bFull))) return true;

  return false;
}

export function isMeaningfulCustomTemplateField(params: {
  fieldKey: string;
  fieldType: 'text' | 'image';
  label?: string;
  sectionName?: string;
  defaultValue?: string;
  allowDateOrCoupleName?: boolean;
  coupleContext?: {
    groomNickname?: string;
    brideNickname?: string;
    groomFullName?: string;
    brideFullName?: string;
    weddingDateLabel?: string;
  };
}): boolean {
  const key = String(params.fieldKey || '');
  // Always keep structured/core paths and images
  if (params.fieldType === 'image') return true;
  if (!key.startsWith('coupleData.customTexts.')) return true;

  // Always keep explicit Google Maps & Video link slots
  if (
    key.includes('link_gmaps') ||
    key.includes('link_video') ||
    key.includes('link_stream') ||
    key.includes('link_map') ||
    key.includes('video_url') ||
    key.includes('maps_url')
  ) {
    return true;
  }

  // Drop built-in React Editorial chrome labels if previously stored
  if (/^coupleData\.customTexts\.(cover_to_label|cover_open_btn|hero_eyebrow|sec_[a-z_]+)$/.test(key)) {
    return false;
  }

  const rawSample = String(params.defaultValue || '').replace(/\s+/g, ' ').trim();
  const rawLabel = String(params.label || '').replace(/^Teks:\s*["']?|["']?$/g, '').replace(/\s+/g, ' ').trim();
  const textToCheck = (rawSample || rawLabel).trim();
  if (!textToCheck) return true;

  // If the field is a couple name or date, hide only when caller does not explicitly allow manual fallback
  if (!params.allowDateOrCoupleName) {
    if (isDateOrCoupleNameText(textToCheck, params.coupleContext)) {
      return false;
    }
    if (params.label && isDateOrCoupleNameText(params.label, params.coupleContext)) {
      return false;
    }
  }

  const lower = textToCheck.toLowerCase().replace(/[.!,:;…]+$/g, '').trim();
  if (BOILERPLATE_EXACT_TEXTS.has(lower) || BOILERPLATE_EXACT_TEXTS.has(textToCheck.toLowerCase())) {
    return false;
  }
  if (BOILERPLATE_PATTERNS.some((re) => re.test(textToCheck))) {
    return false;
  }

  // Skip short countdown/UI micro-words inside countdown, nav, button, modal chrome sections
  const secLower = String(params.sectionName || '').toLowerCase();
  const keyLower = key.toLowerCase();
  const isCountdownOrNav =
    /(countdown|hitung|timer|nav|menu|tab|toolbar|preloader|toast|lightbox)/.test(secLower) ||
    /(countdown|timer|cd_|preloader|nav_|tab_|toast|lightbox)/.test(keyLower);
  if (isCountdownOrNav && !/(https?:\/\/|\d{4}|\d{1,2}\s*[·•./-]\s*\d{1,2})/i.test(textToCheck)) {
    return false;
  }

  // Keep URLs, phone/account numbers, hashtags, IG handles
  if (/(https?:\/\/|@\w|#\w|\d{1,2}[:.]\d{2}|\d{6,})/i.test(textToCheck)) {
    return true;
  }

  // Drop bare single-word generic labels inside videos/gallery/rsvp/gifts headers
  const words = lower.split(/\s+/).filter(Boolean);
  if (
    words.length === 1 &&
    /(gallery|galeri|video|videos|rsvp|gift|gifts|wish|wishes|story|stories|couple|event|events|closing|footer)/.test(
      secLower,
    )
  ) {
    return false;
  }

  // Drop 1-char noise or purely numeric counter cells
  if (textToCheck.length < 2 || /^\d{1,4}$/.test(textToCheck)) {
    return false;
  }

  return true;
}

export function classifyCustomFieldCategory(field: {
  path: string;
  kind: 'text' | 'image';
  label: string;
  section: string;
  sampleText?: string;
}): CustomFieldCategory {
  if (field.kind === 'image') return 'foto';
  const key = field.path.toLowerCase();
  const text = `${field.label} ${field.section} ${field.sampleText || ''}`.toLowerCase();

  if (key.includes('link_video') || key.includes('video_url') || /(youtube|youtu\.be|vimeo|\.mp4|\.webm|\blink video\b)/.test(text)) {
    return 'video';
  }
  if (
    key.includes('link_gmaps') ||
    key.includes('link_map') ||
    key.includes('maps_url') ||
    /(google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|\bgmaps\b|\bpeta\b|\balamat\b|\bjl\.|\bjalan\b|\bgedung\b|\bmasjid\b|\bhotel\b|\bballroom\b|\bgereja\b|\bvilla\b|\blokasi\b|\bvenue\b)/.test(text)
  ) {
    return 'lokasi_gmaps';
  }
  if (/(rekening|bank|bca|bni|bri|mandiri|bsi|cimb|dana|ovo|gopay|shopeepay|qris|a\.n\.|no\.?\s*rek|\b\d{8,}\b|kirim kado|penerima)/.test(text)) {
    return 'rekening_kado';
  }
  if (/(tamu|kepada|ucapan|doa|rsvp|undangan|instagram|@\w|#\w|hashtag|wa\.me|whatsapp)/.test(text)) {
    return 'tamu_pesan';
  }
  if (
    /(nama|mempelai|putra|putri|bapak|ibu|pengantin|tanggal|senin|selasa|rabu|kamis|jumat|sabtu|minggu|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|\bwib\b|\bwita\b|\bwit\b|\d{1,2}[:.]\d{2}|\d{1,2}\s*[·•./-]\s*\d{1,2}|\d{4}|&|akad|resepsi|pemberkatan|walimah)/.test(
      text,
    )
  ) {
    return 'nama_tanggal';
  }
  return 'konten';
}

export function formatCustomFieldLabel(field: {
  path: string;
  kind: 'text' | 'image';
  label: string;
  sampleText?: string;
}): string {
  const key = field.path.toLowerCase();
  if (field.kind === 'image') {
    const cleanImg = field.label.replace(/^Ganti\s+/i, '').trim();
    return cleanImg || 'Foto Template';
  }
  if (key.includes('link_gmaps') || key.includes('maps_url')) return 'Link Google Maps';
  if (key.includes('link_video') || key.includes('video_url')) return 'Link Video / YouTube';
  if (key.includes('link_stream')) return 'Link Live Streaming';

  const raw = String(field.label || '').trim();
  const unwrapped =
    raw.startsWith('Teks: "') && raw.endsWith('"')
      ? raw.slice(7, -1).trim()
      : raw;
  const preferred = unwrapped || String(field.sampleText || '').trim();
  if (!preferred) return 'Teks Template';
  return preferred.length > 44 ? `${preferred.slice(0, 44)}…` : preferred;
}

export function normalizePreviewSectionName(rawSection: string, field?: {
  path?: string;
  kind?: 'text' | 'image';
}): string {
  const raw = String(rawSection || '').trim();
  const lower = raw.toLowerCase();
  const keyLower = String(field?.path || '').toLowerCase();

  if (keyLower.includes('link_gmaps') || keyLower.includes('maps_url')) return 'Acara & Lokasi';
  if (keyLower.includes('link_video') || keyLower.includes('video_url')) return 'Video';
  if (/(cover|hero|opening|sampul|intro|header|masthead|banner)/.test(lower)) return 'Sampul';
  if (/(quote|ayat|greeting|salam|bismillah)/.test(lower)) return 'Salam & Kutipan';
  if (/(couple|bride|groom|mempelai|profile|pengantin)/.test(lower)) return 'Mempelai';
  if (/(countdown|timer|hitung|savethedate|save-the-date|save_the_date)/.test(lower)) return 'Countdown & Tanggal';
  if (/(event|events|acara|schedule|akad|resepsi|venue|location|lokasi|gmaps|map|rundown)/.test(lower)) return 'Acara & Lokasi';
  if (/(story|stories|kisah|cerita|journey|timeline)/.test(lower)) return 'Cerita Cinta';
  if (/(gallery|galeri|moment|moments)/.test(lower)) return 'Galeri Foto';
  if (/(video|videos|cuplikan|film|reel|teaser)/.test(lower)) return 'Video';
  if (/(gift|gifts|amplop|kado|hadiah|rekening|transfer|bank|qris)/.test(lower)) return 'Amplop & Hadiah';
  if (/(rsvp|wish|wishes|ucapan|guestbook|tamu|kehadiran)/.test(lower)) return 'RSVP & Ucapan';
  if (/(live|stream|streaming|filter)/.test(lower)) return 'Live & Filter';
  if (/(closing|footer|penutup|thanks|outro|turut)/.test(lower)) return 'Penutup';

  const stripped = raw.replace(/^Bagian:\s*/i, '').trim();
  if (
    !stripped ||
    /^(elemen teks khusus template|elemen foto khusus template|konten utama|foto template|foto)$/i.test(stripped)
  ) {
    return field?.kind === 'image' ? 'Foto Lainnya' : 'Konten Lainnya';
  }
  return stripped.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Static HTML/CSS pre-inspector for uploaded ZIP index.html so the checklist works
 * immediately even before the iframe bridge completes its live DOM scan.
 */
export function extractStaticEditableSlotsFromHtml(
  indexHtml: string,
  assetBaseUrl: string,
): { detectedTitle: string; fields: EditableFieldItem[] } {
  const fields: EditableFieldItem[] = [];
  const seen = new Set<string>();

  const titleMatch = indexHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const detectedTitle = titleMatch?.[1]
    ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 80)
    : '';

  const pushField = (entry: EditableFieldItem) => {
    const canon = canonicalizeEditablePath(entry.path);
    if (!canon || seen.has(canon)) return;
    if (
      !isMeaningfulCustomTemplateField({
        fieldKey: canon,
        fieldType: entry.kind,
        label: entry.label,
        sectionName: entry.section,
        defaultValue: entry.sampleText || entry.sampleImageUrl || '',
      })
    ) {
      return;
    }
    seen.add(canon);
    fields.push({ ...entry, path: canon });
  };

  // Resolve asset URLs relative to staging or /uploaded-templates/:slug/
  const resolveAssetUrl = (rawRef: string): string => {
    const clean = rawRef.trim().replace(/^['"]|['"]$/g, '');
    if (!clean || clean.startsWith('data:image/svg')) return '';
    if (/^https?:\/\//i.test(clean) || clean.startsWith('/')) return clean;
    const base = assetBaseUrl.endsWith('/') ? assetBaseUrl : `${assetBaseUrl}/`;
    return `${base}${clean.replace(/^(\.\/)+/, '')}`;
  };

  // Detect explicit data-jigsatech or data-nk-f attributes in HTML
  const jtAttrRegex = /data-jigsatech=["']([a-z0-9_-]+)["'][^>]*>([^<]*)</gi;
  const jtToPath: Record<string, string> = {
    'groom-nickname': 'coupleData.groom.nickname',
    'groom-fullname': 'coupleData.groom.fullName',
    'bride-nickname': 'coupleData.bride.nickname',
    'bride-fullname': 'coupleData.bride.fullName',
    'wedding-date': 'coupleData.weddingDateLabel',
    city: 'coupleData.city',
    quote: 'coupleData.openingQuote',
    'quote-source': 'coupleData.quoteSource',
  };
  let m: RegExpExecArray | null;
  while ((m = jtAttrRegex.exec(indexHtml)) !== null) {
    const mapped = jtToPath[m[1]];
    if (mapped) {
      const meta = inferFieldMetaFromPath(mapped);
      pushField(item(mapped, 'text', meta.label, meta.section, m[2]?.trim().slice(0, 120)));
    }
  }

  // Detect Google Maps links (<a href=...>) and Google Maps embeds (<iframe src=...>)
  const mapHrefRegex = /<a\b[^>]*\bhref=["'](https?:\/\/[^"']*(?:google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)[^"']*)["']/gi;
  let mapCount = 0;
  while ((m = mapHrefRegex.exec(indexHtml)) !== null && mapCount < 6) {
    mapCount++;
    pushField(
      item(
        `coupleData.customTexts.link_gmaps_${mapCount}`,
        'text',
        mapCount === 1 ? 'Link Google Maps' : `Link Google Maps #${mapCount}`,
        'Lokasi & Link Gmaps',
        m[1].trim(),
      ),
    );
  }

  const mapIframeRegex = /<iframe\b[^>]*\bsrc=["']([^"']*(?:google\.com\/maps|maps\.google\.com)[^"']*)["']/gi;
  let mapEmbedCount = 0;
  while ((m = mapIframeRegex.exec(indexHtml)) !== null && mapCount < 10) {
    mapCount++;
    mapEmbedCount++;
    pushField(
      item(
        `coupleData.customTexts.link_gmaps_${mapCount}`,
        'text',
        mapEmbedCount === 1 ? 'Embed Peta Google Maps' : `Embed Peta Google Maps #${mapEmbedCount}`,
        'Lokasi & Link Gmaps',
        m[1].trim(),
      ),
    );
  }

  // Detect Video / YouTube / Vimeo embeds
  const videoRegex = /<(?:iframe|video|source)\b[^>]*\bsrc=["']([^"']*(?:youtube\.com|youtu\.be|vimeo\.com|\.mp4|\.webm)[^"']*)["']/gi;
  let videoCount = 0;
  while ((m = videoRegex.exec(indexHtml)) !== null && videoCount < 4) {
    videoCount++;
    pushField(
      item(
        `coupleData.customTexts.link_video_${videoCount}`,
        'text',
        videoCount === 1 ? 'Link Video / YouTube' : `Link Video #${videoCount}`,
        'Video',
        m[1].trim(),
      ),
    );
  }

  // Detect <img> elements in HTML
  const imgRegex = /<img\b([^>]*)>/gi;
  let imgCount = 0;
  while ((m = imgRegex.exec(indexHtml)) !== null && imgCount < 30) {
    const attrs = m[1] || '';
    const srcMatch = attrs.match(/\bsrc=["']([^"']+)["']/i);
    if (!srcMatch?.[1]) continue;
    const rawSrc = srcMatch[1];
    if (/(favicon|apple-touch|spinner|data:image\/svg|icon[-_.]|logo[-_.])/i.test(rawSrc)) continue;
    const altMatch = attrs.match(/\balt=["']([^"']*)["']/i);
    const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    const resolved = resolveAssetUrl(rawSrc);
    imgCount++;

    let path = `coupleData.customImages.static_img_${imgCount}`;
    let label = altMatch?.[1]?.trim() ? `Foto: ${altMatch[1].trim().slice(0, 50)}` : `Foto Template #${imgCount}`;
    let section = 'Foto';

    if (idMatch?.[1]) {
      const cleanId = idMatch[1].toLowerCase().replace(/[^a-z0-9]+/g, '_');
      path = `coupleData.customImages.id_${cleanId}`;
    }
    if (/cover|hero|banner|opening/i.test(`${rawSrc} ${altMatch?.[1] || ''} ${idMatch?.[1] || ''}`)) {
      path = 'coverImageUrl';
      label = 'Foto Sampul / Hero Utama';
      section = 'Sampul & Tampilan';
    } else if (/qris/i.test(`${rawSrc} ${altMatch?.[1] || ''} ${idMatch?.[1] || ''}`)) {
      path = 'giftsData.qrisUrl';
      label = 'Gambar Kode QRIS';
      section = 'Amplop Digital';
    } else if (/(groom|pria|mempelai_pria)/i.test(`${rawSrc} ${altMatch?.[1] || ''} ${idMatch?.[1] || ''}`)) {
      path = 'coupleData.groom.photoUrl';
      label = 'Foto Mempelai Pria';
      section = 'Mempelai Pria';
    } else if (/(bride|wanita|mempelai_wanita)/i.test(`${rawSrc} ${altMatch?.[1] || ''} ${idMatch?.[1] || ''}`)) {
      path = 'coupleData.bride.photoUrl';
      label = 'Foto Mempelai Wanita';
      section = 'Mempelai Wanita';
    } else if (/gal(lery|eri)/i.test(`${rawSrc} ${altMatch?.[1] || ''} ${idMatch?.[1] || ''}`)) {
      path = 'gallery';
      label = 'Galeri Foto Pre-Wedding';
      section = 'Galeri Foto';
    }

    pushField(item(path, 'image', label, section, undefined, resolved));
  }

  // Detect inline CSS background-image URLs in HTML
  const bgRegex = /background(?:-image)?\s*:[^;"']*url\(\s*['"]?([^)'"]+)['"]?\s*\)/gi;
  let bgCount = 0;
  while ((m = bgRegex.exec(indexHtml)) !== null && bgCount < 16) {
    const rawUrl = m[1];
    if (!rawUrl || /(data:image\/svg|favicon|spinner|noise)/i.test(rawUrl)) continue;
    const resolved = resolveAssetUrl(rawUrl);
    if (!resolved) continue;
    bgCount++;
    pushField(
      item(
        `coupleData.customImages.static_bg_${bgCount}`,
        'image',
        `Foto Latar #${bgCount}`,
        'Foto',
        undefined,
        resolved,
      ),
    );
  }

  // Detect visible static leaf text elements, keeping only meaningful customizable content
  const cleanedHtml = indexHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const textRegex = /<(h[1-6]|p|blockquote|time|figcaption|address)\b[^>]*>([^<]+)<\/\1>/gi;
  let txtCount = 0;
  while ((m = textRegex.exec(cleanedHtml)) !== null && txtCount < 60) {
    const rawTxt = m[2]
      .replace(/&amp;/gi, '&')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawTxt || rawTxt.length < 2 || rawTxt.length > 260) continue;
    if (!/[a-zA-Z0-9\u00C0-\u024F\u0600-\u06FF]/.test(rawTxt)) continue;
    if (
      !isMeaningfulCustomTemplateField({
        fieldKey: `coupleData.customTexts.static_txt_${txtCount + 1}`,
        fieldType: 'text',
        defaultValue: rawTxt,
      })
    ) {
      continue;
    }
    txtCount++;
    const preview = rawTxt.length > 40 ? `${rawTxt.slice(0, 40)}...` : rawTxt;
    pushField(
      item(
        `coupleData.customTexts.static_txt_${txtCount}`,
        'text',
        `Teks: "${preview}"`,
        'Konten Utama',
        rawTxt.slice(0, 160),
      ),
    );
  }

  return { detectedTitle, fields };
}
