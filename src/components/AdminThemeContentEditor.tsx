import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Code2,
  ExternalLink,
  Gift,
  Heart,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Music,
  Plus,
  RefreshCw,
  Save,
  ScanSearch,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { SafeImage } from './SafeImage.tsx';
import { DEFAULT_MUSIC_TRACKS } from '../constants/assets.ts';
import { uploadAudioFile, uploadCompressedImage } from '../lib/mediaUpload.ts';
import { STANDARD_SLOT_MAPPING_OPTIONS } from '../lib/templateEditableSchema.ts';
import type {
  BankAccount,
  CoupleData,
  GalleryImageRecord,
  GiftsData,
  InvitationRecord,
  LoveStoryItem,
  SectionConfig,
  TemplateFieldRecord,
  ThemeRecord,
  WeddingEvent,
} from '../types/domain.ts';

interface EditableThemeFile {
  filePath: string;
  mimeType: string;
  sizeBytes: number;
}

interface AdminThemeContentEditorProps {
  theme: ThemeRecord;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  flash: (type: 'success' | 'error', text: string) => void;
  onClose: () => void;
  onUpdated?: () => void;
}

type EditorTab = 'couple' | 'events' | 'media' | 'custom' | 'code';

const DEFAULT_SECTION_CONFIG: SectionConfig = {
  showCouple: true,
  showEvents: true,
  showCountdown: true,
  showLoveStory: true,
  showGallery: true,
  showGifts: true,
  showRsvp: true,
  showMusic: true,
};

function createEmptyPerson() {
  return {
    nickname: '',
    fullName: '',
    fatherName: '',
    motherName: '',
    childOrder: '',
    photoUrl: '',
    instagram: '',
  };
}

function normalizeCoupleData(raw?: Partial<CoupleData> | null): CoupleData {
  return {
    groom: { ...createEmptyPerson(), ...(raw?.groom || {}) },
    bride: { ...createEmptyPerson(), ...(raw?.bride || {}) },
    openingQuote: raw?.openingQuote || '',
    quoteSource: raw?.quoteSource || '',
    weddingDateLabel: raw?.weddingDateLabel || '',
    city: raw?.city || '',
    greetingText: raw?.greetingText || '',
    heroSubtitle: raw?.heroSubtitle || '',
    closingGreeting: raw?.closingGreeting || '',
    closingMessage: raw?.closingMessage || '',
    coHosts: raw?.coHosts || '',
    dressCodeNote: raw?.dressCodeNote || '',
    liveStreamUrl: raw?.liveStreamUrl || '',
    igFilterUrl: raw?.igFilterUrl || '',
    closingPhotoUrl: raw?.closingPhotoUrl || '',
    liveStreamPhotoUrl: raw?.liveStreamPhotoUrl || '',
    igFilterPhotoUrl: raw?.igFilterPhotoUrl || '',
    customTexts: { ...(raw?.customTexts || {}) },
    customImages: { ...(raw?.customImages || {}) },
  };
}

function normalizeGiftsData(raw?: Partial<GiftsData> | null): GiftsData {
  return {
    banks: Array.isArray(raw?.banks) ? raw.banks : [],
    qrisUrl: raw?.qrisUrl || '',
    physicalAddress: raw?.physicalAddress || '',
    recipientName: raw?.recipientName || '',
    intro: raw?.intro || '',
  };
}

const SECTION_TOGGLE_ITEMS: Array<{ key: keyof SectionConfig; label: string }> = [
  { key: 'showCouple', label: 'Profil Mempelai' },
  { key: 'showEvents', label: 'Jadwal Acara' },
  { key: 'showCountdown', label: 'Hitung Mundur' },
  { key: 'showLoveStory', label: 'Kisah Cinta' },
  { key: 'showGallery', label: 'Galeri Foto' },
  { key: 'showGifts', label: 'Amplop Digital' },
  { key: 'showRsvp', label: 'RSVP & Ucapan' },
  { key: 'showMusic', label: 'Musik Latar' },
];

