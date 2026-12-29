import type { InvitationRecord } from '../types/domain.ts';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SIMPLE_COUPLE_FIELDS = new Set([
  'greetingText',
  'heroSubtitle',
  'weddingDateLabel',
  'city',
  'openingQuote',
  'quoteSource',
  'closingGreeting',
  'closingMessage',
  'coHosts',
  'dressCodeNote',
  'liveStreamUrl',
  'igFilterUrl',
  'closingPhotoUrl',
  'liveStreamPhotoUrl',
  'igFilterPhotoUrl',
]);

const COUPLE_URL_FIELDS = new Set([
  'liveStreamUrl',
  'igFilterUrl',
  'closingPhotoUrl',
  'liveStreamPhotoUrl',
  'igFilterPhotoUrl',
]);

const PERSON_FIELDS = new Set([
  'nickname',
  'fullName',
  'childOrder',
  'fatherName',
  'motherName',
  'instagram',
  'photoUrl',
]);

const EVENT_FIELDS = new Set([
  'title',
  'date',
  'startTime',
  'endTime',
  'timezone',
  'venueName',
  'address',
  'dressCode',
  'mapsUrl',
]);

const STORY_FIELDS = new Set(['year', 'title', 'description', 'photoUrl']);

const GIFT_SIMPLE_FIELDS = new Set([
  'intro',
  'recipientName',
  'physicalAddress',
  'qrisUrl',
]);

const BANK_FIELDS = new Set(['bankName', 'accountNumber', 'accountHolder']);

const SAFE_CUSTOM_KEY_RE = /^[a-zA-Z0-9_.:-]{1,120}$/;

function isSafePatchUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true; // allow clearing optional photos/links
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
}

/**
 * Safely applies a dotted field patch originating from the inline live preview editor.
 * Supports all invitation text fields, photo URLs, gallery captions/photos,
 * and template-specific customTexts / customImages overrides.
 */
export function applyInlinePatch(
  inv: InvitationRecord,
  path: string,
  rawValue: string,
): InvitationRecord | null {
  if (!path || typeof path !== 'string' || typeof rawValue !== 'string') return null;
  const parts = path.split('.');
  if (parts.some((p) => !p || FORBIDDEN_KEYS.has(p))) return null;

  const value = rawValue.replace(/\r\n/g, '\n');

  if (parts.length === 1 && parts[0] === 'coverImageUrl') {
    const trimmed = value.trim();
    if (!isSafePatchUrl(trimmed)) return null;
    return { ...inv, coverImageUrl: trimmed };
  }

  if (parts[0] === 'coupleData') {
    if (parts.length === 2 && SIMPLE_COUPLE_FIELDS.has(parts[1])) {
      if (COUPLE_URL_FIELDS.has(parts[1]) && !isSafePatchUrl(value)) return null;
      return {
        ...inv,
        coupleData: {
          ...inv.coupleData,
          [parts[1]]: COUPLE_URL_FIELDS.has(parts[1]) ? value.trim() : value,
        },
      };
    }

    if (
      parts.length === 3 &&
      (parts[1] === 'customTexts' || parts[1] === 'customImages')
    ) {
      const customKey = parts[2];
      if (!SAFE_CUSTOM_KEY_RE.test(customKey)) return null;
      if (parts[1] === 'customImages') {
        const trimmed = value.trim();
        if (!isSafePatchUrl(trimmed)) return null;
        const prevMap = inv.coupleData.customImages || {};
        const nextMap = { ...prevMap };
        if (trimmed) nextMap[customKey] = trimmed;
        else delete nextMap[customKey];
        return {
          ...inv,
          coupleData: {
            ...inv.coupleData,
            customImages: nextMap,
          },
        };
      }
      const prevTexts = inv.coupleData.customTexts || {};
      return {
        ...inv,
        coupleData: {
          ...inv.coupleData,
          customTexts: {
            ...prevTexts,
            [customKey]: value.slice(0, 2000),
          },
        },
      };
    }

    if (
      parts.length === 3 &&
      (parts[1] === 'groom' || parts[1] === 'bride') &&
      PERSON_FIELDS.has(parts[2])
    ) {
      const role = parts[1];
      const field = parts[2];
      if (field === 'photoUrl' && !isSafePatchUrl(value)) return null;
      const normalized =
        field === 'instagram'
          ? value.trim().replace(/^@+/, '')
          : field === 'photoUrl'
            ? value.trim()
            : value;
      return {
        ...inv,
        coupleData: {
          ...inv.coupleData,
          [role]: {
            ...inv.coupleData[role],
            [field]: normalized,
          },
        },
      };
    }
    return null;
  }

  if (parts[0] === 'eventsData' && parts.length === 3 && EVENT_FIELDS.has(parts[2])) {
    const idx = Number(parts[1]);
    if (!Number.isInteger(idx) || idx < 0 || idx >= inv.eventsData.length) return null;
    if (parts[2] === 'mapsUrl' && !isSafePatchUrl(value)) return null;
    const nextVal = parts[2] === 'mapsUrl' ? value.trim() : value;
    const nextEvents = inv.eventsData.map((evt, i) =>
      i === idx ? { ...evt, [parts[2]]: nextVal } : evt,
    );
    return { ...inv, eventsData: nextEvents };
  }

  if (
    parts[0] === 'eventsData' &&
    parts.length === 5 &&
    parts[2] === 'rundown' &&
    (parts[4] === 'time' || parts[4] === 'title')
  ) {
    const evtIdx = Number(parts[1]);
    const stepIdx = Number(parts[3]);
    if (!Number.isInteger(evtIdx) || evtIdx < 0 || evtIdx >= inv.eventsData.length) return null;
    const targetEvt = inv.eventsData[evtIdx];
    const rundown = Array.isArray(targetEvt.rundown) ? targetEvt.rundown : [];
    if (!Number.isInteger(stepIdx) || stepIdx < 0 || stepIdx >= rundown.length) return null;
    const nextRundown = rundown.map((st, i) =>
      i === stepIdx ? { ...st, [parts[4]]: value } : st,
    );
    const nextEvents = inv.eventsData.map((evt, i) =>
      i === evtIdx ? { ...evt, rundown: nextRundown } : evt,
    );
    return { ...inv, eventsData: nextEvents };
  }

  if (parts[0] === 'loveStory' && parts.length === 3 && STORY_FIELDS.has(parts[2])) {
    const idx = Number(parts[1]);
    if (!Number.isInteger(idx) || idx < 0 || idx >= inv.loveStory.length) return null;
    if (parts[2] === 'photoUrl' && !isSafePatchUrl(value)) return null;
    const nextVal = parts[2] === 'photoUrl' ? value.trim() : value;
    const nextStory = inv.loveStory.map((st, i) =>
      i === idx ? { ...st, [parts[2]]: nextVal } : st,
    );
    return { ...inv, loveStory: nextStory };
  }

  if (parts[0] === 'gallery' && parts.length === 3 && (parts[2] === 'imageUrl' || parts[2] === 'caption')) {
    const idx = Number(parts[1]);
    const list = Array.isArray(inv.gallery) ? inv.gallery : [];
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return null;
    if (parts[2] === 'imageUrl' && !isSafePatchUrl(value)) return null;
    const nextVal = parts[2] === 'imageUrl' ? value.trim() : value.slice(0, 160);
    const nextGallery = list.map((g, i) => (i === idx ? { ...g, [parts[2]]: nextVal } : g));
    return { ...inv, gallery: nextGallery };
  }

  if (parts[0] === 'giftsData') {
    if (parts.length === 2 && GIFT_SIMPLE_FIELDS.has(parts[1])) {
      if (parts[1] === 'qrisUrl' && !isSafePatchUrl(value)) return null;
      return {
        ...inv,
        giftsData: {
          ...inv.giftsData,
          [parts[1]]: parts[1] === 'qrisUrl' ? value.trim() : value,
        },
      };
    }
    if (parts.length === 4 && parts[1] === 'banks' && BANK_FIELDS.has(parts[3])) {
      const idx = Number(parts[2]);
      const banks = Array.isArray(inv.giftsData.banks) ? inv.giftsData.banks : [];
      if (!Number.isInteger(idx) || idx < 0 || idx >= banks.length) return null;
      const nextBanks = banks.map((b, i) => (i === idx ? { ...b, [parts[3]]: value } : b));
      return {
        ...inv,
        giftsData: {
          ...inv.giftsData,
          banks: nextBanks,
        },
      };
    }
  }

  return null;
}