export const AdminThemeContentEditor: React.FC<AdminThemeContentEditorProps> = ({
  theme,
  authFetch,
  flash,
  onClose,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>('couple');
  const [previewNonce, setPreviewNonce] = useState(1);

  const [invitation, setInvitation] = useState<InvitationRecord | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coupleData, setCoupleData] = useState<CoupleData>(() => normalizeCoupleData(null));
  const [eventsData, setEventsData] = useState<WeddingEvent[]>([]);
  const [loveStory, setLoveStory] = useState<LoveStoryItem[]>([]);
  const [giftsData, setGiftsData] = useState<GiftsData>(() => normalizeGiftsData(null));
  const [musicUrl, setMusicUrl] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [sectionConfig, setSectionConfig] = useState<SectionConfig>(DEFAULT_SECTION_CONFIG);

  const [gallery, setGallery] = useState<GalleryImageRecord[]>([]);
  const [galleryCaption, setGalleryCaption] = useState('');
  const [templateFields, setTemplateFields] = useState<TemplateFieldRecord[]>([]);
  const [editableFiles, setEditableFiles] = useState<EditableThemeFile[]>([]);
  const [slotMappings, setSlotMappings] = useState<Record<string, string>>(
    () => ({ ...(theme.editableConfig?.slotMappings || {}) }),
  );
  const [savedMappingsJson, setSavedMappingsJson] = useState<string>(
    () => JSON.stringify(theme.editableConfig?.slotMappings || {}),
  );
  const [scanningFields, setScanningFields] = useState(false);
  const [savingMappings, setSavingMappings] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const awaitingScanRef = useRef(false);
  const scanTimeoutRef = useRef<number | null>(null);

  // Code file editor state (for custom ZIP themes)
  const [selectedFilePath, setSelectedFilePath] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);

  const isCustomZipTheme = theme.componentKey.startsWith('custom:') || editableFiles.length > 0;
  const hasUnsavedMappings = useMemo(
    () => JSON.stringify(slotMappings) !== savedMappingsJson,
    [slotMappings, savedMappingsJson],
  );

  const loadContent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/admin/themes/${theme.id}/content`);
      const data = await res.json();
      if (!res.ok) {
        flash('error', data.error || 'Gagal memuat isi template.');
        return;
      }

      const inv: InvitationRecord = data.invitation;
      setInvitation(inv);
      setCoverImageUrl(inv.coverImageUrl || '');
      setCoupleData(normalizeCoupleData(inv.coupleData));
      setEventsData(Array.isArray(inv.eventsData) ? inv.eventsData : []);
      setLoveStory(Array.isArray(inv.loveStory) ? inv.loveStory : []);
      setGiftsData(normalizeGiftsData(inv.giftsData));
      setMusicUrl(inv.musicUrl || '');
      setMusicTitle(inv.musicTitle || '');
      setSectionConfig({ ...DEFAULT_SECTION_CONFIG, ...(inv.sectionConfig || {}) });
      setGallery(Array.isArray(data.gallery) ? data.gallery : []);
      setTemplateFields(Array.isArray(data.templateFields) ? data.templateFields : []);
      const initialMappings: Record<string, string> = {
        ...(data.theme?.editableConfig?.slotMappings || {}),
      };
      setSlotMappings(initialMappings);
      setSavedMappingsJson(JSON.stringify(initialMappings));
      const files: EditableThemeFile[] = Array.isArray(data.editableFiles) ? data.editableFiles : [];
      setEditableFiles(files);
      if (files.length > 0) {
        const preferred =
          files.find((f) => f.filePath.toLowerCase() === 'index.html') || files[0];
        setSelectedFilePath((prev) =>
          prev && files.some((f) => f.filePath === prev) ? prev : preferred.filePath,
        );
      }
    } catch {
      flash('error', 'Terjadi kesalahan jaringan saat memuat isi template.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, flash, theme.id]);

  useEffect(() => {
    loadContent();
  }, [loadContent]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as {
        type?: string;
        fields?: Array<Record<string, unknown>>;
      } | null;
      if (!payload || payload.type !== 'jigsatech:template-schema') return;
      if (!awaitingScanRef.current) return;

      awaitingScanRef.current = false;
      if (scanTimeoutRef.current !== null) {
        window.clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }

      const detected = Array.isArray(payload.fields) ? payload.fields : [];
      if (detected.length === 0) {
        setScanningFields(false);
        flash('error', 'Tidak ada kolom yang terbaca dari pratinjau template ini.');
        return;
      }

      try {
        const res = await authFetch(`/api/admin/themes/${theme.id}/fields`, {
          method: 'PUT',
          body: JSON.stringify({
            fields: detected,
            replace: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          flash('error', data.error || 'Gagal menyinkronkan kolom dari pratinjau.');
          return;
        }
        const nextFields: TemplateFieldRecord[] = Array.isArray(data.templateFields)
          ? data.templateFields
          : [];
        setTemplateFields(nextFields);
        const customCount = nextFields.filter(
          (f) =>
            f.fieldKey.startsWith('coupleData.customTexts.') ||
            f.fieldKey.startsWith('coupleData.customImages.'),
        ).length;
        flash(
          'success',
          `Sinkronisasi selesai: ${customCount} kolom khusus template tersimpan ke database.`,
        );
        onUpdated?.();
      } catch {
        flash('error', 'Terjadi kesalahan jaringan saat menyimpan hasil pemindaian kolom.');
      } finally {
        setScanningFields(false);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      if (scanTimeoutRef.current !== null) {
        window.clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
    };
  }, [authFetch, flash, onUpdated, theme.id]);

  const handleScanFromPreview = () => {
    if (!iframeRef.current?.contentWindow) {
      flash('error', 'Pratinjau belum siap. Tunggu hingga tampilan selesai dimuat lalu coba lagi.');
      return;
    }
    if (scanTimeoutRef.current !== null) {
      window.clearTimeout(scanTimeoutRef.current);
    }
    awaitingScanRef.current = true;
    setScanningFields(true);
    iframeRef.current.contentWindow.postMessage(
      { type: 'jigsatech:request-template-schema' },
      window.location.origin,
    );
    scanTimeoutRef.current = window.setTimeout(() => {
      if (awaitingScanRef.current) {
        awaitingScanRef.current = false;
        setScanningFields(false);
        flash(
          'error',
          'Pratinjau tidak merespons pemindaian. Pastikan halaman pratinjau sudah terbuka penuh atau tema ini menggunakan template HTML/ZIP.',
        );
      }
    }, 6500);
  };

  const handleSaveSlotMappings = async (silent = false): Promise<boolean> => {
    setSavingMappings(true);
    try {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(slotMappings)) {
        if (v && v.trim()) cleaned[k] = v.trim();
      }
      const res = await authFetch(`/api/admin/themes/${theme.id}/fields`, {
        method: 'PUT',
        body: JSON.stringify({ slotMappings: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (!silent) flash('error', data.error || 'Gagal menyimpan pemetaan kolom.');
        return false;
      }
      const saved: Record<string, string> = {
        ...(data.editableConfig?.slotMappings || cleaned),
      };
      setSlotMappings(saved);
      setSavedMappingsJson(JSON.stringify(saved));
      if (Array.isArray(data.templateFields)) {
        setTemplateFields(data.templateFields);
      }
      if (!silent) {
        setPreviewNonce((n) => n + 1);
        flash('success', 'Pemetaan kolom ke data standar berhasil disimpan.');
        onUpdated?.();
      }
      return true;
    } catch {
      if (!silent) flash('error', 'Terjadi kesalahan jaringan saat menyimpan pemetaan kolom.');
      return false;
    } finally {
      setSavingMappings(false);
    }
  };

  const loadFileContent = useCallback(
    async (filePath: string) => {
      if (!filePath) return;
      setLoadingFile(true);
      try {
        const res = await authFetch(
          `/api/admin/themes/${theme.id}/files/read?path=${encodeURIComponent(filePath)}`,
        );
        const data = await res.json();
        if (!res.ok) {
          flash('error', data.error || 'Gagal membaca berkas template.');
          return;
        }
        setFileContent(typeof data.content === 'string' ? data.content : '');
      } catch {
        flash('error', 'Gagal membaca berkas template.');
      } finally {
        setLoadingFile(false);
      }
    },
    [authFetch, flash, theme.id],
  );

  useEffect(() => {
    if (activeTab === 'code' && selectedFilePath) {
      loadFileContent(selectedFilePath);
    }
  }, [activeTab, selectedFilePath, loadFileContent]);

  const customFields = useMemo(
    () =>
      templateFields.filter(
        (f) =>
          f.fieldKey.startsWith('coupleData.customTexts.') ||
          f.fieldKey.startsWith('coupleData.customImages.'),
      ),
    [templateFields],
  );

  const handleSaveContent = async () => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/admin/themes/${theme.id}/content`, {
        method: 'PUT',
        body: JSON.stringify({
          coverImageUrl,
          coupleData,
          eventsData,
          loveStory,
          giftsData,
          musicUrl,
          musicTitle,
          sectionConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('error', data.error || 'Gagal menyimpan isi template.');
        return;
      }
      if (data.invitation) {
        setInvitation(data.invitation);
      }
      if (hasUnsavedMappings) {
        await handleSaveSlotMappings(true);
      }
      setPreviewNonce((n) => n + 1);
      flash('success', `Isi template "${theme.name}" berhasil disimpan.`);
      onUpdated?.();
    } catch {
      flash('error', 'Terjadi kesalahan saat menyimpan isi template.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCodeFile = async () => {
    if (!selectedFilePath) return;
    setSavingFile(true);
    try {
      const res = await authFetch(`/api/admin/themes/${theme.id}/files`, {
        method: 'PUT',
        body: JSON.stringify({
          filePath: selectedFilePath,
          content: fileContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('error', data.error || 'Gagal menyimpan berkas template.');
        return;
      }
      setEditableFiles((prev) =>
        prev.map((f) =>
          f.filePath === selectedFilePath
            ? { ...f, sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : f.sizeBytes }
            : f,
        ),
      );
      setPreviewNonce((n) => n + 1);
      flash('success', `Berkas "${selectedFilePath}" berhasil diperbarui.`);
      if (selectedFilePath.toLowerCase() === 'index.html') {
        await loadContent();
      }
      onUpdated?.();
    } catch {
      flash('error', 'Terjadi kesalahan saat menyimpan berkas template.');
    } finally {
      setSavingFile(false);
    }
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
      flash('success', 'Foto berhasil diunggah. Klik "Simpan Isi Template" untuk menerapkan.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleGalleryUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingKey('gallery-add');
    try {
      const url = await uploadCompressedImage(file, authFetch);
      const res = await authFetch(`/api/admin/themes/${theme.id}/gallery`, {
        method: 'POST',
        body: JSON.stringify({
          imageUrl: url,
          caption: galleryCaption.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('error', data.error || 'Gagal menambahkan foto galeri.');
        return;
      }
      setGallery((prev) => [...prev, data.image]);
      setGalleryCaption('');
      setPreviewNonce((n) => n + 1);
      flash('success', 'Foto berhasil ditambahkan ke galeri template.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Gagal mengunggah foto galeri.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDeleteGallery = async (imageId: string) => {
    try {
      const res = await authFetch(`/api/admin/themes/${theme.id}/gallery/${imageId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        flash('error', data.error || 'Gagal menghapus foto galeri.');
        return;
      }
      setGallery((prev) => prev.filter((img) => img.id !== imageId));
      setPreviewNonce((n) => n + 1);
      flash('success', 'Foto galeri dihapus.');
    } catch {
      flash('error', 'Gagal menghapus foto galeri.');
    }
  };

  const handleMusicUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingKey('music-upload');
    try {
      const url = await uploadAudioFile(file, authFetch);
      setMusicUrl(url);
      if (!musicTitle.trim()) {
        setMusicTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      flash('success', 'Berkas audio diunggah. Klik "Simpan Isi Template" untuk menerapkan.');
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Gagal mengunggah audio.');
    } finally {
      setUploadingKey(null);
    }
  };

  const updateGroom = (field: keyof CoupleData['groom'], value: string) => {
    setCoupleData((prev) => ({ ...prev, groom: { ...prev.groom, [field]: value } }));
  };

  const updateBride = (field: keyof CoupleData['bride'], value: string) => {
    setCoupleData((prev) => ({ ...prev, bride: { ...prev.bride, [field]: value } }));
  };

  const addEvent = () => {
    setEventsData((prev) => [
      ...prev,
      {
        id: `evt-${Date.now()}`,
        title: 'Resepsi Pernikahan',
        date: '2026-10-18',
        startTime: '11:00',
        endTime: '14:00',
        timezone: 'WIB',
        venueName: '',
        address: '',
        mapsUrl: '',
      },
    ]);
  };

  const updateEvent = (index: number, patch: Partial<WeddingEvent>) => {
    setEventsData((prev) => prev.map((ev, i) => (i === index ? { ...ev, ...patch } : ev)));
  };

  const removeEvent = (index: number) => {
    setEventsData((prev) => prev.filter((_, i) => i !== index));
  };

  const addStory = () => {
    setLoveStory((prev) => [
      ...prev,
      {
        id: `story-${Date.now()}`,
        year: '2025',
        title: 'Momen Spesial',
        description: '',
        photoUrl: '',
      },
    ]);
  };

  const updateStory = (index: number, patch: Partial<LoveStoryItem>) => {
    setLoveStory((prev) => prev.map((st, i) => (i === index ? { ...st, ...patch } : st)));
  };

  const removeStory = (index: number) => {
    setLoveStory((prev) => prev.filter((_, i) => i !== index));
  };

  const addBank = () => {
    setGiftsData((prev) => ({
      ...prev,
      banks: [
        ...prev.banks,
        {
          id: `bank-${Date.now()}`,
          bankName: 'BCA',
          accountNumber: '',
          accountHolder: '',
        },
      ],
    }));
  };

  const updateBank = (index: number, patch: Partial<BankAccount>) => {
    setGiftsData((prev) => ({
      ...prev,
      banks: prev.banks.map((b, i) => (i === index ? { ...b, ...patch } : b)),
    }));
  };

  const removeBank = (index: number) => {
    setGiftsData((prev) => ({
      ...prev,
      banks: prev.banks.filter((_, i) => i !== index),
    }));
  };

  const previewUrl = invitation?.slug
    ? `/${invitation.slug}?to=Tamu+Kehormatan&preview=1&v=${previewNonce}`
    : '';
  const publicDemoUrl = invitation?.slug
    ? `/${invitation.slug}?to=Tamu+Kehormatan`
    : '';

  const groupedMappingOptions = useMemo(() => {
    const byKind = {
      text: new Map<string, typeof STANDARD_SLOT_MAPPING_OPTIONS>(),
      image: new Map<string, typeof STANDARD_SLOT_MAPPING_OPTIONS>(),
    };
    const pushOption = (
      targetMap: Map<string, typeof STANDARD_SLOT_MAPPING_OPTIONS>,
      opt: (typeof STANDARD_SLOT_MAPPING_OPTIONS)[number],
    ) => {
      const list = targetMap.get(opt.group) || [];
      list.push(opt);
      targetMap.set(opt.group, list);
    };
    for (const opt of STANDARD_SLOT_MAPPING_OPTIONS) {
      if (opt.kind === 'text' || opt.kind === 'any') {
        pushOption(byKind.text, opt);
      }
      if (opt.kind === 'image' || opt.kind === 'any') {
        pushOption(byKind.image, opt);
      }
    }
    return {
      text: Array.from(byKind.text.entries()),
      image: Array.from(byKind.image.entries()),
    };
  }, []);

  const mappingLabelByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of STANDARD_SLOT_MAPPING_OPTIONS) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, []);

  const mappedCustomFieldCount = useMemo(
    () =>
      customFields.filter((f) => {
        const slotKey = f.fieldKey.replace(/^coupleData\.(customTexts|customImages)\./, '');
        return Boolean(slotMappings[slotKey]);
      }).length,
    [customFields, slotMappings],
  );

  const tabs: Array<{ id: EditorTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; badge?: number }> = [
    { id: 'couple', label: 'Mempelai & Sampul', icon: Users },
    { id: 'events', label: 'Acara & Kisah', icon: Calendar },
    { id: 'media', label: 'Galeri, Amplop & Musik', icon: ImageIcon },
    ...(customFields.length > 0 || isCustomZipTheme
      ? [{ id: 'custom' as const, label: 'Kolom Khusus', icon: Layers, badge: customFields.length }]
      : []),
    ...(editableFiles.length > 0
      ? [{ id: 'code' as const, label: 'Kode Template (ZIP)', icon: Code2, badge: editableFiles.length }]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-neutral-200 rounded-md p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="mt-0.5 p-2 rounded-md border border-neutral-200 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 shrink-0 transition-colors"
            aria-label="Kembali ke daftar tema"
            title="Kembali ke daftar tema"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-neutral-900 truncate">
                Edit Isi Template: {theme.name}
              </h2>
              <span className="text-[11px] text-neutral-500 bg-neutral-100 border border-neutral-200 px-2 py-0.5 rounded">
                {theme.category}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              Perubahan diterapkan ke tampilan demo katalog tema ini
              {invitation?.slug ? ` (/${invitation.slug})` : ''} tanpa mengubah undangan milik klien.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {publicDemoUrl && (
            <a
              href={publicDemoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md text-neutral-700 hover:bg-neutral-50 transition-colors"
            >
              <span>Buka Demo</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
            </a>
          )}
          <button
            type="button"
            onClick={handleSaveContent}
            disabled={loading || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 disabled:opacity-50 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
            ) : (
              <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
            )}
            <span>{saving ? 'Menyimpan...' : 'Simpan Isi Template'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-neutral-200 rounded-md p-12 flex items-center justify-center gap-2 text-sm text-neutral-500">
          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
          <span>Memuat isi template dari database...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Editor Tabs & Forms */}
          <div className="xl:col-span-7 space-y-5">
            {/* Sub-navigation tabs */}
            <div className="bg-white border border-neutral-200 rounded-md p-1.5 flex items-center gap-1 overflow-x-auto">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: MEMPELAI & SAMPUL */}
            {activeTab === 'couple' && (
              <div className="space-y-5">
                {/* Sampul & Informasi Utama */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-neutral-900">Sampul & Info Utama</h3>

                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    <div className="w-28 aspect-[4/3] rounded-md overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                      <SafeImage
                        src={coverImageUrl}
                        alt="Foto sampul template"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label className="text-xs font-medium text-neutral-700">Foto Sampul Utama</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={coverImageUrl}
                          onChange={(e) => setCoverImageUrl(e.target.value)}
                          placeholder="/src/assets/images/..."
                          className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{uploadingKey === 'cover' ? 'Mengunggah...' : 'Unggah'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) =>
                              handleImageUpload('cover', e.target.files?.[0], setCoverImageUrl)
                            }
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Label Tanggal Pernikahan</label>
                      <input
                        type="text"
                        value={coupleData.weddingDateLabel}
                        onChange={(e) =>
                          setCoupleData((p) => ({ ...p, weddingDateLabel: e.target.value }))
                        }
                        placeholder="Minggu, 18 Oktober 2026"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Kota / Lokasi</label>
                      <input
                        type="text"
                        value={coupleData.city}
                        onChange={(e) => setCoupleData((p) => ({ ...p, city: e.target.value }))}
                        placeholder="Jakarta Selatan"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Subjudul Sampul</label>
                      <input
                        type="text"
                        value={coupleData.heroSubtitle || ''}
                        onChange={(e) =>
                          setCoupleData((p) => ({ ...p, heroSubtitle: e.target.value }))
                        }
                        placeholder="The Wedding Celebration"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Salam Pembuka</label>
                      <input
                        type="text"
                        value={coupleData.greetingText || ''}
                        onChange={(e) =>
                          setCoupleData((p) => ({ ...p, greetingText: e.target.value }))
                        }
                        placeholder="Assalamu'alaikum Warahmatullahi Wabarakatuh"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-neutral-700">Kutipan / Doa Pembuka</label>
                    <textarea
                      rows={3}
                      value={coupleData.openingQuote}
                      onChange={(e) =>
                        setCoupleData((p) => ({ ...p, openingQuote: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Sumber Kutipan</label>
                      <input
                        type="text"
                        value={coupleData.quoteSource}
                        onChange={(e) =>
                          setCoupleData((p) => ({ ...p, quoteSource: e.target.value }))
                        }
                        placeholder="QS. Ar-Rum: 21"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Salam Penutup</label>
                      <input
                        type="text"
                        value={coupleData.closingGreeting || ''}
                        onChange={(e) =>
                          setCoupleData((p) => ({ ...p, closingGreeting: e.target.value }))
                        }
                        placeholder="Terima Kasih"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-neutral-700">Pesan Penutup</label>
                    <textarea
                      rows={2}
                      value={coupleData.closingMessage || ''}
                      onChange={(e) =>
                        setCoupleData((p) => ({ ...p, closingMessage: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                </div>

                {/* Mempelai Pria */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-neutral-900">Mempelai Pria</h3>
                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    <div className="w-20 h-20 rounded-md overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                      <SafeImage
                        src={coupleData.groom.photoUrl}
                        alt="Foto mempelai pria"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label className="text-xs font-medium text-neutral-700">Foto Mempelai Pria</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={coupleData.groom.photoUrl}
                          onChange={(e) => updateGroom('photoUrl', e.target.value)}
                          className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{uploadingKey === 'groom' ? 'Mengunggah...' : 'Unggah'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) =>
                              handleImageUpload('groom', e.target.files?.[0], (url) =>
                                updateGroom('photoUrl', url),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Panggilan</label>
                      <input
                        type="text"
                        value={coupleData.groom.nickname}
                        onChange={(e) => updateGroom('nickname', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Lengkap</label>
                      <input
                        type="text"
                        value={coupleData.groom.fullName}
                        onChange={(e) => updateGroom('fullName', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Urutan Putra</label>
                      <input
                        type="text"
                        value={coupleData.groom.childOrder}
                        onChange={(e) => updateGroom('childOrder', e.target.value)}
                        placeholder="Putra Pertama dari"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Instagram</label>
                      <input
                        type="text"
                        value={coupleData.groom.instagram}
                        onChange={(e) => updateGroom('instagram', e.target.value)}
                        placeholder="@username"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Ayah</label>
                      <input
                        type="text"
                        value={coupleData.groom.fatherName}
                        onChange={(e) => updateGroom('fatherName', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Ibu</label>
                      <input
                        type="text"
                        value={coupleData.groom.motherName}
                        onChange={(e) => updateGroom('motherName', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>
                </div>

                {/* Mempelai Wanita */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-neutral-900">Mempelai Wanita</h3>
                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    <div className="w-20 h-20 rounded-md overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                      <SafeImage
                        src={coupleData.bride.photoUrl}
                        alt="Foto mempelai wanita"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label className="text-xs font-medium text-neutral-700">Foto Mempelai Wanita</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={coupleData.bride.photoUrl}
                          onChange={(e) => updateBride('photoUrl', e.target.value)}
                          className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{uploadingKey === 'bride' ? 'Mengunggah...' : 'Unggah'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) =>
                              handleImageUpload('bride', e.target.files?.[0], (url) =>
                                updateBride('photoUrl', url),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Panggilan</label>
                      <input
                        type="text"
                        value={coupleData.bride.nickname}
                        onChange={(e) => updateBride('nickname', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Lengkap</label>
                      <input
                        type="text"
                        value={coupleData.bride.fullName}
                        onChange={(e) => updateBride('fullName', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Urutan Putri</label>
                      <input
                        type="text"
                        value={coupleData.bride.childOrder}
                        onChange={(e) => updateBride('childOrder', e.target.value)}
                        placeholder="Putri Kedua dari"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Instagram</label>
                      <input
                        type="text"
                        value={coupleData.bride.instagram}
                        onChange={(e) => updateBride('instagram', e.target.value)}
                        placeholder="@username"
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Ayah</label>
                      <input
                        type="text"
                        value={coupleData.bride.fatherName}
                        onChange={(e) => updateBride('fatherName', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Ibu</label>
                      <input
                        type="text"
                        value={coupleData.bride.motherName}
                        onChange={(e) => updateBride('motherName', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ACARA & KISAH CINTA */}
            {activeTab === 'events' && (
              <div className="space-y-5">
                {/* Daftar Acara */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-900">Rangkaian Acara</h3>
                      <p className="text-xs text-neutral-500">Akad Nikah, Resepsi, atau acara tambahan lainnya.</p>
                    </div>
                    <button
                      type="button"
                      onClick={addEvent}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-md hover:bg-neutral-50"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Tambah Acara</span>
                    </button>
                  </div>

                  {eventsData.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-4 text-center border border-dashed border-neutral-200 rounded-md">
                      Belum ada acara. Klik "Tambah Acara" untuk menambahkan.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {eventsData.map((evt, idx) => (
                        <div
                          key={evt.id || idx}
                          className="p-4 border border-neutral-200 rounded-md space-y-3 bg-neutral-50/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-neutral-700">
                              Acara #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeEvent(idx)}
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                              <span>Hapus</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Nama Acara</label>
                              <input
                                type="text"
                                value={evt.title}
                                onChange={(e) => updateEvent(idx, { title: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Tanggal</label>
                              <input
                                type="date"
                                value={evt.date}
                                onChange={(e) => updateEvent(idx, { date: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Mulai</label>
                              <input
                                type="time"
                                value={evt.startTime}
                                onChange={(e) => updateEvent(idx, { startTime: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Selesai</label>
                              <input
                                type="time"
                                value={evt.endTime}
                                onChange={(e) => updateEvent(idx, { endTime: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Zona Waktu</label>
                              <select
                                value={evt.timezone || 'WIB'}
                                onChange={(e) => updateEvent(idx, { timezone: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              >
                                <option value="WIB">WIB</option>
                                <option value="WITA">WITA</option>
                                <option value="WIT">WIT</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Nama Lokasi / Gedung</label>
                              <input
                                type="text"
                                value={evt.venueName}
                                onChange={(e) => updateEvent(idx, { venueName: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Tautan Google Maps</label>
                              <input
                                type="url"
                                value={evt.mapsUrl}
                                onChange={(e) => updateEvent(idx, { mapsUrl: e.target.value })}
                                placeholder="https://maps.google.com/..."
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-medium text-neutral-700">Alamat Lengkap</label>
                            <textarea
                              rows={2}
                              value={evt.address}
                              onChange={(e) => updateEvent(idx, { address: e.target.value })}
                              className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Kisah Cinta */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Heart className="w-4 h-4 text-neutral-600" strokeWidth={1.5} />
                      <div>
                        <h3 className="text-sm font-semibold text-neutral-900">Kisah Cinta</h3>
                        <p className="text-xs text-neutral-500">Linimasa cerita perjalanan pasangan.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={addStory}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-md hover:bg-neutral-50"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Tambah Cerita</span>
                    </button>
                  </div>

                  {loveStory.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-4 text-center border border-dashed border-neutral-200 rounded-md">
                      Belum ada cerita. Klik "Tambah Cerita" untuk menambahkan.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {loveStory.map((story, idx) => (
                        <div
                          key={story.id || idx}
                          className="p-4 border border-neutral-200 rounded-md space-y-3 bg-neutral-50/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-neutral-700">
                              Babak #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeStory(idx)}
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                              <span>Hapus</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Tahun / Waktu</label>
                              <input
                                type="text"
                                value={story.year}
                                onChange={(e) => updateStory(idx, { year: e.target.value })}
                                placeholder="2023"
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-xs font-medium text-neutral-700">Judul Momen</label>
                              <input
                                type="text"
                                value={story.title}
                                onChange={(e) => updateStory(idx, { title: e.target.value })}
                                className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-medium text-neutral-700">Deskripsi</label>
                            <textarea
                              rows={2}
                              value={story.description}
                              onChange={(e) => updateStory(idx, { description: e.target.value })}
                              className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-medium text-neutral-700">Foto Momen (Opsional)</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={story.photoUrl || ''}
                                onChange={(e) => updateStory(idx, { photoUrl: e.target.value })}
                                placeholder="URL foto..."
                                className="flex-1 px-3 py-2 text-xs bg-white border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                              />
                              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                                <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                                <span>
                                  {uploadingKey === `story-${idx}` ? 'Mengunggah...' : 'Unggah'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) =>
                                    handleImageUpload(`story-${idx}`, e.target.files?.[0], (url) =>
                                      updateStory(idx, { photoUrl: url }),
                                    )
                                  }
                                />
                              </label>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: GALERI, AMPLOP, MUSIK & PENGATURAN */}
            {activeTab === 'media' && (
              <div className="space-y-5">
                {/* Galeri Foto */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900">Galeri Foto Template</h3>
                    <p className="text-xs text-neutral-500">
                      Unggah atau hapus foto galeri yang tampil di demo tema ini. Perubahan galeri langsung tersimpan.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={galleryCaption}
                      onChange={(e) => setGalleryCaption(e.target.value)}
                      placeholder="Keterangan foto (opsional)..."
                      className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {uploadingKey === 'gallery-add' ? 'Mengunggah...' : 'Tambah Foto Galeri'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleGalleryUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>

                  {gallery.length === 0 ? (
                    <p className="text-xs text-neutral-500 py-5 text-center border border-dashed border-neutral-200 rounded-md">
                      Belum ada foto di galeri demo tema ini.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {gallery.map((img) => (
                        <div
                          key={img.id}
                          className="relative group border border-neutral-200 rounded-md overflow-hidden bg-neutral-100"
                        >
                          <div className="aspect-[4/3]">
                            <SafeImage
                              src={img.imageUrl}
                              alt={img.caption || 'Foto galeri'}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          {img.caption && (
                            <p className="px-2 py-1 text-[11px] text-neutral-600 bg-white truncate">
                              {img.caption}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteGallery(img.id)}
                            className="absolute top-1.5 right-1.5 p-1.5 bg-white/90 text-red-600 rounded shadow-xs hover:bg-red-600 hover:text-white transition-colors"
                            aria-label="Hapus foto galeri"
                            title="Hapus foto"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Amplop Digital */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-neutral-600" strokeWidth={1.5} />
                      <h3 className="text-sm font-semibold text-neutral-900">Amplop Digital & Kado Fisik</h3>
                    </div>
                    <button
                      type="button"
                      onClick={addBank}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-md hover:bg-neutral-50"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Tambah Rekening</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {giftsData.banks.map((bank, idx) => (
                      <div
                        key={bank.id || idx}
                        className="p-3 border border-neutral-200 rounded-md bg-neutral-50/40 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                      >
                        <div className="sm:col-span-3 space-y-1">
                          <label className="text-[11px] font-medium text-neutral-600">Bank / E-Wallet</label>
                          <input
                            type="text"
                            value={bank.bankName}
                            onChange={(e) => updateBank(idx, { bankName: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-neutral-300 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-[11px] font-medium text-neutral-600">No. Rekening</label>
                          <input
                            type="text"
                            value={bank.accountNumber}
                            onChange={(e) => updateBank(idx, { accountNumber: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-neutral-300 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-[11px] font-medium text-neutral-600">Atas Nama</label>
                          <input
                            type="text"
                            value={bank.accountHolder}
                            onChange={(e) => updateBank(idx, { accountHolder: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-neutral-300 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeBank(idx)}
                            className="p-1.5 text-neutral-400 hover:text-red-600"
                            aria-label="Hapus rekening"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Nama Penerima Kado</label>
                      <input
                        type="text"
                        value={giftsData.recipientName}
                        onChange={(e) =>
                          setGiftsData((p) => ({ ...p, recipientName: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">Gambar QRIS (Opsional)</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={giftsData.qrisUrl}
                          onChange={(e) => setGiftsData((p) => ({ ...p, qrisUrl: e.target.value }))}
                          placeholder="URL gambar QRIS..."
                          className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md"
                        />
                        <label className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{uploadingKey === 'qris' ? '...' : 'Unggah'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) =>
                              handleImageUpload('qris', e.target.files?.[0], (url) =>
                                setGiftsData((p) => ({ ...p, qrisUrl: url })),
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-neutral-700">Alamat Pengiriman Kado</label>
                    <textarea
                      rows={2}
                      value={giftsData.physicalAddress}
                      onChange={(e) =>
                        setGiftsData((p) => ({ ...p, physicalAddress: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md"
                    />
                  </div>
                </div>

                {/* Musik & Bagian Aktif */}
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-5">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Music className="w-4 h-4 text-neutral-600" strokeWidth={1.5} />
                      <h3 className="text-sm font-semibold text-neutral-900">Musik Latar</h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-neutral-700">Pilih Musik Bawaan</label>
                        <select
                          value={
                            DEFAULT_MUSIC_TRACKS.some((t) => t.id === musicUrl) ? musicUrl : ''
                          }
                          onChange={(e) => {
                            const found = DEFAULT_MUSIC_TRACKS.find((t) => t.id === e.target.value);
                            if (found) {
                              setMusicUrl(found.id);
                              setMusicTitle(found.title);
                            }
                          }}
                          className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md bg-white"
                        >
                          <option value="">-- Kustom / URL Audio --</option>
                          {DEFAULT_MUSIC_TRACKS.map((track) => (
                            <option key={track.id} value={track.id}>
                              {track.title} ({track.mood})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-neutral-700">Judul Lagu</label>
                        <input
                          type="text"
                          value={musicTitle}
                          onChange={(e) => setMusicTitle(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-neutral-700">URL Audio / Unggah MP3</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={musicUrl}
                          onChange={(e) => setMusicUrl(e.target.value)}
                          placeholder="preset:melodi-pagi atau https://..."
                          className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md"
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{uploadingKey === 'music-upload' ? 'Mengunggah...' : 'Unggah MP3'}</span>
                          <input
                            type="file"
                            accept="audio/*"
                            className="sr-only"
                            onChange={(e) => handleMusicUpload(e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-neutral-200 pt-4 space-y-3">
                    <h3 className="text-sm font-semibold text-neutral-900">Bagian yang Ditampilkan</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {SECTION_TOGGLE_ITEMS.map((item) => (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer select-none p-2 border border-neutral-200 rounded-md hover:bg-neutral-50"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(sectionConfig[item.key])}
                            onChange={(e) =>
                              setSectionConfig((prev) => ({
                                ...prev,
                                [item.key]: e.target.checked,
                              }))
                            }
                            className="rounded border-neutral-300"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: KOLOM KHUSUS TEMPLATE */}
            {activeTab === 'custom' && (customFields.length > 0 || isCustomZipTheme) && (
              <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900">
                      Kolom Khusus Template ({customFields.length})
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Pindai slot langsung dari DOM pratinjau agar 100% sinkron, lalu hubungkan slot ke data standar agar otomatis mengikuti form klien.
                    </p>
                    {customFields.length > 0 && (
                      <p className="text-[11px] text-neutral-500 mt-1">
                        Terhubung ke data standar:{' '}
                        <span className="font-medium text-neutral-800">
                          {mappedCustomFieldCount}
                        </span>{' '}
                        dari {customFields.length} kolom
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {isCustomZipTheme && (
                      <button
                        type="button"
                        onClick={handleScanFromPreview}
                        disabled={scanningFields || !previewUrl}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-md text-neutral-800 bg-white hover:bg-neutral-50 disabled:opacity-50 transition-colors"
                      >
                        {scanningFields ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                        ) : (
                          <ScanSearch className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                        <span>
                          {scanningFields ? 'Memindai...' : 'Pindai Ulang Kolom dari Preview'}
                        </span>
                      </button>
                    )}
                    {customFields.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSaveSlotMappings(false)}
                        disabled={savingMappings || !hasUnsavedMappings}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 disabled:opacity-40 transition-colors"
                      >
                        {savingMappings ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                        <span>{savingMappings ? 'Menyimpan...' : 'Simpan Pemetaan'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {customFields.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-neutral-200 rounded-md space-y-2">
                    <p className="text-xs text-neutral-600">
                      Belum ada kolom khusus yang tersimpan untuk template ini.
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      Klik &ldquo;Pindai Ulang Kolom dari Preview&rdquo; setelah pratinjau di kanan selesai dimuat untuk membaca semua slot teks, foto, dan embed peta.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {customFields.map((field) => {
                      const isImage = field.fieldKey.startsWith('coupleData.customImages.');
                      const slotKey = field.fieldKey.replace(
                        /^coupleData\.(customTexts|customImages)\./,
                        '',
                      );
                      const mappedTarget = slotMappings[slotKey] || '';
                      const mappedTargetLabel = mappedTarget
                        ? mappingLabelByValue.get(mappedTarget) || mappedTarget
                        : '';
                      const optionGroups = isImage
                        ? groupedMappingOptions.image
                        : groupedMappingOptions.text;
                      const currentVal = isImage
                        ? coupleData.customImages?.[slotKey] ?? field.defaultValue ?? ''
                        : coupleData.customTexts?.[slotKey] ?? field.defaultValue ?? '';

                      return (
                        <div
                          key={field.fieldKey}
                          className="space-y-2 pb-4 border-b border-neutral-100 last:border-b-0"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <label className="text-xs font-medium text-neutral-800 block">
                                {field.label || slotKey}
                              </label>
                              <span className="text-[10px] font-mono text-neutral-400 break-all">
                                {slotKey}
                              </span>
                            </div>
                            <span className="text-[10px] text-neutral-400 shrink-0">
                              {field.sectionName} · {isImage ? 'Gambar' : 'Teks'}
                            </span>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-neutral-50 border border-neutral-200/80 rounded-md px-2.5 py-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-600 shrink-0">
                              <Link2 className="w-3.5 h-3.5 text-neutral-500" strokeWidth={1.5} />
                              <span>Hubungkan ke Data Standar:</span>
                            </div>
                            <select
                              value={mappedTarget}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setSlotMappings((prev) => {
                                  const next = { ...prev };
                                  if (!nextVal) {
                                    delete next[slotKey];
                                  } else {
                                    next[slotKey] = nextVal;
                                  }
                                  return next;
                                });
                              }}
                              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-neutral-300 rounded focus:outline-none focus:border-neutral-900"
                            >
                              <option value="">Manual / Teks Bebas (Tidak Terhubung)</option>
                              {optionGroups.map(([groupName, items]) => (
                                <optgroup key={groupName} label={groupName}>
                                  {items.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </optgroup>
                              ))}
                            </select>
                          </div>

                          {mappedTarget && (
                            <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded px-2.5 py-1.5">
                              Otomatis terisi dari <span className="font-medium">{mappedTargetLabel}</span>. Kolom ini tidak akan tampil ganda di bagian Kolom Tambahan dasbor klien.
                            </p>
                          )}

                          {isImage ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={currentVal}
                                onChange={(e) =>
                                  setCoupleData((prev) => ({
                                    ...prev,
                                    customImages: {
                                      ...(prev.customImages || {}),
                                      [slotKey]: e.target.value,
                                    },
                                  }))
                                }
                                placeholder={mappedTarget ? 'Opsional: isi jika ingin menimpa gambar standar di demo' : 'URL gambar...'}
                                className="flex-1 px-3 py-2 text-xs border border-neutral-300 rounded-md"
                              />
                              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md bg-white hover:bg-neutral-50 cursor-pointer shrink-0">
                                <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                                <span>{uploadingKey === `ci-${slotKey}` ? '...' : 'Unggah'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) =>
                                    handleImageUpload(`ci-${slotKey}`, e.target.files?.[0], (url) =>
                                      setCoupleData((prev) => ({
                                        ...prev,
                                        customImages: {
                                          ...(prev.customImages || {}),
                                          [slotKey]: url,
                                        },
                                      })),
                                    )
                                  }
                                />
                              </label>
                            </div>
                          ) : currentVal.length > 90 ? (
                            <textarea
                              rows={3}
                              value={currentVal}
                              onChange={(e) =>
                                setCoupleData((prev) => ({
                                  ...prev,
                                  customTexts: {
                                    ...(prev.customTexts || {}),
                                    [slotKey]: e.target.value,
                                  },
                                }))
                              }
                              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md"
                            />
                          ) : (
                            <input
                              type="text"
                              value={currentVal}
                              onChange={(e) =>
                                setCoupleData((prev) => ({
                                  ...prev,
                                  customTexts: {
                                    ...(prev.customTexts || {}),
                                    [slotKey]: e.target.value,
                                  },
                                }))
                              }
                              className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-md"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: KODE TEMPLATE (ZIP) */}
            {activeTab === 'code' && editableFiles.length > 0 && (
              <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900">
                      Editor Berkas Template ZIP
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Ubah langsung HTML, CSS, atau JS bawaan tema kustom. Menyimpan{' '}
                      <code className="text-neutral-700">index.html</code> otomatis memindai ulang kolom isi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveCodeFile}
                    disabled={loadingFile || savingFile || !selectedFilePath}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 disabled:opacity-50 shrink-0"
                  >
                    {savingFile ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                    ) : (
                      <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
                    )}
                    <span>{savingFile ? 'Menyimpan Berkas...' : 'Simpan Berkas'}</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={selectedFilePath}
                    onChange={(e) => setSelectedFilePath(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs font-mono border border-neutral-300 rounded-md bg-white focus:outline-none focus:border-neutral-900"
                  >
                    {editableFiles.map((f) => (
                      <option key={f.filePath} value={f.filePath}>
                        {f.filePath} ({(f.sizeBytes / 1024).toFixed(1)} KB)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => loadFileContent(selectedFilePath)}
                    disabled={loadingFile}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-md hover:bg-neutral-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingFile ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                    <span>Muat Ulang</span>
                  </button>
                </div>

                {loadingFile ? (
                  <div className="h-80 flex items-center justify-center border border-neutral-200 rounded-md bg-neutral-50 text-xs text-neutral-500 gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                    <span>Membaca berkas {selectedFilePath}...</span>
                  </div>
                ) : (
                  <textarea
                    value={fileContent}
                    onChange={(e) => setFileContent(e.target.value)}
                    spellCheck={false}
                    rows={22}
                    className="w-full p-3 text-xs font-mono leading-relaxed bg-neutral-950 text-neutral-100 border border-neutral-800 rounded-md focus:outline-none focus:ring-1 focus:ring-neutral-500"
                  />
                )}
              </div>
            )}
          </div>

          {/* Right Column: Live Mobile Preview */}
          <div className="xl:col-span-5 xl:sticky xl:top-6">
            <div className="bg-white border border-neutral-200 rounded-md overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-neutral-900">Pratinjau Langsung</h3>
                  <p className="text-[11px] text-neutral-500">
                    Otomatis diperbarui setelah Anda menyimpan perubahan
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isCustomZipTheme && previewUrl && (
                    <button
                      type="button"
                      onClick={handleScanFromPreview}
                      disabled={scanningFields}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-neutral-700 border border-neutral-200 rounded hover:bg-neutral-50 hover:text-neutral-900 disabled:opacity-50 transition-colors"
                      title="Pindai ulang daftar kolom langsung dari DOM pratinjau"
                    >
                      {scanningFields ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
                      ) : (
                        <ScanSearch className="w-3.5 h-3.5" strokeWidth={1.5} />
                      )}
                      <span>Pindai</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-neutral-600 border border-neutral-200 rounded hover:bg-neutral-50 hover:text-neutral-900 transition-colors"
                    title="Muat ulang pratinjau"
                  >
                    <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Segarkan</span>
                  </button>
                </div>
              </div>

              <div className="p-4 bg-neutral-100/70 flex justify-center">
                {previewUrl ? (
                  <div className="w-full max-w-[380px] h-[640px] bg-white rounded-2xl border border-neutral-300 shadow-sm overflow-hidden">
                    <iframe
                      ref={iframeRef}
                      key={previewNonce}
                      src={previewUrl}
                      title={`Pratinjau ${theme.name}`}
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : (
                  <div className="w-full h-96 flex items-center justify-center text-xs text-neutral-500">
                    Pratinjau belum tersedia.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