export const INLINE_FIELD_LABELS: Record<string, string> = {
  coverImageUrl: 'Foto Sampul',
  'coupleData.greetingText': 'Salam / Label Pembuka',
  'coupleData.heroSubtitle': 'Subjudul Cover',
  'coupleData.weddingDateLabel': 'Label Tanggal Pernikahan',
  'coupleData.city': 'Kota Acara',
  'coupleData.openingQuote': 'Kutipan / Ayat Pembuka',
  'coupleData.quoteSource': 'Sumber Kutipan',
  'coupleData.closingGreeting': 'Salam Penutup',
  'coupleData.closingMessage': 'Kalimat Penutup',
  'coupleData.coHosts': 'Turut Mengundang',
  'coupleData.dressCodeNote': 'Catatan Dress Code',
  'coupleData.closingPhotoUrl': 'Foto Penutup',
  'coupleData.liveStreamPhotoUrl': 'Foto Live Streaming',
  'coupleData.igFilterPhotoUrl': 'Foto Filter Instagram',
  'coupleData.groom.nickname': 'Nama Panggilan Pria',
  'coupleData.groom.fullName': 'Nama Lengkap Pria',
  'coupleData.groom.childOrder': 'Urutan Anak Pria',
  'coupleData.groom.fatherName': 'Nama Ayah Pria',
  'coupleData.groom.motherName': 'Nama Ibu Pria',
  'coupleData.groom.instagram': 'Instagram Pria',
  'coupleData.groom.photoUrl': 'Foto Mempelai Pria',
  'coupleData.bride.nickname': 'Nama Panggilan Wanita',
  'coupleData.bride.fullName': 'Nama Lengkap Wanita',
  'coupleData.bride.childOrder': 'Urutan Anak Wanita',
  'coupleData.bride.fatherName': 'Nama Ayah Wanita',
  'coupleData.bride.motherName': 'Nama Ibu Wanita',
  'coupleData.bride.instagram': 'Instagram Wanita',
  'coupleData.bride.photoUrl': 'Foto Mempelai Wanita',
  'giftsData.intro': 'Pengantar Amplop Digital',
  'giftsData.recipientName': 'Nama Penerima Kado',
  'giftsData.physicalAddress': 'Alamat Kado Fisik',
  'giftsData.qrisUrl': 'Kode QRIS',
};

export function getInlineFieldLabel(path: string): string {
  if (INLINE_FIELD_LABELS[path]) return INLINE_FIELD_LABELS[path];
  if (path.startsWith('eventsData.')) return 'Detail Acara';
  if (path.startsWith('loveStory.')) return 'Kisah Cinta';
  if (path.startsWith('gallery.')) return 'Foto Galeri';
  if (path.startsWith('giftsData.banks.')) return 'Rekening Amplop';
  if (path.startsWith('coupleData.customImages.')) return 'Foto Template';
  if (path.startsWith('coupleData.customTexts.')) return 'Teks Template';
  return 'Elemen Undangan';
}
