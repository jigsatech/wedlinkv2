import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Heart,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  Maximize2,
  MessageSquare,
  Monitor,
  Music,
  Palette,
  PanelRight,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { DashboardShell, type NavItem } from '../components/DashboardShell.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { ThemeThumbnail } from '../components/ThemeThumbnail.tsx';
import { uploadAudioFile, uploadCompressedImage } from '../lib/mediaUpload.ts';
import {
  canonicalizeEditablePath,
  classifyCustomFieldCategory,
  formatCustomFieldLabel,
  isDateOrCoupleNameText,
  isMeaningfulCustomTemplateField,
  type CustomFieldCategory,
} from '../lib/templateEditableSchema.ts';
import { DEFAULT_MUSIC_TRACKS } from '../constants/assets.ts';
import type {
  BankAccount,
  GalleryImageRecord,
  GuestRecord,
  InvitationRecord,
  LoveStoryItem,
  RsvpRecord,
  TemplateFieldRecord,
  ThemeRecord,
  WeddingEvent,
} from '../types/domain.ts';

const CLIENT_NAV: NavItem[] = [
  { id: 'overview', label: 'Beranda', icon: LayoutDashboard },
  { id: 'couple', label: 'Mempelai & Acara', icon: Heart },
  { id: 'theme', label: 'Tampilan Undangan', icon: Palette },
  { id: 'media', label: 'Galeri, Cerita & Musik', icon: ImageIcon },
  { id: 'gifts', label: 'Amplop Digital', icon: Gift },
  { id: 'guests', label: 'Buku Tamu & Link WA', icon: Users },
  { id: 'rsvps', label: 'Daftar RSVP & Ucapan', icon: MessageSquare },
];

export default function ClientDashboard() {
  const { profile, authFetch, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [invitation, setInvitation] = useState<InvitationRecord | null>(null);
  const [templateFields, setTemplateFields] = useState<TemplateFieldRecord[]>([]);
  const [templateFieldFilter, setTemplateFieldFilter] = useState<'all' | 'text' | 'image'>('all');
  const [templateFieldSearch, setTemplateFieldSearch] = useState('');
  const [syncingTemplateFields, setSyncingTemplateFields] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [availableThemes, setAvailableThemes] = useState<ThemeRecord[]>([]);
  const [gallery, setGallery] = useState<GalleryImageRecord[]>([]);
  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [rsvps, setRsvps] = useState<RsvpRecord[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Guest creation states
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestGroup, setGuestGroup] = useState('Umum');
  const [bulkGuestsText, setBulkGuestsText] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [guestSearch, setGuestSearch] = useState('');

  // RSVP filter states
  const [rsvpFilter, setRsvpFilter] = useState<'all' | 'hadir' | 'tidak_hadir' | 'ragu'>('all');
  const [rsvpSearch, setRsvpSearch] = useState('');

  // Gallery caption input
  const [galleryCaption, setGalleryCaption] = useState('');

  // Live preview state (side-by-side beside form columns + optional fullscreen modal)
  const [showSidePreview, setShowSidePreview] = useState(true);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [previewGuest, setPreviewGuest] = useState('Tamu Kehormatan');
  const [debouncedPreviewGuest, setDebouncedPreviewGuest] = useState('Tamu Kehormatan');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [previewBoxSize, setPreviewBoxSize] = useState({ width: 0, height: 0 });
  const sidePreviewBoxRef = useRef<HTMLDivElement | null>(null);
  const sidePreviewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const dirtyGalleryIdsRef = useRef<Set<string>>(new Set());
  const savedSignatureRef = useRef<string>('');
  const saveInvitationRef = useRef<
    ((partial?: Partial<InvitationRecord>, options?: { silent?: boolean }) => Promise<void>) | null
  >(null);

  const buildInvitationSignature = (inv: InvitationRecord | null) => {
    if (!inv) return '';
    return JSON.stringify({
      slug: inv.slug,
      status: inv.status,
      themeId: inv.themeId,
      coverImageUrl: inv.coverImageUrl,
      coupleData: inv.coupleData,
      eventsData: inv.eventsData,
      loveStory: inv.loveStory,
      giftsData: inv.giftsData,
      musicUrl: inv.musicUrl,
      musicTitle: inv.musicTitle,
      whatsappTemplate: inv.whatsappTemplate,
      sectionConfig: inv.sectionConfig,
    });
  };

  const flashNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/client/workspace');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat data.');
      setInvitation(data.invitation);
      setTemplateFields(Array.isArray(data.templateFields) ? data.templateFields : []);
      savedSignatureRef.current = buildInvitationSignature(data.invitation);
      setAutoSaveState('idle');
      setAvailableThemes(data.themes || []);
      setGallery(data.invitation?.gallery || []);
      setGuests(data.guests || []);
      setRsvps(data.rsvps || []);
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal memuat dasbor.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const saveInvitation = async (
    partial?: Partial<InvitationRecord>,
    options?: { silent?: boolean },
  ) => {
    if (!invitation) return;
    const isSilent = Boolean(options?.silent);
    if (isSilent) {
      setAutoSaveState('saving');
    } else {
      setSaving(true);
    }
    const payload = { ...invitation, ...(partial || {}) };
    const isThemeSwitch = Boolean(partial?.themeId && partial.themeId !== invitation.themeId);
    try {
      const requestBody = isThemeSwitch
        ? { themeId: payload.themeId }
        : {
            slug: payload.slug,
            status: payload.status,
            themeId: payload.themeId,
            coverImageUrl: payload.coverImageUrl,
            coupleData: payload.coupleData,
            eventsData: payload.eventsData,
            loveStory: payload.loveStory,
            giftsData: payload.giftsData,
            musicUrl: payload.musicUrl,
            musicTitle: payload.musicTitle,
            whatsappTemplate: payload.whatsappTemplate,
            sectionConfig: payload.sectionConfig,
          };
      const res = await authFetch('/api/client/invitation', {
        method: 'PUT',
        body: JSON.stringify(requestBody),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan perubahan.');

      if (dirtyGalleryIdsRef.current.size > 0) {
        const dirtyIds = Array.from(dirtyGalleryIdsRef.current);
        const galleryById = new Map(gallery.map((item) => [item.id, item]));
        for (const gId of dirtyIds) {
          const item = galleryById.get(gId);
          if (!item) continue;
          const gRes = await authFetch(`/api/client/gallery/${gId}`, {
            method: 'PATCH',
            body: JSON.stringify({ imageUrl: item.imageUrl, caption: item.caption }),
          });
          if (!gRes.ok) {
            const gErr = await gRes.json().catch(() => ({}));
            throw new Error(gErr.error || 'Gagal menyimpan perubahan foto galeri.');
          }
        }
        dirtyGalleryIdsRef.current.clear();
      }

      const resolvedTheme =
        data.invitation?.theme ||
        availableThemes.find((t) => t.id === (data.invitation?.themeId || payload.themeId)) ||
        invitation.theme ||
        null;
      const mergedInvitation: InvitationRecord = {
        ...invitation,
        ...data.invitation,
        theme: resolvedTheme,
      };
      savedSignatureRef.current = buildInvitationSignature(mergedInvitation);
      setAutoSaveState('saved');
      if (!isSilent || isThemeSwitch) {
        setInvitation(mergedInvitation);
      }
      if (Array.isArray(data.templateFields)) {
        setTemplateFields(data.templateFields);
      }
      if (isThemeSwitch) {
        setPreviewNonce((n) => n + 1);
      }
      if (!isSilent) {
        flashNotice(
          'success',
          isThemeSwitch
            ? 'Template tema undangan berhasil diperbarui.'
            : 'Perubahan undangan berhasil disimpan.',
        );
      }
    } catch (err) {
      setAutoSaveState('error');
      if (!isSilent) {
        flashNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan.');
      }
    } finally {
      if (!isSilent) {
        setSaving(false);
      }
    }
  };
  saveInvitationRef.current = saveInvitation;

  const handleImageUpload = async (
    file: File | undefined,
    key: string,
    onSuccess: (url: string) => void,
  ) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const url = await uploadCompressedImage(file, authFetch);
      onSuccess(url);
      flashNotice('success', 'Foto berhasil dikompresi dan diunggah.');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleGalleryFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingKey('gallery');
    try {
      const url = await uploadCompressedImage(file, authFetch);
      const res = await authFetch('/api/client/gallery', {
        method: 'POST',
        body: JSON.stringify({ imageUrl: url, caption: galleryCaption }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah galeri.');
      setGallery((prev) => [...prev, data.image]);
      setGalleryCaption('');
      flashNotice('success', 'Foto ditambahkan ke galeri.');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal mengunggah galeri.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUpdateGallery = async (id: string, payload: { caption?: string; imageUrl?: string }) => {
    try {
      const res = await authFetch(`/api/client/gallery/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui foto.');
      setGallery((prev) => prev.map((g) => (g.id === id ? data.image : g)));
      flashNotice('success', 'Perubahan foto galeri disimpan.');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal memperbarui foto.');
    }
  };

  const handleReplaceGalleryImage = async (id: string, file: File | undefined) => {
    if (!file) return;
    setUploadingKey(`gallery-${id}`);
    try {
      const url = await uploadCompressedImage(file, authFetch);
      await handleUpdateGallery(id, { imageUrl: url });
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal mengganti foto.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDeleteGallery = async (id: string) => {
    try {
      const res = await authFetch(`/api/client/gallery/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus foto.');
      setGallery((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal menghapus foto.');
    }
  };

  const handleMusicUpload = async (file: File | undefined) => {
    if (!file || !invitation) return;
    setUploadingKey('music');
    try {
      const url = await uploadAudioFile(file, authFetch);
      const next = { ...invitation, musicUrl: url, musicTitle: file.name };
      setInvitation(next);
      await saveInvitation({ musicUrl: url, musicTitle: file.name });
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal mengunggah berkas audio.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleAddSingleGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    try {
      const res = await authFetch('/api/client/guests', {
        method: 'POST',
        body: JSON.stringify({ name: guestName, phone: guestPhone, groupName: guestGroup }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menambah tamu.');
      setGuests((prev) => [...(data.guests || []), ...prev]);
      setGuestName('');
      setGuestPhone('');
      flashNotice('success', 'Tamu berhasil ditambahkan.');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal menambah tamu.');
    }
  };

  const handleBulkImportGuests = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkGuestsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed = lines.map((line) => {
      const [name, phone = '', groupName = 'Umum'] = line.split('|').map((s) => s.trim());
      return { name, phone, groupName: groupName || 'Umum' };
    });

    try {
      const res = await authFetch('/api/client/guests', {
        method: 'POST',
        body: JSON.stringify({ guests: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengimpor daftar tamu.');
      setGuests((prev) => [...(data.guests || []), ...prev]);
      setBulkGuestsText('');
      setShowBulkModal(false);
      flashNotice('success', `${data.guests?.length || 0} tamu berhasil diimpor.`);
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal mengimpor daftar tamu.');
    }
  };

  const handleMarkGuestSent = async (guest: GuestRecord, nextSent: boolean) => {
    try {
      const res = await authFetch(`/api/client/guests/${guest.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isSent: nextSent }),
      });
      if (!res.ok) return;
      setGuests((prev) => prev.map((g) => (g.id === guest.id ? { ...g, isSent: nextSent } : g)));
    } catch {
      // ignore
    }
  };

  const handleDeleteGuest = async (id: string) => {
    try {
      const res = await authFetch(`/api/client/guests/${id}`, { method: 'DELETE' });
      if (!res.ok) return;
      setGuests((prev) => prev.filter((g) => g.id !== id));
    } catch {
      // ignore
    }
  };

  const handleToggleRsvpVisibility = async (item: RsvpRecord) => {
    try {
      const res = await authFetch(`/api/client/rsvps/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isVisible: !item.isVisible }),
      });
      if (!res.ok) return;
      setRsvps((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, isVisible: !item.isVisible } : r)),
      );
    } catch {
      // ignore
    }
  };

  const handleDeleteRsvp = async (id: string) => {
    try {
      const res = await authFetch(`/api/client/rsvps/${id}`, { method: 'DELETE' });
      if (!res.ok) return;
      setRsvps((prev) => prev.filter((r) => r.id !== id));
    } catch {
      // ignore
    }
  };

  const handleExportRsvpCsv = () => {
    const header = ['Nama Tamu', 'Status Kehadiran', 'Jumlah Tamu', 'Ucapan', 'Tampil Publik', 'Tanggal'];
    const escapeCell = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = rsvps.map((r) => [
      escapeCell(r.guestName),
      escapeCell(
        r.attendance === 'hadir'
          ? 'Hadir'
          : r.attendance === 'tidak_hadir'
            ? 'Tidak Hadir'
            : 'Ragu',
      ),
      escapeCell(r.guestCount),
      escapeCell(r.message),
      escapeCell(r.isVisible ? 'Ya' : 'Disembunyikan'),
      escapeCell(new Date(r.createdAt).toLocaleString('id-ID')),
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rsvp-${invitation?.slug || 'undangan'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isEditingTab =
    activeTab === 'couple' ||
    activeTab === 'theme' ||
    activeTab === 'media' ||
    activeTab === 'gifts';
  const showRightPreview = Boolean(invitation && isEditingTab && showSidePreview);
  const isCustomZipThemeActive = Boolean(invitation?.theme?.componentKey?.startsWith('custom:'));
  const templateFieldKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const f of templateFields) set.add(f.fieldKey);
    return set;
  }, [templateFields]);
  const canEditField = useCallback(
    (path: string) => {
      if (templateFields.length === 0) return true;
      const canonical = canonicalizeEditablePath(path);
      return templateFieldKeySet.has(path) || templateFieldKeySet.has(canonical);
    },
    [templateFields.length, templateFieldKeySet],
  );
  const mappedCustomKeys = useMemo(() => {
    const raw = invitation?.theme?.editableConfig?.slotMappings;
    if (!raw || typeof raw !== 'object') return new Set<string>();
    return new Set(
      Object.entries(raw)
        .filter(([, target]) => typeof target === 'string' && target.trim().length > 0)
        .map(([key]) => key),
    );
  }, [invitation?.theme?.editableConfig?.slotMappings]);
  const enabledCustomTextFields = useMemo(
    () =>
      templateFields
        .filter((f) => {
          if (f.fieldType !== 'text' || !f.fieldKey.startsWith('coupleData.customTexts.')) {
            return false;
          }
          const slotKey = f.fieldKey.slice('coupleData.customTexts.'.length);
          if (mappedCustomKeys.has(slotKey)) return false;
          return isMeaningfulCustomTemplateField({
            fieldKey: f.fieldKey,
            fieldType: 'text',
            label: f.label,
            sectionName: f.sectionName,
            defaultValue: f.defaultValue,
            allowDateOrCoupleName: isCustomZipThemeActive,
            coupleContext: {
              groomNickname: invitation?.coupleData?.groom?.nickname,
              brideNickname: invitation?.coupleData?.bride?.nickname,
              groomFullName: invitation?.coupleData?.groom?.fullName,
              brideFullName: invitation?.coupleData?.bride?.fullName,
              weddingDateLabel: invitation?.coupleData?.weddingDateLabel,
            },
          });
        })
        .map((f) => ({
          path: f.fieldKey,
          label: f.label,
          section: f.sectionName,
          sampleText: f.defaultValue || undefined,
        })),
    [templateFields, invitation?.coupleData, isCustomZipThemeActive, mappedCustomKeys],
  );
  const enabledCustomImageFields = useMemo(
    () =>
      templateFields
        .filter((f) => {
          if (f.fieldType !== 'image' || !f.fieldKey.startsWith('coupleData.customImages.')) {
            return false;
          }
          const slotKey = f.fieldKey.slice('coupleData.customImages.'.length);
          return !mappedCustomKeys.has(slotKey);
        })
        .map((f) => ({
          path: f.fieldKey,
          label: f.label,
          section: f.sectionName,
          sampleImageUrl: f.defaultValue || undefined,
        })),
    [templateFields, mappedCustomKeys],
  );
  const hasUnsavedChanges = useMemo(() => {
    if (!invitation) return false;
    return (
      buildInvitationSignature(invitation) !== savedSignatureRef.current ||
      dirtyGalleryIdsRef.current.size > 0
    );
  }, [invitation, gallery]);

  // Auto-save edits to database (debounced) so manual edits in columns persist automatically
  useEffect(() => {
    if (!invitation || loading || saving || uploadingKey !== null) return;
    if (!hasUnsavedChanges) return;
    const timer = window.setTimeout(() => {
      saveInvitationRef.current?.(undefined, { silent: true });
    }, 750);
    return () => window.clearTimeout(timer);
  }, [invitation, gallery, hasUnsavedChanges, loading, saving, uploadingKey]);

  // Read-only refresh of authoritative master template fields from the database
  // (never scans or writes back client-edited preview DOM into shared template_fields)
  const requestTemplateRescan = async () => {
    const activeThemeId = invitation?.themeId;
    if (!activeThemeId) return;
    setSyncingTemplateFields(true);
    try {
      const res = await authFetch('/api/client/template-fields/sync', {
        method: 'POST',
        body: JSON.stringify({ themeId: activeThemeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat ulang kolom template.');
      if (Array.isArray(data.templateFields)) {
        setTemplateFields(data.templateFields);
      }
      flashNotice('success', 'Daftar kolom template berhasil dimuat ulang.');
    } catch (err) {
      flashNotice('error', err instanceof Error ? err.message : 'Gagal memuat ulang kolom template.');
    } finally {
      setSyncingTemplateFields(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedPreviewGuest(previewGuest);
    }, 300);
    return () => window.clearTimeout(t);
  }, [previewGuest]);

  useEffect(() => {
    const el = sidePreviewBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setPreviewBoxSize({ width: rect.width, height: rect.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showRightPreview, showPreviewModal]);

  const initialPreviewGuestRef = useRef(previewGuest.trim() || 'Tamu Kehormatan');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const mainInviteUrl = invitation ? `${origin}/${invitation.slug}` : '';
  const previewUrl = invitation
    ? `/${invitation.slug}?to=${encodeURIComponent(initialPreviewGuestRef.current)}&preview=1`
    : '';
  const externalInviteUrl = invitation
    ? `/${invitation.slug}?to=${encodeURIComponent(previewGuest.trim() || 'Tamu Kehormatan')}${invitation.status !== 'published' ? '&preview=1' : ''}`
    : '';
  const makePersonalPreviewUrl = (name: string) =>
    invitation
      ? `/${invitation.slug}?to=${encodeURIComponent(name)}${invitation.status !== 'published' ? '&preview=1' : ''}`
      : '';

  const stopPreviewAudio = useCallback(() => {
    const targets = [sidePreviewIframeRef.current, previewIframeRef.current];
    for (const frame of targets) {
      try {
        frame?.contentWindow?.postMessage(
          { type: 'jigsatech:stop-audio' },
          window.location.origin,
        );
      } catch {
        // Ignore postMessage failure when iframe already unmounted
      }
    }
  }, []);

  const openPreviewModal = () => {
    stopPreviewAudio();
    setPreviewNonce((n) => n + 1);
    setShowPreviewModal(true);
  };

  const liveSnapshot = useMemo<InvitationRecord | null>(() => {
    if (!invitation) return null;
    return {
      ...invitation,
      gallery,
      rsvps,
    };
  }, [invitation, gallery, rsvps]);

  if (liveSnapshot && typeof window !== 'undefined') {
    window.__JIGSA_INVITATION_CACHE__ = window.__JIGSA_INVITATION_CACHE__ || {};
    window.__JIGSA_INVITATION_CACHE__[liveSnapshot.slug] = liveSnapshot;
  }

  const liveGuestName = previewGuest.trim() || 'Tamu Kehormatan';

  useEffect(() => {
    if (!liveSnapshot) return;
    window.__JIGSA_INVITATION_CACHE__ = window.__JIGSA_INVITATION_CACHE__ || {};
    window.__JIGSA_INVITATION_CACHE__[liveSnapshot.slug] = liveSnapshot;

    const msg = {
      type: 'jigsatech:preview-update',
      slug: liveSnapshot.slug,
      guestName: liveGuestName,
      invitation: liveSnapshot,
    };
    if (showRightPreview && !showPreviewModal && sidePreviewIframeRef.current?.contentWindow) {
      sidePreviewIframeRef.current.contentWindow.postMessage(msg, window.location.origin);
    }
    if (showPreviewModal && previewIframeRef.current?.contentWindow) {
      previewIframeRef.current.contentWindow.postMessage(msg, window.location.origin);
    }
  }, [liveSnapshot, liveGuestName, showRightPreview, showPreviewModal]);

  useEffect(() => {
    if (!liveSnapshot) return;
    const handleReady = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (data?.type !== 'jigsatech:bridge-ready') return;
      const msg = {
        type: 'jigsatech:preview-update',
        slug: liveSnapshot.slug,
        guestName: liveGuestName,
        invitation: liveSnapshot,
      };
      if (sidePreviewIframeRef.current?.contentWindow) {
        sidePreviewIframeRef.current.contentWindow.postMessage(msg, window.location.origin);
      }
      if (previewIframeRef.current?.contentWindow) {
        previewIframeRef.current.contentWindow.postMessage(msg, window.location.origin);
      }
    };
    window.addEventListener('message', handleReady);
    return () => window.removeEventListener('message', handleReady);
  }, [liveSnapshot, liveGuestName]);

  useEffect(() => {
    if (!showPreviewModal || !showRightPreview) {
      stopPreviewAudio();
    }
    return () => {
      stopPreviewAudio();
    };
  }, [showPreviewModal, showRightPreview, invitation?.themeId, previewNonce, stopPreviewAudio]);

  const makePersonalUrl = (name: string) =>
    `${mainInviteUrl}?to=${encodeURIComponent(name)}`;

  const makeWhatsAppShareUrl = (guest: GuestRecord) => {
    if (!invitation) return '#';
    const coupleLabel = `${invitation.coupleData.groom.nickname} & ${invitation.coupleData.bride.nickname}`;
    const link = makePersonalUrl(guest.name);
    const template =
      invitation.whatsappTemplate ||
      'Yth. {nama_tamu}, kami mengundang Anda ke pernikahan {mempelai}. Buka undangan: {link_undangan}';
    const messageText = template
      .replace(/\{nama_tamu\}/g, guest.name)
      .replace(/\{mempelai\}/g, coupleLabel)
      .replace(/\{link_undangan\}/g, link);

    const normalizedPhone = guest.phone.replace(/[^0-9]/g, '');
    const waPhone = normalizedPhone.startsWith('0')
      ? `62${normalizedPhone.slice(1)}`
      : normalizedPhone;
    return waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`;
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // silent
    }
  };

  const stats = useMemo(() => {
    const attendingRows = rsvps.filter((r) => r.attendance === 'hadir');
    const attendingHeadcount = attendingRows.reduce((sum, r) => sum + (r.guestCount || 0), 0);
    const absentCount = rsvps.filter((r) => r.attendance === 'tidak_hadir').length;
    const wishesCount = rsvps.filter((r) => r.message.trim().length > 0).length;
    return {
      invitedGuests: guests.length,
      sentGuests: guests.filter((g) => g.isSent).length,
      attendingResponses: attendingRows.length,
      attendingHeadcount,
      absentCount,
      wishesCount,
    };
  }, [guests, rsvps]);

  const filteredGuests = useMemo(() => {
    const q = guestSearch.trim().toLowerCase();
    if (!q) return guests;
    return guests.filter(
      (g) => g.name.toLowerCase().includes(q) || g.groupName.toLowerCase().includes(q),
    );
  }, [guests, guestSearch]);

  const filteredRsvps = useMemo(() => {
    const q = rsvpSearch.trim().toLowerCase();
    return rsvps.filter((r) => {
      if (rsvpFilter !== 'all' && r.attendance !== rsvpFilter) return false;
      if (q && !r.guestName.toLowerCase().includes(q) && !r.message.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rsvps, rsvpFilter, rsvpSearch]);

  if (!profile) return null;

  return (
    <DashboardShell
      areaLabel="Dasbor Klien"
      items={CLIENT_NAV}
      activeId={activeTab}
      onSelect={setActiveTab}
      profile={profile}
      onLogout={logout}
      wide={showRightPreview}
      headerAction={
        invitation ? (
          <div className="flex items-center gap-2">
            {profile.role === 'admin' && (
              <Link
                to="/admin"
                className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-md hover:border-neutral-400 whitespace-nowrap"
              >
                <span className="hidden sm:inline">Ke Admin</span>
                <span className="sm:hidden">Admin</span>
              </Link>
            )}
            {isEditingTab && (
              <button
                type="button"
                onClick={() => {
                  if (showSidePreview) stopPreviewAudio();
                  setShowSidePreview((v) => !v);
                }}
                className={`hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap ${
                  showSidePreview
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{showSidePreview ? 'Sembunyikan Preview' : 'Preview Samping'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={openPreviewModal}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>
                <span className="hidden sm:inline">Preview Live</span>
                <span className="sm:hidden">Preview</span>
              </span>
            </button>
            <Link
              to={externalInviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={
                invitation.status !== 'published'
                  ? 'Buka pratinjau draf di tab baru'
                  : 'Buka undangan di tab baru'
              }
              aria-label="Buka di tab baru"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium border border-neutral-200 bg-white text-neutral-700 rounded-md hover:border-neutral-400 hover:text-neutral-900 whitespace-nowrap"
            >
              <span className="hidden sm:inline">Tab Baru</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        ) : null
      }
    >
      {notice && (
        <div
          role="status"
          className={`mb-6 px-4 py-3 text-sm rounded-md border ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading || !invitation ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 bg-white border border-neutral-200 rounded-md" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white border border-neutral-200 rounded-md" />
            ))}
          </div>
        </div>
      ) : (
        <div className={showRightPreview ? 'xl:flex xl:items-start xl:gap-6' : ''}>
          <div className="flex-1 min-w-0 space-y-6">
          {isEditingTab && (
            <div className="px-4 py-2.5 bg-neutral-50 border border-neutral-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
              <span>
                Template aktif:{' '}
                <strong className="text-neutral-900">{invitation.theme?.name}</strong>
                {(enabledCustomTextFields.length > 0 || enabledCustomImageFields.length > 0) && (
                  <>
                    {' · '}
                    <span className="tabular-nums">
                      {enabledCustomTextFields.length} teks &amp; {enabledCustomImageFields.length} foto terbaca dari template
                    </span>
                  </>
                )}
              </span>
              <div className="flex items-center gap-3">
                <span
                  className={`text-[11px] font-medium ${
                    autoSaveState === 'saving'
                      ? 'text-neutral-500'
                      : autoSaveState === 'error'
                        ? 'text-red-600'
                        : 'text-emerald-700'
                  }`}
                >
                  {autoSaveState === 'saving'
                    ? 'Menyimpan otomatis...'
                    : autoSaveState === 'error'
                      ? 'Gagal simpan otomatis'
                      : syncingTemplateFields
                        ? 'Membaca isi template...'
                        : 'Tersimpan otomatis di database'}
                </span>
                {enabledCustomTextFields.length > 0 || enabledCustomImageFields.length > 0 ? (
                  activeTab !== 'couple' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('couple')}
                      className="text-xs font-medium text-neutral-900 underline underline-offset-2 hover:text-neutral-600"
                    >
                      Edit Isi Template
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={requestTemplateRescan}
                    disabled={syncingTemplateFields}
                    className="text-xs font-medium text-neutral-900 underline underline-offset-2 hover:text-neutral-600 disabled:opacity-50"
                  >
                    {syncingTemplateFields ? 'Membaca...' : 'Baca Isi Template'}
                  </button>
                )}
              </div>
            </div>
          )}
          {/* 1. BERANDA (OVERVIEW) */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="bg-white border border-neutral-200 rounded-md p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
                    <span>Status Undangan</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        invitation.status === 'published'
                          ? 'text-emerald-700 font-medium'
                          : invitation.status === 'draft'
                            ? 'text-amber-700 font-medium'
                            : 'text-red-700 font-medium'
                      }
                    >
                      {invitation.status === 'published'
                        ? 'Aktif (Terpublikasi)'
                        : invitation.status === 'draft'
                          ? 'Draf (Belum Publik)'
                          : invitation.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Paket {profile.planName}</span>
                  </div>
                  <h1 className="text-xl font-semibold text-neutral-900">
                    <Link
                      to={externalInviteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline underline-offset-4 decoration-neutral-400"
                    >
                      {invitation.coupleData.groom.nickname} &amp; {invitation.coupleData.bride.nickname}
                    </Link>
                  </h1>
                  <Link
                    to={externalInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={
                      invitation.status !== 'published'
                        ? 'Klik untuk membuka pratinjau draf sebelum dipublikasikan'
                        : 'Klik untuk membuka undangan di tab baru'
                    }
                    className="inline-flex items-center gap-1.5 max-w-full text-xs font-mono text-neutral-700 hover:text-neutral-900 underline underline-offset-2 decoration-neutral-300 hover:decoration-neutral-700 transition-colors"
                  >
                    <span className="truncate">{mainInviteUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                  </Link>
                  {invitation.status !== 'published' && (
                    <p className="text-[11px] text-amber-700">
                      Klik tautan di atas atau tombol Preview Draf untuk mencoba undangan sebelum dipublikasikan.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText('main-url', mainInviteUrl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-800 rounded-md hover:border-neutral-400"
                  >
                    {copiedKey === 'main-url' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.75} />
                        <span>Tautan Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Salin Tautan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openPreviewModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-800 rounded-md hover:border-neutral-400"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{invitation.status !== 'published' ? 'Preview Draf' : 'Preview Live'}</span>
                  </button>

                  {(invitation.status === 'draft' || invitation.status === 'published') && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        saveInvitation({
                          status: invitation.status === 'published' ? 'draft' : 'published',
                        })
                      }
                      className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 disabled:opacity-60"
                    >
                      {invitation.status === 'published'
                        ? 'Ubah ke Draf'
                        : 'Publikasikan Undangan'}
                    </button>
                  )}
                </div>
              </div>

              {/* 4 KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-1">
                  <p className="text-xs text-neutral-500">Total Tamu Diundang</p>
                  <p className="text-2xl font-semibold text-neutral-900 tabular-nums">
                    {stats.invitedGuests}
                  </p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    {stats.sentGuests} sudah dikirim via WA
                  </p>
                </div>

                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-1">
                  <p className="text-xs text-neutral-500">Konfirmasi Hadir</p>
                  <p className="text-2xl font-semibold text-emerald-700 tabular-nums">
                    {stats.attendingHeadcount} Orang
                  </p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    Dari {stats.attendingResponses} respons hadir
                  </p>
                </div>

                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-1">
                  <p className="text-xs text-neutral-500">Tidak Hadir</p>
                  <p className="text-2xl font-semibold text-neutral-900 tabular-nums">
                    {stats.absentCount}
                  </p>
                  <p className="text-xs text-neutral-500">Tamu berhalangan hadir</p>
                </div>

                <div className="bg-white border border-neutral-200 rounded-md p-5 space-y-1">
                  <p className="text-xs text-neutral-500">Total Ucapan &amp; Doa</p>
                  <p className="text-2xl font-semibold text-neutral-900 tabular-nums">
                    {stats.wishesCount}
                  </p>
                  <p className="text-xs text-neutral-500">Tercatat di buku tamu</p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="bg-white border border-neutral-200 rounded-md divide-y divide-neutral-200">
                <div className="px-6 py-4">
                  <h2 className="text-sm font-semibold text-neutral-900">Langkah Persiapan</h2>
                </div>
                {[
                  {
                    title: 'Lengkapi biodata mempelai & lokasi acara',
                    desc: 'Atur nama lengkap, nama orang tua, jadwal Akad & Resepsi, serta link Google Maps.',
                    tab: 'couple',
                    cta: 'Atur Data',
                  },
                  {
                    title: 'Atur foto sampul, slug & tampilan halaman',
                    desc: `Tema desain aktif (ditentukan admin): ${invitation.theme?.name || 'Kala Ivory'}.`,
                    tab: 'theme',
                    cta: 'Atur Tampilan',
                  },
                  {
                    title: 'Tambahkan daftar tamu & kirim lewat WhatsApp',
                    desc: 'Impor nama tamu secara massal untuk menghasilkan tautan undangan personal.',
                    tab: 'guests',
                    cta: 'Kelola Tamu',
                  },
                ].map((step) => (
                  <div
                    key={step.tab}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-neutral-900">{step.title}</p>
                      <p className="text-xs text-neutral-500 mt-0.5">{step.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab(step.tab)}
                      className="self-start sm:self-auto px-3.5 py-1.5 text-xs font-medium border border-neutral-200 rounded-md text-neutral-700 hover:border-neutral-400 hover:text-neutral-900 whitespace-nowrap"
                    >
                      {step.cta}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. DATA MEMPELAI & ACARA */}
          {activeTab === 'couple' && (() => {
            const hasCoupleSideFields = (side: 'groom' | 'bride') =>
              canEditField(`coupleData.${side}.photoUrl`) ||
              canEditField(`coupleData.${side}.nickname`) ||
              canEditField(`coupleData.${side}.instagram`) ||
              canEditField(`coupleData.${side}.fullName`) ||
              canEditField(`coupleData.${side}.childOrder`) ||
              canEditField(`coupleData.${side}.fatherName`) ||
              canEditField(`coupleData.${side}.motherName`);

            const showGroomCard = hasCoupleSideFields('groom');
            const showBrideCard = hasCoupleSideFields('bride');
            const showCoupleGrid = showGroomCard || showBrideCard;

            const showDateLabel = canEditField('coupleData.weddingDateLabel');
            const showCity = canEditField('coupleData.city');
            const showOpeningQuote = canEditField('coupleData.openingQuote');
            const showQuoteSource = canEditField('coupleData.quoteSource');
            const showGreetingText = canEditField('coupleData.greetingText');
            const showClosingGreeting = canEditField('coupleData.closingGreeting');
            const showHeroSubtitle = canEditField('coupleData.heroSubtitle');
            const showClosingMessage = canEditField('coupleData.closingMessage');
            const showCoHosts = canEditField('coupleData.coHosts');
            const showDressCodeNote = canEditField('coupleData.dressCodeNote');
            const showLiveStreamUrl = canEditField('coupleData.liveStreamUrl');
            const showIgFilterUrl = canEditField('coupleData.igFilterUrl');
            const supportingPhotoSlots = (
              [
                {
                  key: 'closingPhotoUrl',
                  uploadId: 'closing-photo',
                  label: 'Foto Penutup',
                  placeholder: 'Kosongkan untuk pakai foto sampul',
                },
                {
                  key: 'liveStreamPhotoUrl',
                  uploadId: 'livestream-photo',
                  label: 'Foto Live Stream',
                  placeholder: 'URL foto siaran langsung...',
                },
                {
                  key: 'igFilterPhotoUrl',
                  uploadId: 'igfilter-photo',
                  label: 'Foto Filter Instagram',
                  placeholder: 'URL foto bingkai/filter IG...',
                },
              ] as const
            ).filter((slot) => canEditField(`coupleData.${slot.key}`));

            const hasExtraTemplateFields =
              showGreetingText ||
              showClosingGreeting ||
              showHeroSubtitle ||
              showClosingMessage ||
              showCoHosts ||
              showDressCodeNote ||
              showLiveStreamUrl ||
              showIgFilterUrl ||
              supportingPhotoSlots.length > 0;

            const showInfoQuoteCard =
              showDateLabel ||
              showCity ||
              showOpeningQuote ||
              showQuoteSource ||
              hasExtraTemplateFields;

            const showCustomFieldsCard =
              enabledCustomTextFields.length > 0 || enabledCustomImageFields.length > 0;
            const showEventsCard = canEditField('eventsData');
            const hasAnyCoupleTabContent =
              showCoupleGrid || showInfoQuoteCard || showCustomFieldsCard || showEventsCard;

            const renderCustomTemplateFieldsCard = (idPrefix: string) => {
              const q = templateFieldSearch.trim().toLowerCase();

              type CategorizedCustomField = {
                path: string;
                kind: 'text' | 'image';
                label: string;
                category: CustomFieldCategory;
                fieldLabel: string;
                section: string;
                sampleText?: string;
                sampleImageUrl?: string;
              };

              const getCategoryFieldLabel = (
                field: { path: string; label: string; sampleText?: string },
                cat: CustomFieldCategory,
              ) => {
                const text = `${field.label} ${field.sampleText || ''} ${field.path}`.toLowerCase();
                if (cat === 'nama_tanggal') {
                  if (/(wib|wita|wit|\d{1,2}[:.]\d{2})/.test(text)) return 'Waktu / Jam';
                  if (
                    /(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|\d{4})/.test(
                      text,
                    )
                  )
                    return 'Tanggal Acara';
                  return 'Nama / Teks';
                }
                if (cat === 'lokasi_gmaps') return 'Link Google Maps';
                if (cat === 'video') return 'Link Video / YouTube';
                if (cat === 'tamu_pesan') {
                  if (/tamu|kepada/i.test(text)) return 'Nama Tamu / Kepada';
                  if (/ucapan|doa|pesan/i.test(text)) return 'Ucapan & Doa';
                  return 'Teks Tamu & Pesan';
                }
                if (cat === 'rekening_kado') {
                  if (/bca|bni|bri|mandiri|bsi|cimb|dana|ovo|gopay/i.test(text))
                    return 'Rekening Bank / E-Wallet';
                  return 'Tanda Kasih / Kado';
                }
                if (cat === 'foto') {
                  return field.label || 'Foto Template';
                }
                return field.label || 'Konten';
              };

              const coupleCtx = {
                groomNickname: invitation.coupleData?.groom?.nickname,
                brideNickname: invitation.coupleData?.bride?.nickname,
                groomFullName: invitation.coupleData?.groom?.fullName,
                brideFullName: invitation.coupleData?.bride?.fullName,
                weddingDateLabel: invitation.coupleData?.weddingDateLabel,
              };

              const allCategorized: CategorizedCustomField[] = templateFields
                .filter((f) => {
                  if (f.fieldType === 'image') {
                    if (!f.fieldKey.startsWith('coupleData.customImages.')) return false;
                    const imgKey = f.fieldKey.slice('coupleData.customImages.'.length);
                    return !mappedCustomKeys.has(imgKey);
                  }
                  if (!f.fieldKey.startsWith('coupleData.customTexts.')) {
                    return false;
                  }
                  const customKey = f.fieldKey.slice('coupleData.customTexts.'.length);
                  if (mappedCustomKeys.has(customKey)) {
                    return false;
                  }
                  const currentVal = invitation.coupleData.customTexts?.[customKey];
                  if (
                    !isCustomZipThemeActive &&
                    (isDateOrCoupleNameText(f.defaultValue || '', coupleCtx) ||
                      isDateOrCoupleNameText(f.label || '', coupleCtx) ||
                      (currentVal && isDateOrCoupleNameText(currentVal, coupleCtx)))
                  ) {
                    return false;
                  }
                  return isMeaningfulCustomTemplateField({
                    fieldKey: f.fieldKey,
                    fieldType: 'text',
                    label: f.label,
                    sectionName: f.sectionName,
                    defaultValue: f.defaultValue,
                    allowDateOrCoupleName: isCustomZipThemeActive,
                    coupleContext: coupleCtx,
                  });
                })
                .map((f) => {
                  const kind = f.fieldType === 'image' ? 'image' : 'text';
                  const cat = classifyCustomFieldCategory({
                    path: f.fieldKey,
                    kind,
                    label: f.label,
                    section: f.sectionName,
                    sampleText: kind === 'text' ? f.defaultValue || undefined : undefined,
                  });
                  return {
                    path: f.fieldKey,
                    kind,
                    label: f.label,
                    category: cat,
                    fieldLabel: getCategoryFieldLabel(
                      {
                        path: f.fieldKey,
                        label: f.label,
                        sampleText: kind === 'text' ? f.defaultValue || undefined : undefined,
                      },
                      cat,
                    ),
                    section: f.sectionName,
                    sampleText: kind === 'text' ? f.defaultValue || undefined : undefined,
                    sampleImageUrl: kind === 'image' ? f.defaultValue || undefined : undefined,
                  };
                });

              const textCount = allCategorized.filter((f) => f.kind === 'text').length;
              const imageCount = allCategorized.filter((f) => f.kind === 'image').length;

              const matchesFilter = (f: CategorizedCustomField) => {
                if (templateFieldFilter === 'text' && f.kind !== 'text') return false;
                if (templateFieldFilter === 'image' && f.kind !== 'image') return false;
                if (!q) return true;
                return (
                  f.fieldLabel.toLowerCase().includes(q) ||
                  f.label.toLowerCase().includes(q) ||
                  (f.sampleText || '').toLowerCase().includes(q)
                );
              };

              const visibleFields = allCategorized.filter(matchesFilter);

              const CATEGORY_ORDER: CustomFieldCategory[] = [
                'nama_tanggal',
                'lokasi_gmaps',
                'video',
                'tamu_pesan',
                'rekening_kado',
                'foto',
                'konten',
              ];

              const CATEGORY_META: Record<
                CustomFieldCategory,
                { title: string; desc: string }
              > = {
                nama_tanggal: {
                  title: 'Nama & Tanggal',
                  desc: 'Nama mempelai, orang tua, tanggal, dan waktu acara',
                },
                lokasi_gmaps: {
                  title: 'Lokasi & Link Gmaps',
                  desc: 'Tautan Google Maps lokasi acara',
                },
                video: {
                  title: 'Video',
                  desc: 'Tautan video, YouTube, teaser acara',
                },
                tamu_pesan: {
                  title: 'Tamu & Pesan',
                  desc: 'Ucapan, doa, nama tamu, RSVP, dan pesan',
                },
                rekening_kado: {
                  title: 'Rekening & Kado',
                  desc: 'Nomor rekening bank, e-wallet, kado',
                },
                foto: {
                  title: 'Foto',
                  desc: 'Foto kustom template',
                },
                konten: {
                  title: 'Konten Utama',
                  desc: 'Teks dan elemen lainnya',
                },
              };

              const categoriesWithItems = CATEGORY_ORDER.map((catKey) => ({
                key: catKey,
                meta: CATEGORY_META[catKey],
                items: visibleFields.filter((f) => f.category === catKey),
              })).filter((group) => group.items.length > 0);

              return (
                <div className="bg-white border border-neutral-200 rounded-md p-4 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-neutral-900">
                        Edit Isi Khusus Template: {invitation.theme?.name}
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                        Nama mempelai, tanggal, foto, link maps, video, tamu, rekening, dan konten utama. Perubahan langsung tampil di preview.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={requestTemplateRescan}
                      disabled={syncingTemplateFields}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-medium border border-neutral-200 rounded-md hover:border-neutral-400 text-neutral-700 whitespace-nowrap shrink-0 disabled:opacity-50 self-start"
                    >
                      <RefreshCw className={`w-3 h-3 ${syncingTemplateFields ? 'animate-spin' : ''}`} />
                      <span>{syncingTemplateFields ? 'Membaca...' : 'Baca Ulang Preview'}</span>
                    </button>
                  </div>

                  {/* Search + Filter Tabs */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={templateFieldSearch}
                        onChange={(e) => setTemplateFieldSearch(e.target.value)}
                        placeholder="Cari nama, tanggal, link maps, video, atau foto..."
                        className="w-full pl-8 pr-8 py-2 text-xs border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                      {templateFieldSearch && (
                        <button
                          type="button"
                          onClick={() => setTemplateFieldSearch('')}
                          aria-label="Hapus pencarian"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center border border-neutral-200 rounded-md overflow-hidden bg-white self-start shrink-0">
                      {(
                        [
                          { id: 'all', label: `Semua (${textCount + imageCount})` },
                          { id: 'text', label: `Teks (${textCount})` },
                          { id: 'image', label: `Foto (${imageCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTemplateFieldFilter(tab.id)}
                          className={`px-3 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            templateFieldFilter === tab.id
                              ? 'bg-neutral-900 text-white'
                              : 'text-neutral-600 hover:bg-neutral-50'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {categoriesWithItems.length === 0 ? (
                    <div className="py-6 px-4 text-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-md">
                      Tidak ada kolom yang cocok dengan filter saat ini.
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {categoriesWithItems.map(({ key: catKey, meta, items }) => {
                        const textItems = items.filter((i) => i.kind === 'text');
                        const imageItems = items.filter((i) => i.kind === 'image');

                        return (
                          <div
                            key={catKey}
                            className="space-y-3 pt-4 border-t border-neutral-100 first:pt-0 first:border-t-0"
                          >
                            <div>
                              <h3 className="text-xs font-semibold text-neutral-900">
                                {meta.title}{' '}
                                <span className="text-neutral-400 font-normal">
                                  ({items.length})
                                </span>
                              </h3>
                              <p className="text-[11px] text-neutral-500 mt-0.5">{meta.desc}</p>
                            </div>

                            {textItems.length > 0 && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                {textItems.map((field) => {
                                  const customKey = field.path.slice(
                                    'coupleData.customTexts.'.length,
                                  );
                                  const val = invitation.coupleData.customTexts?.[customKey] ?? '';
                                  const updateCustomText = (nextVal: string) =>
                                    setInvitation((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            coupleData: {
                                              ...prev.coupleData,
                                              customTexts: {
                                                ...(prev.coupleData.customTexts || {}),
                                                [customKey]: nextVal,
                                              },
                                            },
                                          }
                                        : prev,
                                    );
                                  const lowerKey = field.path.toLowerCase();
                                  const isUrlField =
                                    lowerKey.includes('link_gmaps') ||
                                    lowerKey.includes('link_video') ||
                                    lowerKey.includes('link_stream') ||
                                    lowerKey.includes('maps_url') ||
                                    lowerKey.includes('video_url') ||
                                    /^https?:\/\//i.test(field.sampleText || '');
                                  const useTextarea =
                                    !isUrlField && (field.sampleText || val).length > 65;

                                  return (
                                    <div
                                      key={field.path}
                                      className={`space-y-1 min-w-0 ${
                                        useTextarea || isUrlField ? 'md:col-span-2' : ''
                                      }`}
                                    >
                                      <label className="block text-xs text-neutral-600 truncate">
                                        {field.fieldLabel}
                                      </label>
                                      {useTextarea ? (
                                        <textarea
                                          rows={2}
                                          value={val}
                                          onChange={(e) => updateCustomText(e.target.value)}
                                          placeholder={field.sampleText || 'Masukkan teks...'}
                                          className="w-full px-3 py-2 text-xs sm:text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                                        />
                                      ) : (
                                        <input
                                          type={isUrlField ? 'url' : 'text'}
                                          value={val}
                                          onChange={(e) => updateCustomText(e.target.value)}
                                          placeholder={
                                            field.sampleText ||
                                            (lowerKey.includes('gmaps')
                                              ? 'https://maps.google.com/...'
                                              : lowerKey.includes('video')
                                                ? 'https://youtube.com/watch?v=...'
                                                : 'Masukkan teks...')
                                          }
                                          className={`w-full px-3 py-2 text-xs sm:text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900 ${
                                            isUrlField ? 'font-mono text-xs' : ''
                                          }`}
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {imageItems.length > 0 && (
                              <div
                                className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                                  textItems.length > 0 ? 'pt-3 border-t border-neutral-100' : ''
                                }`}
                              >
                                {imageItems.map((field) => {
                                  const customKey = field.path.slice(
                                    'coupleData.customImages.'.length,
                                  );
                                  const val = invitation.coupleData.customImages?.[customKey] || '';
                                  const previewSrc = val || field.sampleImageUrl || '';
                                  const uploadId = `custom-img-${idPrefix}-${customKey}`;
                                  const updateCustomImage = (nextUrl: string) =>
                                    setInvitation((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            coupleData: {
                                              ...prev.coupleData,
                                              customImages: {
                                                ...(prev.coupleData.customImages || {}),
                                                [customKey]: nextUrl,
                                              },
                                            },
                                          }
                                        : prev,
                                    );
                                  return (
                                    <div
                                      key={field.path}
                                      className="p-3 border border-neutral-200 rounded-md bg-neutral-50/40 space-y-2.5 min-w-0"
                                    >
                                      <div className="flex items-center gap-3">
                                        {previewSrc ? (
                                          <div className="w-12 h-12 rounded overflow-hidden border border-neutral-200 shrink-0 bg-neutral-100">
                                            <SafeImage
                                              src={previewSrc}
                                              alt={field.fieldLabel}
                                              className="w-full h-full object-cover"
                                            />
                                          </div>
                                        ) : (
                                          <div className="w-12 h-12 rounded border border-dashed border-neutral-300 shrink-0 flex items-center justify-center text-[10px] text-neutral-400">
                                            Default
                                          </div>
                                        )}
                                        <div className="min-w-0 flex-1 space-y-1.5">
                                          <p className="text-xs font-medium text-neutral-800 truncate">
                                            {field.fieldLabel}
                                          </p>
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-neutral-200 rounded cursor-pointer hover:border-neutral-400">
                                              <Upload className="w-3 h-3" strokeWidth={1.5} />
                                              <span>
                                                {uploadingKey === uploadId
                                                  ? 'Mengunggah...'
                                                  : 'Ganti Foto'}
                                              </span>
                                              <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) =>
                                                  handleImageUpload(
                                                    e.target.files?.[0],
                                                    uploadId,
                                                    (url) => updateCustomImage(url),
                                                  )
                                                }
                                              />
                                            </label>
                                            {val && (
                                              <button
                                                type="button"
                                                onClick={() => updateCustomImage('')}
                                                className="px-2 py-1 text-[11px] text-red-600 bg-white border border-red-200 rounded hover:bg-red-50"
                                              >
                                                Reset
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                      <input
                                        type="text"
                                        value={val}
                                        onChange={(e) => updateCustomImage(e.target.value)}
                                        placeholder="Atau tempel URL foto..."
                                        className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-white border border-neutral-200 rounded focus:outline-none focus:border-neutral-900"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            };

            return (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-neutral-900">Data Mempelai &amp; Acara</h1>
                  <p className="text-xs text-neutral-500">
                    Perbarui biodata kedua mempelai dan rincian jadwal pernikahan.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={openPreviewModal}
                    className="xl:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-800 rounded-md hover:border-neutral-400 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveInvitation()}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-md disabled:opacity-60 whitespace-nowrap transition-colors ${
                      hasUnsavedChanges
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </button>
                </div>
              </div>

              {!hasAnyCoupleTabContent && (
                <div className="bg-white border border-neutral-200 rounded-md p-6 text-xs text-neutral-600">
                  Tidak ada kolom teks atau acara di bagian ini untuk template{' '}
                  <strong className="text-neutral-900">{invitation.theme?.name}</strong>. Silakan
                  buka tab lain atau klik Baca Isi Template di atas.
                </div>
              )}

              {/* For custom uploaded ZIP templates, show extracted live fields right at the top */}
              {isCustomZipThemeActive && showCustomFieldsCard && renderCustomTemplateFieldsCard('top')}

              {/* Groom & Bride Grid */}
              {showCoupleGrid && (
              <div className={`grid grid-cols-1 gap-6 ${showRightPreview ? '2xl:grid-cols-2' : 'lg:grid-cols-2'}`}>
                {(['groom', 'bride'] as const).map((side) => {
                  if (!hasCoupleSideFields(side)) return null;
                  const person = invitation.coupleData[side];
                  const label = side === 'groom' ? 'Mempelai Pria' : 'Mempelai Wanita';
                  const updateSide = (field: string, value: string) => {
                    setInvitation((prev) =>
                      prev
                        ? {
                            ...prev,
                            coupleData: {
                              ...prev.coupleData,
                              [side]: { ...prev.coupleData[side], [field]: value },
                            },
                          }
                        : prev,
                    );
                  };

                  const allowPhoto = canEditField(`coupleData.${side}.photoUrl`);
                  const allowNickname = canEditField(`coupleData.${side}.nickname`);
                  const allowInstagram = canEditField(`coupleData.${side}.instagram`);
                  const allowFullName = canEditField(`coupleData.${side}.fullName`);
                  const allowChildOrder = canEditField(`coupleData.${side}.childOrder`);
                  const allowFather = canEditField(`coupleData.${side}.fatherName`);
                  const allowMother = canEditField(`coupleData.${side}.motherName`);

                  return (
                    <div
                      key={side}
                      className="bg-white border border-neutral-200 rounded-md p-6 space-y-4"
                    >
                      <h2 className="text-sm font-semibold text-neutral-900">{label}</h2>

                      {allowPhoto && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-16 rounded-full overflow-hidden border border-neutral-200 shrink-0">
                            <SafeImage
                              src={person.photoUrl}
                              alt={label}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400">
                              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                              <span>
                                {uploadingKey === side ? 'Mengompresi...' : 'Unggah Foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageUpload(e.target.files?.[0], side, (url) =>
                                    updateSide('photoUrl', url),
                                  )
                                }
                              />
                            </label>
                            {person.photoUrl && (
                              <button
                                type="button"
                                onClick={() => updateSide('photoUrl', '')}
                                className="px-2.5 py-1.5 text-xs text-red-600 border border-red-200 rounded-md hover:bg-red-50"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={person.photoUrl}
                          onChange={(e) => updateSide('photoUrl', e.target.value)}
                          placeholder="Atau tempel URL foto mempelai (https://... atau /api/media/...)"
                          className="w-full px-3 py-1.5 text-xs font-mono border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                      )}

                      {(allowNickname || allowInstagram) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {allowNickname && (
                        <div className="space-y-1">
                          <label className="text-xs text-neutral-600">Nama Panggilan</label>
                          <input
                            type="text"
                            value={person.nickname}
                            onChange={(e) => updateSide('nickname', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                          />
                        </div>
                        )}
                        {allowInstagram && (
                        <div className="space-y-1">
                          <label className="text-xs text-neutral-600">Instagram (tanpa @)</label>
                          <input
                            type="text"
                            value={person.instagram}
                            onChange={(e) => updateSide('instagram', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                          />
                        </div>
                        )}
                      </div>
                      )}

                      {allowFullName && (
                      <div className="space-y-1">
                        <label className="text-xs text-neutral-600">Nama Lengkap &amp; Gelar</label>
                        <input
                          type="text"
                          value={person.fullName}
                          onChange={(e) => updateSide('fullName', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                      )}

                      {allowChildOrder && (
                      <div className="space-y-1">
                        <label className="text-xs text-neutral-600">Keterangan Urutan Anak</label>
                        <input
                          type="text"
                          value={person.childOrder}
                          onChange={(e) => updateSide('childOrder', e.target.value)}
                          placeholder="Putra pertama dari"
                          className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                      )}

                      {(allowFather || allowMother) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {allowFather && (
                        <div className="space-y-1">
                          <label className="text-xs text-neutral-600">Nama Ayah</label>
                          <input
                            type="text"
                            value={person.fatherName}
                            onChange={(e) => updateSide('fatherName', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                          />
                        </div>
                        )}
                        {allowMother && (
                        <div className="space-y-1">
                          <label className="text-xs text-neutral-600">Nama Ibu</label>
                          <input
                            type="text"
                            value={person.motherName}
                            onChange={(e) => updateSide('motherName', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                          />
                        </div>
                        )}
                      </div>
                      )}
                    </div>
                  );
                })}
              </div>
              )}

              {/* Quote & Summary Date */}
              {showInfoQuoteCard && (
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                <h2 className="text-sm font-semibold text-neutral-900">Info Sampul &amp; Kutipan</h2>
                {(showDateLabel || showCity) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {showDateLabel && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Label Tanggal di Sampul</label>
                    <input
                      type="text"
                      value={invitation.coupleData.weddingDateLabel}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                coupleData: { ...prev.coupleData, weddingDateLabel: e.target.value },
                              }
                            : prev,
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  )}
                  {showCity && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Kota Acara</label>
                    <input
                      type="text"
                      value={invitation.coupleData.city}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? { ...prev, coupleData: { ...prev.coupleData, city: e.target.value } }
                            : prev,
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  )}
                </div>
                )}
                {showOpeningQuote && (
                <div className="space-y-1">
                  <label className="text-xs text-neutral-600">Kutipan Pembuka / Ayat Suci</label>
                  <textarea
                    rows={2}
                    value={invitation.coupleData.openingQuote}
                    onChange={(e) =>
                      setInvitation((prev) =>
                        prev
                          ? {
                              ...prev,
                              coupleData: { ...prev.coupleData, openingQuote: e.target.value },
                            }
                          : prev,
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                  />
                </div>
                )}
                {showQuoteSource && (
                <div className="space-y-1">
                  <label className="text-xs text-neutral-600">Sumber Kutipan</label>
                  <input
                    type="text"
                    value={invitation.coupleData.quoteSource}
                    onChange={(e) =>
                      setInvitation((prev) =>
                        prev
                          ? {
                              ...prev,
                              coupleData: { ...prev.coupleData, quoteSource: e.target.value },
                            }
                          : prev,
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                  />
                </div>
                )}

                {hasExtraTemplateFields && (
                <div className="pt-4 border-t border-neutral-200 space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Teks Tambahan Template (Salam, Penutup, Dress Code &amp; Siaran)
                  </h3>
                  {(showGreetingText || showClosingGreeting) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {showGreetingText && (
                    <div className="space-y-1">
                      <label className="text-xs text-neutral-600">Salam Pembuka</label>
                      <input
                        type="text"
                        value={invitation.coupleData.greetingText || ''}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  coupleData: { ...prev.coupleData, greetingText: e.target.value },
                                }
                              : prev,
                          )
                        }
                        placeholder="Assalamu'alaikum Wr. Wb. / Om Swastiastu"
                        className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    )}
                    {showClosingGreeting && (
                    <div className="space-y-1">
                      <label className="text-xs text-neutral-600">Salam Penutup</label>
                      <input
                        type="text"
                        value={invitation.coupleData.closingGreeting || ''}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  coupleData: {
                                    ...prev.coupleData,
                                    closingGreeting: e.target.value,
                                  },
                                }
                              : prev,
                          )
                        }
                        placeholder="Wassalamu'alaikum Wr. Wb. / Matur Nuwun"
                        className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    )}
                  </div>
                  )}

                  {showHeroSubtitle && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Subjudul Sampul / Pembuka</label>
                    <input
                      type="text"
                      value={invitation.coupleData.heroSubtitle || ''}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                coupleData: { ...prev.coupleData, heroSubtitle: e.target.value },
                              }
                            : prev,
                        )
                      }
                      placeholder="Dengan penuh rasa syukur, kami mengundang Anda..."
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  )}

                  {showClosingMessage && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Pesan Penutup</label>
                    <textarea
                      rows={2}
                      value={invitation.coupleData.closingMessage || ''}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                coupleData: { ...prev.coupleData, closingMessage: e.target.value },
                              }
                            : prev,
                        )
                      }
                      placeholder="Merupakan suatu kehormatan dan kebahagiaan bagi kami..."
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  )}

                  {showCoHosts && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Turut Mengundang</label>
                    <input
                      type="text"
                      value={invitation.coupleData.coHosts || ''}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                coupleData: { ...prev.coupleData, coHosts: e.target.value },
                              }
                            : prev,
                        )
                      }
                      placeholder="Keluarga Besar Bapak ... & Keluarga Besar Bapak ..."
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  )}

                  {showDressCodeNote && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Catatan Dress Code &amp; Adab</label>
                    <textarea
                      rows={2}
                      value={invitation.coupleData.dressCodeNote || ''}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                coupleData: { ...prev.coupleData, dressCodeNote: e.target.value },
                              }
                            : prev,
                        )
                      }
                      placeholder="Kami memohon tamu berkenan mengenakan busana bernuansa..."
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>
                  )}

                  {(showLiveStreamUrl || showIgFilterUrl) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {showLiveStreamUrl && (
                    <div className="space-y-1">
                      <label className="text-xs text-neutral-600">Tautan Live Stream (Opsional)</label>
                      <input
                        type="url"
                        value={invitation.coupleData.liveStreamUrl || ''}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  coupleData: { ...prev.coupleData, liveStreamUrl: e.target.value },
                                }
                              : prev,
                          )
                        }
                        placeholder="https://youtube.com/live/..."
                        className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    )}
                    {showIgFilterUrl && (
                    <div className="space-y-1">
                      <label className="text-xs text-neutral-600">Tautan Filter / Bingkai IG (Opsional)</label>
                      <input
                        type="url"
                        value={invitation.coupleData.igFilterUrl || ''}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  coupleData: { ...prev.coupleData, igFilterUrl: e.target.value },
                                }
                              : prev,
                          )
                        }
                        placeholder="https://instagram.com/ar/..."
                        className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    )}
                  </div>
                  )}

                  {supportingPhotoSlots.length > 0 && (
                  <div className="pt-2 space-y-3">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                      Foto Pendukung Template
                    </h4>
                    <div className={`grid grid-cols-1 gap-4 ${showRightPreview ? 'sm:grid-cols-2 2xl:grid-cols-3' : 'md:grid-cols-3'}`}>
                      {supportingPhotoSlots.map((slot) => {
                        const val = invitation.coupleData[slot.key] || '';
                        const updateSlot = (nextUrl: string) =>
                          setInvitation((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  coupleData: { ...prev.coupleData, [slot.key]: nextUrl },
                                }
                              : prev,
                          );
                        return (
                          <div
                            key={slot.key}
                            className="p-3 border border-neutral-200 rounded-md space-y-2"
                          >
                            <p className="text-xs font-medium text-neutral-700">{slot.label}</p>
                            <div className="flex items-center gap-2.5">
                              {val ? (
                                <div className="w-12 h-12 rounded overflow-hidden border border-neutral-200 shrink-0 bg-neutral-100">
                                  <SafeImage
                                    src={val}
                                    alt={slot.label}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ) : (
                                <div className="w-12 h-12 rounded border border-dashed border-neutral-300 shrink-0 flex items-center justify-center text-[10px] text-neutral-400">
                                  Auto
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-neutral-200 rounded cursor-pointer hover:border-neutral-400">
                                  <Upload className="w-3 h-3" strokeWidth={1.5} />
                                  <span>
                                    {uploadingKey === slot.uploadId ? 'Mengunggah...' : 'Unggah'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) =>
                                      handleImageUpload(e.target.files?.[0], slot.uploadId, (url) =>
                                        updateSlot(url),
                                      )
                                    }
                                  />
                                </label>
                                {val && (
                                  <button
                                    type="button"
                                    onClick={() => updateSlot('')}
                                    className="px-2 py-1 text-[11px] text-red-600 border border-red-200 rounded hover:bg-red-50"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="text"
                              value={val}
                              onChange={(e) => updateSlot(e.target.value)}
                              placeholder={slot.placeholder}
                              className="w-full px-2.5 py-1 text-[11px] font-mono border border-neutral-200 rounded focus:outline-none focus:border-neutral-900"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  )}
                </div>
                )}
              </div>
              )}

              {/* Dynamic Template-Specific Texts & Images (shown here for built-in themes; hoisted to top for custom ZIP themes) */}
              {!isCustomZipThemeActive && showCustomFieldsCard && renderCustomTemplateFieldsCard('bottom')}

              {/* Events Schedule */}
              {showEventsCard && (
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-neutral-900">Jadwal Acara</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const newEvent: WeddingEvent = {
                        id: `evt-${Date.now()}`,
                        title: 'Acara Tambahan',
                        date: '2027-06-19',
                        startTime: '15:00',
                        endTime: '17:00',
                        timezone: 'WIB',
                        venueName: '',
                        address: '',
                        mapsUrl: '',
                      };
                      setInvitation((prev) =>
                        prev ? { ...prev, eventsData: [...prev.eventsData, newEvent] } : prev,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-md hover:border-neutral-400"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Tambah Acara</span>
                  </button>
                </div>

                <div className="divide-y divide-neutral-200">
                  {invitation.eventsData.map((evt, idx) => {
                    const updateEvent = (field: keyof WeddingEvent, val: string) => {
                      setInvitation((prev) => {
                        if (!prev) return prev;
                        const next = [...prev.eventsData];
                        next[idx] = { ...next[idx], [field]: val };
                        return { ...prev, eventsData: next };
                      });
                    };
                    return (
                      <div key={evt.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-neutral-500">
                            Acara {idx + 1}
                          </span>
                          {invitation.eventsData.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setInvitation((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        eventsData: prev.eventsData.filter((e) => e.id !== evt.id),
                                      }
                                    : prev,
                                )
                              }
                              className="text-xs text-red-600 hover:underline"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                            <label className="text-xs text-neutral-600">Nama Acara</label>
                            <input
                              type="text"
                              value={evt.title}
                              onChange={(e) => updateEvent('title', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-neutral-600">Tanggal</label>
                            <input
                              type="date"
                              value={evt.date}
                              onChange={(e) => updateEvent('date', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md tabular-nums"
                            />
                          </div>
                          <div className="grid grid-cols-3 gap-2 sm:col-span-1 lg:col-span-2">
                            <div className="space-y-1">
                              <label className="text-xs text-neutral-600">Mulai</label>
                              <input
                                type="time"
                                value={evt.startTime}
                                onChange={(e) => updateEvent('startTime', e.target.value)}
                                className="w-full px-2 py-2 text-sm border border-neutral-200 rounded-md tabular-nums"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs text-neutral-600">Selesai</label>
                              <input
                                type="time"
                                value={evt.endTime}
                                onChange={(e) => updateEvent('endTime', e.target.value)}
                                className="w-full px-2 py-2 text-sm border border-neutral-200 rounded-md tabular-nums"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs text-neutral-600">Zona</label>
                              <input
                                type="text"
                                value={evt.timezone || 'WIB'}
                                onChange={(e) => updateEvent('timezone', e.target.value)}
                                placeholder="WIB"
                                className="w-full px-2.5 py-2 text-sm border border-neutral-200 rounded-md"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs text-neutral-600">Nama Tempat / Gedung</label>
                            <input
                              type="text"
                              value={evt.venueName}
                              onChange={(e) => updateEvent('venueName', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-neutral-600">Tautan Google Maps</label>
                            <input
                              type="url"
                              value={evt.mapsUrl}
                              onChange={(e) => updateEvent('mapsUrl', e.target.value)}
                              placeholder="https://maps.google.com/..."
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs text-neutral-600">Alamat Lengkap</label>
                            <input
                              type="text"
                              value={evt.address}
                              onChange={(e) => updateEvent('address', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs text-neutral-600">Dress Code Sesi (Opsional)</label>
                            <input
                              type="text"
                              value={evt.dressCode || ''}
                              onChange={(e) => updateEvent('dressCode', e.target.value)}
                              placeholder="Contoh: Batik / Earth Tone"
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                            />
                          </div>
                        </div>

                        {/* Susunan Acara (Rundown) */}
                        <div className="pt-2 space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-neutral-600">
                              Susunan Acara / Rundown (Opsional)
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setInvitation((prev) => {
                                  if (!prev) return prev;
                                  const next = [...prev.eventsData];
                                  const curr = next[idx].rundown || [];
                                  next[idx] = {
                                    ...next[idx],
                                    rundown: [
                                      ...curr,
                                      { id: `rd-${Date.now()}`, time: '09.00 WIB', title: '' },
                                    ],
                                  };
                                  return { ...prev, eventsData: next };
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-neutral-200 rounded hover:border-neutral-400"
                            >
                              <Plus className="w-3 h-3" strokeWidth={1.5} />
                              <span>Tambah Agenda</span>
                            </button>
                          </div>
                          {(evt.rundown || []).map((rd, rIdx) => (
                            <div key={rd.id || rIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={rd.time}
                                onChange={(e) =>
                                  setInvitation((prev) => {
                                    if (!prev) return prev;
                                    const next = [...prev.eventsData];
                                    const rList = [...(next[idx].rundown || [])];
                                    rList[rIdx] = { ...rList[rIdx], time: e.target.value };
                                    next[idx] = { ...next[idx], rundown: rList };
                                    return { ...prev, eventsData: next };
                                  })
                                }
                                placeholder="08.30 WIB"
                                className="w-32 px-2.5 py-1.5 text-xs border border-neutral-200 rounded-md tabular-nums"
                              />
                              <input
                                type="text"
                                value={rd.title}
                                onChange={(e) =>
                                  setInvitation((prev) => {
                                    if (!prev) return prev;
                                    const next = [...prev.eventsData];
                                    const rList = [...(next[idx].rundown || [])];
                                    rList[rIdx] = { ...rList[rIdx], title: e.target.value };
                                    next[idx] = { ...next[idx], rundown: rList };
                                    return { ...prev, eventsData: next };
                                  })
                                }
                                placeholder="Contoh: Ijab Qabul & Doa"
                                className="flex-1 px-2.5 py-1.5 text-xs border border-neutral-200 rounded-md"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setInvitation((prev) => {
                                    if (!prev) return prev;
                                    const next = [...prev.eventsData];
                                    next[idx] = {
                                      ...next[idx],
                                      rundown: (next[idx].rundown || []).filter(
                                        (_, i) => i !== rIdx,
                                      ),
                                    };
                                    return { ...prev, eventsData: next };
                                  })
                                }
                                className="p-1.5 text-neutral-400 hover:text-red-600"
                                aria-label="Hapus agenda"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
            </div>
            );
          })()}

          {/* 3. TAMPILAN UNDANGAN */}
          {activeTab === 'theme' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-neutral-900">Tampilan Undangan</h1>
                  <p className="text-xs text-neutral-500">
                    Atur slug tautan undangan, foto sampul, dan bagian halaman yang ditampilkan.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={openPreviewModal}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-800 rounded-md hover:border-neutral-400 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveInvitation()}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-md disabled:opacity-60 whitespace-nowrap transition-colors ${
                      hasUnsavedChanges
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Tampilan'}</span>
                  </button>
                </div>
              </div>

              {/* Assigned Theme (Platinum can switch templates; Silver & Gold locked to admin assignment) */}
              {(() => {
                const normalizedPlan = (profile?.planName || '').trim().toLowerCase();
                const canChangeTheme = profile?.role === 'admin' || normalizedPlan === 'platinum';
                return (
                  <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-neutral-900">Tema Desain Aktif</h2>
                        <p className="text-xs text-neutral-500">
                          {canChangeTheme
                            ? 'Akun Platinum dapat memilih dan mengganti template desain undangan secara mandiri.'
                            : 'Template desain ditentukan oleh admin. Perubahan template tema hanya tersedia untuk kategori Platinum (paket Silver dan Gold tidak dapat mengganti tema).'}
                        </p>
                      </div>
                      {canChangeTheme ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md shrink-0 self-start">
                          <Check className="w-3 h-3" strokeWidth={2} />
                          <span>Paket Platinum · Bebas Ganti Tema</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-neutral-600 bg-neutral-100 border border-neutral-200 rounded-md shrink-0 self-start">
                          <Lock className="w-3 h-3" strokeWidth={1.75} />
                          <span>Terkunci · Paket {profile?.planName || 'Silver'}</span>
                        </span>
                      )}
                    </div>

                    {invitation.theme ? (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-3.5 border border-neutral-200 rounded-md bg-neutral-50/60">
                        <div className="w-28 aspect-[4/3] rounded overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                          <ThemeThumbnail
                            theme={invitation.theme}
                            alt={invitation.theme.name}
                            className="w-full h-full relative overflow-hidden"
                            imgClassName="w-full h-full object-cover"
                          />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-neutral-900">
                            {invitation.theme.name}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {invitation.theme.category} · {invitation.theme.defaultFont}
                          </p>
                          {invitation.theme.description && (
                            <p className="text-xs text-neutral-600 line-clamp-2">
                              {invitation.theme.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500">
                        Tema desain belum ditetapkan oleh admin.{' '}
                        {canChangeTheme
                          ? 'Silakan pilih salah satu template tema di bawah ini.'
                          : 'Hubungi admin untuk memilih template undangan Anda.'}
                      </p>
                    )}

                    {canChangeTheme && availableThemes.length > 0 && (
                      <div className="pt-2 border-t border-neutral-100 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-neutral-800 uppercase tracking-wider">
                            Pilih Template Tema Desain ({availableThemes.length} Tersedia)
                          </h3>
                        </div>
                        <div className={`grid grid-cols-1 gap-4 ${showRightPreview ? 'sm:grid-cols-2 2xl:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                          {availableThemes.map((t) => {
                            const isSelected = invitation.themeId === t.id;
                            return (
                              <div
                                key={t.id}
                                className={`flex flex-col justify-between rounded-md border overflow-hidden transition-colors ${
                                  isSelected
                                    ? 'border-neutral-900 bg-neutral-50/70'
                                    : 'border-neutral-200 bg-white hover:border-neutral-400'
                                }`}
                              >
                                <div>
                                  <div className="aspect-[16/10] bg-neutral-100 border-b border-neutral-100 overflow-hidden relative">
                                    <ThemeThumbnail
                                      theme={t}
                                      alt={t.name}
                                      className="w-full h-full relative overflow-hidden"
                                      imgClassName="w-full h-full object-cover"
                                    />
                                    {isSelected && (
                                      <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium bg-neutral-900 text-white rounded">
                                        <Check className="w-3 h-3" strokeWidth={2} />
                                        <span>Aktif</span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="p-3 space-y-1">
                                    <p className="text-xs font-semibold text-neutral-900 truncate">
                                      {t.name}
                                    </p>
                                    <p className="text-[11px] text-neutral-500 truncate">
                                      {t.category} · {t.defaultFont}
                                    </p>
                                  </div>
                                </div>
                                <div className="px-3 pb-3">
                                  <button
                                    type="button"
                                    disabled={isSelected || saving}
                                    onClick={() => saveInvitation({ themeId: t.id })}
                                    className={`w-full py-1.5 px-3 text-xs font-medium rounded border transition-colors ${
                                      isSelected
                                        ? 'bg-neutral-900 text-white border-neutral-900 cursor-default'
                                        : 'bg-white text-neutral-900 border-neutral-300 hover:bg-neutral-900 hover:text-white hover:border-neutral-900 disabled:opacity-60'
                                    }`}
                                  >
                                    {isSelected
                                      ? 'Sedang Dipakai'
                                      : saving
                                        ? 'Menyimpan...'
                                        : 'Gunakan Tema Ini'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Slug & Cover Image */}
              <div
                className={`grid grid-cols-1 gap-6 ${
                  canEditField('coverImageUrl')
                    ? showRightPreview
                      ? '2xl:grid-cols-2'
                      : 'lg:grid-cols-2'
                    : ''
                }`}
              >
                <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-neutral-900">Tautan URL (Slug)</h2>
                  <div className="space-y-1.5">
                    <label className="text-xs text-neutral-600">Slug Undangan</label>
                    <div className="flex items-center border border-neutral-200 rounded-md overflow-hidden">
                      <span className="px-2.5 sm:px-3 py-2 text-xs text-neutral-500 bg-neutral-50 border-r border-neutral-200 truncate max-w-[110px] sm:max-w-[180px]">
                        {origin}/
                      </span>
                      <input
                        type="text"
                        value={invitation.slug}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev ? { ...prev, slug: e.target.value.toLowerCase() } : prev,
                          )
                        }
                        className="flex-1 px-3 py-2 text-sm font-mono focus:outline-none"
                      />
                    </div>
                    <p className="text-[11px] text-neutral-500">
                      Gunakan huruf kecil, angka, dan tanda hubung (contoh: budi-ani).
                    </p>
                  </div>
                </div>

                {canEditField('coverImageUrl') && (
                <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-neutral-900">Foto Sampul (Cover)</h2>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-24 rounded overflow-hidden border border-neutral-200 shrink-0">
                      <SafeImage
                        src={invitation.coverImageUrl}
                        alt="Cover"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 space-y-2">
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400">
                        <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>
                          {uploadingKey === 'cover' ? 'Mengompresi...' : 'Ganti Foto Sampul'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleImageUpload(e.target.files?.[0], 'cover', (url) =>
                              setInvitation((prev) =>
                                prev ? { ...prev, coverImageUrl: url } : prev,
                              ),
                            )
                          }
                        />
                      </label>
                      <input
                        type="text"
                        value={invitation.coverImageUrl}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev ? { ...prev, coverImageUrl: e.target.value } : prev,
                          )
                        }
                        placeholder="Atau tempel URL foto sampul (https://... atau /api/media/...)"
                        className="w-full px-3 py-1.5 text-xs font-mono border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                      <p className="text-[11px] text-neutral-500">
                        Disarankan rasio vertikal 3:4. Dikompresi otomatis sebelum diunggah.
                      </p>
                    </div>
                  </div>
                </div>
                )}
              </div>

              {/* Section Visibility Toggles */}
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                <h2 className="text-sm font-semibold text-neutral-900">Bagian Halaman Undangan</h2>
                <div className={`grid grid-cols-1 gap-3 ${showRightPreview ? 'sm:grid-cols-2 2xl:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
                  {[
                    { key: 'showCouple', label: 'Profil Mempelai' },
                    { key: 'showCountdown', label: 'Hitung Mundur' },
                    { key: 'showEvents', label: 'Jadwal Acara' },
                    { key: 'showLoveStory', label: 'Love Story' },
                    { key: 'showGallery', label: 'Galeri Foto' },
                    { key: 'showGifts', label: 'Amplop Digital' },
                    { key: 'showRsvp', label: 'RSVP & Buku Tamu' },
                    { key: 'showMusic', label: 'Musik Latar' },
                  ].map((sec) => {
                    const checked =
                      invitation.sectionConfig[sec.key as keyof typeof invitation.sectionConfig];
                    return (
                      <label
                        key={sec.key}
                        className="flex items-center justify-between p-3 border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400"
                      >
                        <span className="text-xs font-medium text-neutral-800">{sec.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setInvitation((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    sectionConfig: {
                                      ...prev.sectionConfig,
                                      [sec.key]: e.target.checked,
                                    },
                                  }
                                : prev,
                            )
                          }
                          className="accent-neutral-900 w-4 h-4"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4. GALERI, LOVE STORY & MUSIK */}
          {activeTab === 'media' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-neutral-900">
                    Galeri, Love Story &amp; Musik
                  </h1>
                  <p className="text-xs text-neutral-500">
                    Kelola foto pre-wedding, lini masa cerita cinta, dan musik latar undangan.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={openPreviewModal}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-800 rounded-md hover:border-neutral-400 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveInvitation()}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-md disabled:opacity-60 whitespace-nowrap transition-colors ${
                      hasUnsavedChanges
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Cerita & Musik'}</span>
                  </button>
                </div>
              </div>

              {/* Gallery Upload & Grid */}
              {canEditField('gallery') && (
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-neutral-900">Galeri Pre-Wedding</h2>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      {gallery.length} / 24 foto terpakai · Kompresi otomatis aktif
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={galleryCaption}
                      onChange={(e) => setGalleryCaption(e.target.value)}
                      placeholder="Keterangan foto (opsional)"
                      className="px-3 py-1.5 text-xs border border-neutral-200 rounded-md w-48"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-neutral-900 text-white rounded-md cursor-pointer hover:bg-neutral-800 whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {uploadingKey === 'gallery' ? 'Mengunggah...' : 'Unggah Foto'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleGalleryFileUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>

                {gallery.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-8 text-center border border-dashed border-neutral-200 rounded-md">
                    Belum ada foto galeri. Unggah foto pertama Anda di atas.
                  </p>
                ) : (
                  <div className={`grid grid-cols-2 gap-4 ${showRightPreview ? 'sm:grid-cols-3 2xl:grid-cols-4' : 'sm:grid-cols-3 md:grid-cols-4'}`}>
                    {gallery.map((img) => (
                      <div
                        key={img.id}
                        className="group relative rounded-md overflow-hidden border border-neutral-200 bg-neutral-50"
                      >
                        <div className="aspect-[3/4] relative">
                          <SafeImage
                            src={img.imageUrl}
                            alt={img.caption || 'Foto galeri'}
                            className="w-full h-full object-cover"
                          />
                          <label className="absolute top-2 right-2 px-2 py-1 text-[10px] font-medium bg-black/65 hover:bg-black/80 text-white rounded cursor-pointer backdrop-blur-sm">
                            {uploadingKey === `gallery-${img.id}` ? '...' : 'Ganti Foto'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleReplaceGalleryImage(img.id, e.target.files?.[0])
                              }
                            />
                          </label>
                        </div>
                        <div className="p-2 space-y-1.5 bg-white border-t border-neutral-200">
                          <input
                            type="text"
                            value={img.caption}
                            onChange={(e) => {
                              dirtyGalleryIdsRef.current.add(img.id);
                              setGallery((prev) =>
                                prev.map((g) =>
                                  g.id === img.id ? { ...g, caption: e.target.value } : g,
                                ),
                              );
                            }}
                            placeholder="Keterangan foto"
                            className="w-full px-2 py-1 text-[11px] border border-neutral-200 rounded focus:outline-none focus:border-neutral-900"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => handleUpdateGallery(img.id, { caption: img.caption })}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded"
                            >
                              <Save className="w-3 h-3" strokeWidth={1.5} />
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGallery(img.id)}
                              className="p-1 text-neutral-400 hover:text-red-600"
                              aria-label="Hapus foto"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

              {/* Love Story Editor */}
              {canEditField('loveStory') && (
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-neutral-900">Lini Masa Love Story</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const next: LoveStoryItem = {
                        id: `story-${Date.now()}`,
                        year: String(new Date().getFullYear()),
                        title: '',
                        description: '',
                      };
                      setInvitation((prev) =>
                        prev ? { ...prev, loveStory: [...prev.loveStory, next] } : prev,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-md hover:border-neutral-400"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Tambah Momen</span>
                  </button>
                </div>

                <div className="divide-y divide-neutral-200">
                  {invitation.loveStory.map((story, idx) => {
                    const updateStory = (field: keyof LoveStoryItem, val: string) => {
                      setInvitation((prev) => {
                        if (!prev) return prev;
                        const next = [...prev.loveStory];
                        next[idx] = { ...next[idx], [field]: val };
                        return { ...prev, loveStory: next };
                      });
                    };
                    return (
                      <div key={story.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-xs text-neutral-600">Tahun</label>
                            <input
                              type="text"
                              value={story.year}
                              onChange={(e) => updateStory('year', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md tabular-nums"
                            />
                          </div>
                          <div className="sm:col-span-8 space-y-1">
                            <label className="text-xs text-neutral-600">Judul Momen</label>
                            <input
                              type="text"
                              value={story.title}
                              onChange={(e) => updateStory('title', e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                            />
                          </div>
                          <div className="sm:col-span-1 flex items-end justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setInvitation((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        loveStory: prev.loveStory.filter((s) => s.id !== story.id),
                                      }
                                    : prev,
                                )
                              }
                              className="p-2 text-neutral-400 hover:text-red-600"
                              aria-label="Hapus cerita"
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={story.description}
                          onChange={(e) => updateStory('description', e.target.value)}
                          placeholder="Ceritakan singkat momen berkesan Anda..."
                          className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                        />
                        {canEditField('loveStory.photoUrl') && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                          {story.photoUrl && (
                            <div className="w-14 h-14 rounded overflow-hidden border border-neutral-200 shrink-0">
                              <SafeImage
                                src={story.photoUrl}
                                alt={story.title || `Foto cerita ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400 whitespace-nowrap">
                              <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                              <span>
                                {uploadingKey === `story-${story.id}`
                                  ? 'Mengunggah...'
                                  : story.photoUrl
                                    ? 'Ganti Foto Momen'
                                    : 'Unggah Foto Momen'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageUpload(
                                    e.target.files?.[0],
                                    `story-${story.id}`,
                                    (url) => updateStory('photoUrl', url),
                                  )
                                }
                              />
                            </label>
                            <input
                              type="text"
                              value={story.photoUrl || ''}
                              onChange={(e) => updateStory('photoUrl', e.target.value)}
                              placeholder="Atau tempel URL foto momen (opsional)..."
                              className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px] px-2.5 py-1.5 text-xs font-mono border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                            />
                            {story.photoUrl && (
                              <button
                                type="button"
                                onClick={() => updateStory('photoUrl', '')}
                                className="px-2.5 py-1.5 text-xs text-red-600 border border-red-200 rounded-md hover:bg-red-50"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              {/* Background Music */}
              <div className="bg-white border border-neutral-200 rounded-md p-4 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-neutral-900">Musik Latar Undangan</h2>
                    <p className="text-xs text-neutral-500">
                      Pilih instrumen bawaan yang ringan atau unggah berkas MP3 pilihan Anda.
                    </p>
                  </div>
                  <label className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400 whitespace-nowrap">
                    <Music className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{uploadingKey === 'music' ? 'Mengunggah...' : 'Unggah MP3'}</span>
                    <input
                      type="file"
                      accept="audio/mpeg,audio/mp3,audio/ogg,audio/wav"
                      className="hidden"
                      onChange={(e) => handleMusicUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {DEFAULT_MUSIC_TRACKS.map((track) => {
                    const active = invitation.musicUrl === track.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() =>
                          setInvitation((prev) =>
                            prev
                              ? { ...prev, musicUrl: track.id, musicTitle: track.title }
                              : prev,
                          )
                        }
                        className={`p-3.5 text-left rounded-md border transition-colors ${
                          active
                            ? 'border-neutral-900 bg-neutral-50'
                            : 'border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <p className="text-sm font-medium text-neutral-900">{track.title}</p>
                        <p className="text-xs text-neutral-500 mt-0.5">{track.mood}</p>
                      </button>
                    );
                  })}
                </div>

                {!invitation.musicUrl.startsWith('preset:') && (
                  <p className="text-xs text-neutral-600">
                    Audio kustom aktif: <span className="font-medium">{invitation.musicTitle}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 5. AMPLOP DIGITAL (KADO) */}
          {activeTab === 'gifts' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-neutral-900">Amplop Digital &amp; Kado</h1>
                  <p className="text-xs text-neutral-500">
                    Atur nomor rekening bank, e-wallet, kode QRIS, dan alamat pengiriman kado fisik.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={openPreviewModal}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-200 bg-white text-neutral-800 rounded-md hover:border-neutral-400 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveInvitation()}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white rounded-md disabled:opacity-60 whitespace-nowrap transition-colors ${
                      hasUnsavedChanges
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-neutral-900 hover:bg-neutral-800'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{saving ? 'Menyimpan...' : 'Simpan Amplop Digital'}</span>
                  </button>
                </div>
              </div>

              {!canEditField('giftsData.intro') &&
                !canEditField('giftsData.banks') &&
                !canEditField('giftsData.qrisUrl') &&
                !canEditField('giftsData.recipientName') &&
                !canEditField('giftsData.physicalAddress') && (
                  <div className="bg-white border border-neutral-200 rounded-md p-6 text-xs text-neutral-600">
                    Admin tidak mengaktifkan kolom edit manual untuk bagian Amplop Digital pada template{' '}
                    <strong className="text-neutral-900">{invitation.theme?.name}</strong>.
                  </div>
                )}

              {canEditField('giftsData.intro') && (
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-2">
                <label className="block text-sm font-semibold text-neutral-900">
                  Kalimat Pengantar Tanda Kasih
                </label>
                <textarea
                  rows={2}
                  value={invitation.giftsData.intro || ''}
                  onChange={(e) =>
                    setInvitation((prev) =>
                      prev
                        ? {
                            ...prev,
                            giftsData: { ...prev.giftsData, intro: e.target.value },
                          }
                        : prev,
                    )
                  }
                  placeholder="Doa restu Anda merupakan karunia terindah bagi kami. Namun jika berkenan memberi tanda kasih, dapat melalui rekening berikut."
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                />
              </div>
              )}

              {canEditField('giftsData.banks') && (
              <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-neutral-900">Daftar Rekening / E-Wallet</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const next: BankAccount = {
                        id: `bank-${Date.now()}`,
                        bankName: '',
                        accountNumber: '',
                        accountHolder: '',
                      };
                      setInvitation((prev) =>
                        prev
                          ? {
                              ...prev,
                              giftsData: {
                                ...prev.giftsData,
                                banks: [...(prev.giftsData.banks || []), next],
                              },
                            }
                          : prev,
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-200 rounded-md hover:border-neutral-400"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Tambah Rekening</span>
                  </button>
                </div>

                <div className="divide-y divide-neutral-200">
                  {(invitation.giftsData.banks || []).map((bank, idx) => {
                    const updateBank = (field: keyof BankAccount, val: string) => {
                      setInvitation((prev) => {
                        if (!prev) return prev;
                        const nextBanks = [...prev.giftsData.banks];
                        nextBanks[idx] = { ...nextBanks[idx], [field]: val };
                        return { ...prev, giftsData: { ...prev.giftsData, banks: nextBanks } };
                      });
                    };
                    return (
                      <div
                        key={bank.id}
                        className="py-4 first:pt-0 last:pb-0 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                      >
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-xs text-neutral-600">Nama Bank / E-Wallet</label>
                          <input
                            type="text"
                            value={bank.bankName}
                            onChange={(e) => updateBank('bankName', e.target.value)}
                            placeholder="Bank BCA / GoPay"
                            className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-xs text-neutral-600">Nomor Rekening</label>
                          <input
                            type="text"
                            value={bank.accountNumber}
                            onChange={(e) => updateBank('accountNumber', e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-md tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1">
                          <label className="text-xs text-neutral-600">Atas Nama</label>
                          <input
                            type="text"
                            value={bank.accountHolder}
                            onChange={(e) => updateBank('accountHolder', e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setInvitation((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      giftsData: {
                                        ...prev.giftsData,
                                        banks: prev.giftsData.banks.filter((b) => b.id !== bank.id),
                                      },
                                    }
                                  : prev,
                              )
                            }
                            className="p-2 text-neutral-400 hover:text-red-600"
                            aria-label="Hapus rekening"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              {(canEditField('giftsData.qrisUrl') ||
                canEditField('giftsData.recipientName') ||
                canEditField('giftsData.physicalAddress')) && (
              <div
                className={`grid grid-cols-1 gap-6 ${
                  canEditField('giftsData.qrisUrl') &&
                  (canEditField('giftsData.recipientName') ||
                    canEditField('giftsData.physicalAddress'))
                    ? showRightPreview
                      ? '2xl:grid-cols-2'
                      : 'lg:grid-cols-2'
                    : ''
                }`}
              >
                {canEditField('giftsData.qrisUrl') && (
                <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-neutral-900">Gambar QRIS</h2>
                  <div className="flex items-center gap-4">
                    {invitation.giftsData.qrisUrl ? (
                      <div className="w-28 h-28 border border-neutral-200 rounded overflow-hidden shrink-0">
                        <SafeImage
                          src={invitation.giftsData.qrisUrl}
                          alt="QRIS"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-28 h-28 border border-dashed border-neutral-300 rounded flex items-center justify-center text-xs text-neutral-400 shrink-0">
                        Belum ada
                      </div>
                    )}
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-neutral-200 rounded-md cursor-pointer hover:border-neutral-400">
                          <Upload className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{uploadingKey === 'qris' ? 'Mengunggah...' : 'Unggah QRIS'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImageUpload(e.target.files?.[0], 'qris', (url) =>
                                setInvitation((prev) =>
                                  prev
                                    ? { ...prev, giftsData: { ...prev.giftsData, qrisUrl: url } }
                                    : prev,
                                ),
                              )
                            }
                          />
                        </label>
                        {invitation.giftsData.qrisUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setInvitation((prev) =>
                                prev
                                  ? { ...prev, giftsData: { ...prev.giftsData, qrisUrl: '' } }
                                  : prev,
                              )
                            }
                            className="text-xs text-red-600 hover:underline"
                          >
                            Hapus QRIS
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={invitation.giftsData.qrisUrl}
                        onChange={(e) =>
                          setInvitation((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  giftsData: { ...prev.giftsData, qrisUrl: e.target.value },
                                }
                              : prev,
                          )
                        }
                        placeholder="Atau tempel URL gambar QRIS (https://...)"
                        className="w-full px-3 py-1.5 text-xs font-mono border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>
                </div>
                )}

                {(canEditField('giftsData.recipientName') ||
                  canEditField('giftsData.physicalAddress')) && (
                <div className="bg-white border border-neutral-200 rounded-md p-6 space-y-4">
                  <h2 className="text-sm font-semibold text-neutral-900">Alamat Kirim Kado Fisik</h2>
                  {canEditField('giftsData.recipientName') && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Nama Penerima</label>
                    <input
                      type="text"
                      value={invitation.giftsData.recipientName}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                giftsData: { ...prev.giftsData, recipientName: e.target.value },
                              }
                            : prev,
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                    />
                  </div>
                  )}
                  {canEditField('giftsData.physicalAddress') && (
                  <div className="space-y-1">
                    <label className="text-xs text-neutral-600">Alamat Lengkap</label>
                    <textarea
                      rows={3}
                      value={invitation.giftsData.physicalAddress}
                      onChange={(e) =>
                        setInvitation((prev) =>
                          prev
                            ? {
                                ...prev,
                                giftsData: { ...prev.giftsData, physicalAddress: e.target.value },
                              }
                            : prev,
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                    />
                  </div>
                  )}
                </div>
                )}
              </div>
              )}
            </div>
          )}

          {/* 6. BUKU TAMU & GENERATOR LINK WA */}
          {activeTab === 'guests' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-lg font-semibold text-neutral-900">
                    Buku Tamu &amp; Generator Link WhatsApp
                  </h1>
                  <p className="text-xs text-neutral-500">
                    Hasilkan tautan personal (?to=Nama+Tamu) dan kirim pesan undangan langsung ke WhatsApp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkModal((v) => !v)}
                  className="self-start sm:self-auto px-3.5 py-2 text-xs font-medium border border-neutral-200 bg-white rounded-md hover:border-neutral-400"
                >
                  {showBulkModal ? 'Tutup Impor Massal' : 'Impor Massal (Paste Teks)'}
                </button>
              </div>

              {/* Add Single Guest or Bulk Import */}
              {showBulkModal ? (
                <form
                  onSubmit={handleBulkImportGuests}
                  className="bg-white border border-neutral-200 rounded-md p-6 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-neutral-900">Impor Daftar Tamu Massal</h2>
                  <p className="text-xs text-neutral-500">
                    Tulis satu nama per baris. Opsional gunakan pemisah <code className="font-mono">|</code> untuk nomor WA dan grup (contoh: <code className="font-mono">Budi Santoso | 628123456789 | Keluarga</code>).
                  </p>
                  <textarea
                    rows={5}
                    value={bulkGuestsText}
                    onChange={(e) => setBulkGuestsText(e.target.value)}
                    placeholder={`Budi Santoso & Keluarga | 628121234567 | Keluarga\nSiti Rahmawati | 628139876543 | Sahabat\nRekan Kantor Divisi Produk`}
                    className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-md"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBulkModal(false)}
                      className="px-3.5 py-2 text-xs font-medium border border-neutral-200 rounded-md"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800"
                    >
                      Impor Daftar Tamu
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleAddSingleGuest}
                  className="bg-white border border-neutral-200 rounded-md p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5 space-y-1">
                    <label className="text-xs text-neutral-600">Nama Tamu</label>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Contoh: Bapak Hendra & Ibu"
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-xs text-neutral-600">No. WhatsApp (Opsional)</label>
                    <input
                      type="text"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="62812xxxx"
                      className="w-full px-3 py-2 text-sm font-mono border border-neutral-200 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs text-neutral-600">Grup</label>
                    <input
                      type="text"
                      value={guestGroup}
                      onChange={(e) => setGuestGroup(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full py-2 px-3 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800"
                    >
                      Tambah Tamu
                    </button>
                  </div>
                </form>
              )}

              {/* WhatsApp Message Template Editor */}
              <div className="bg-white border border-neutral-200 rounded-md p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-neutral-900">Template Pesan WhatsApp</h2>
                    <p className="text-xs text-neutral-500 break-words">
                      Variabel tersedia: <code className="font-mono">{'{nama_tamu}'}</code>,{' '}
                      <code className="font-mono">{'{mempelai}'}</code>,{' '}
                      <code className="font-mono">{'{link_undangan}'}</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveInvitation()}
                    className="px-3.5 py-1.5 text-xs font-medium border border-neutral-200 rounded-md hover:border-neutral-400"
                  >
                    Simpan Template
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={invitation.whatsappTemplate}
                  onChange={(e) =>
                    setInvitation((prev) =>
                      prev ? { ...prev, whatsappTemplate: e.target.value } : prev,
                    )
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-neutral-200 rounded-md leading-relaxed"
                />
              </div>

              {/* Guests Table */}
              <div className="bg-white border border-neutral-200 rounded-md overflow-hidden">
                <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-neutral-600 tabular-nums">
                    Menampilkan {filteredGuests.length} dari {guests.length} tamu
                  </p>
                  <input
                    type="search"
                    value={guestSearch}
                    onChange={(e) => setGuestSearch(e.target.value)}
                    placeholder="Cari nama atau grup..."
                    className="px-3 py-1.5 text-xs border border-neutral-200 rounded-md w-full sm:w-64"
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-medium text-neutral-500">
                        <th className="py-2.5 px-4">Nama Tamu</th>
                        <th className="py-2.5 px-4">Grup</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {filteredGuests.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-xs text-neutral-500">
                            Belum ada tamu yang tercatat.
                          </td>
                        </tr>
                      ) : (
                        filteredGuests.map((g) => (
                          <tr key={g.id} className="hover:bg-neutral-50/70">
                            <td className="py-3 px-4">
                              <p className="font-medium text-neutral-900">{g.name}</p>
                              {g.phone && (
                                <p className="text-xs font-mono text-neutral-500">{g.phone}</p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs text-neutral-600">{g.groupName}</td>
                            <td className="py-3 px-4 text-xs">
                              <button
                                type="button"
                                onClick={() => handleMarkGuestSent(g, !g.isSent)}
                                className={
                                  g.isSent
                                    ? 'text-emerald-700 font-medium hover:underline'
                                    : 'text-neutral-500 hover:underline'
                                }
                              >
                                {g.isSent ? 'Terkirim' : 'Belum dikirim'}
                              </button>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => copyText(g.id, makePersonalUrl(g.name))}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-neutral-200 rounded hover:border-neutral-400"
                                >
                                  {copiedKey === g.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.75} />
                                      <span>Disalin</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                                      <span>Salin Link</span>
                                    </>
                                  )}
                                </button>
                                <Link
                                  to={makePersonalPreviewUrl(g.name)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Buka pratinjau undangan untuk ${g.name}`}
                                  aria-label={`Buka undangan untuk ${g.name}`}
                                  className="inline-flex items-center justify-center p-1.5 text-neutral-700 border border-neutral-200 rounded hover:border-neutral-400 hover:text-neutral-900"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </Link>
                                <a
                                  href={makeWhatsAppShareUrl(g)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    if (!g.isSent) handleMarkGuestSent(g, true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-neutral-900 text-white rounded hover:bg-neutral-800 whitespace-nowrap"
                                >
                                  <Send className="w-3 h-3" strokeWidth={1.5} />
                                  <span>Kirim WA</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGuest(g.id)}
                                  className="p-1.5 text-neutral-400 hover:text-red-600"
                                  aria-label="Hapus tamu"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. DAFTAR RSVP & UCAPAN */}
          {activeTab === 'rsvps' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-lg font-semibold text-neutral-900">Daftar RSVP &amp; Ucapan</h1>
                  <p className="text-xs text-neutral-500">
                    Pantau konfirmasi kehadiran, moderasi ucapan publik, dan ekspor data ke CSV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportRsvpCsv}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Ekspor CSV</span>
                </button>
              </div>

              <div className="bg-white border border-neutral-200 rounded-md overflow-hidden">
                <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-md self-start">
                    {[
                      { id: 'all', label: 'Semua' },
                      { id: 'hadir', label: 'Hadir' },
                      { id: 'tidak_hadir', label: 'Tidak Hadir' },
                      { id: 'ragu', label: 'Ragu' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRsvpFilter(f.id as typeof rsvpFilter)}
                        className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                          rsvpFilter === f.id
                            ? 'bg-white text-neutral-900 shadow-xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="search"
                    value={rsvpSearch}
                    onChange={(e) => setRsvpSearch(e.target.value)}
                    placeholder="Cari nama atau isi ucapan..."
                    className="px-3 py-1.5 text-xs border border-neutral-200 rounded-md w-full sm:w-64"
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-medium text-neutral-500">
                        <th className="py-2.5 px-4">Nama Tamu</th>
                        <th className="py-2.5 px-4">Kehadiran</th>
                        <th className="py-2.5 px-4 text-right">Jumlah</th>
                        <th className="py-2.5 px-4">Ucapan</th>
                        <th className="py-2.5 px-4 text-right">Moderasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 text-sm">
                      {filteredRsvps.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-xs text-neutral-500">
                            Belum ada konfirmasi RSVP yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        filteredRsvps.map((r) => (
                          <tr key={r.id} className="hover:bg-neutral-50/70 align-top">
                            <td className="py-3 px-4">
                              <p className="font-medium text-neutral-900">{r.guestName}</p>
                              <p className="text-[11px] text-neutral-400">
                                {new Date(r.createdAt).toLocaleDateString('id-ID')}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <span
                                className={
                                  r.attendance === 'hadir'
                                    ? 'text-emerald-700 font-medium'
                                    : r.attendance === 'tidak_hadir'
                                      ? 'text-red-700 font-medium'
                                      : 'text-amber-700 font-medium'
                                }
                              >
                                {r.attendance === 'hadir'
                                  ? 'Hadir'
                                  : r.attendance === 'tidak_hadir'
                                    ? 'Tidak Hadir'
                                    : 'Masih Ragu'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right text-xs font-mono tabular-nums">
                              {r.guestCount}
                            </td>
                            <td className="py-3 px-4 text-xs text-neutral-600 max-w-md">
                              <p className={!r.isVisible ? 'line-through opacity-50' : ''}>
                                {r.message || '—'}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleRsvpVisibility(r)}
                                  title={r.isVisible ? 'Sembunyikan ucapan' : 'Tampilkan ucapan'}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-neutral-200 rounded hover:border-neutral-400"
                                >
                                  {r.isVisible ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                                      <span>Sembunyikan</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                                      <span>Tampilkan</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRsvp(r.id)}
                                  className="p-1.5 text-neutral-400 hover:text-red-600"
                                  aria-label="Hapus RSVP"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          </div>

          {/* Side-by-Side Live Preview Panel (auto-updates immediately on column edits, even in draft) */}
          {showRightPreview && (
            <aside
              aria-label="Preview Undangan Langsung"
              className="hidden xl:flex flex-col w-[360px] 2xl:w-[400px] shrink-0 xl:sticky xl:top-[76px] xl:h-[calc(100vh-96px)] bg-white border border-neutral-200 rounded-md overflow-hidden"
            >
              <div className="px-3.5 py-2.5 border-b border-neutral-200 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-900 truncate">
                    Preview Undangan
                  </p>
                  <p className="text-[11px] text-neutral-500 truncate">
                    <span>{invitation.status === 'published' ? 'Aktif' : 'Draf'}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Update Otomatis</span>
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      stopPreviewAudio();
                      setPreviewNonce((n) => n + 1);
                    }}
                    title="Muat ulang preview"
                    aria-label="Muat ulang preview"
                    className="p-1.5 text-neutral-600 hover:text-neutral-900 border border-neutral-200 rounded hover:border-neutral-400"
                  >
                    <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={openPreviewModal}
                    title="Perbesar preview"
                    aria-label="Perbesar preview"
                    className="p-1.5 text-neutral-600 hover:text-neutral-900 border border-neutral-200 rounded hover:border-neutral-400"
                  >
                    <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                  <Link
                    to={externalInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Buka di tab baru"
                    aria-label="Buka di tab baru"
                    className="p-1.5 text-neutral-600 hover:text-neutral-900 border border-neutral-200 rounded hover:border-neutral-400"
                  >
                    <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                </div>
              </div>

              <div className="px-3 py-2 border-b border-neutral-100 bg-neutral-50/70 flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={previewGuest}
                  onChange={(e) => setPreviewGuest(e.target.value)}
                  placeholder="Nama tamu uji..."
                  aria-label="Nama tamu pada preview"
                  className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-white border border-neutral-200 rounded focus:outline-none focus:border-neutral-900"
                />
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveInvitation()}
                    className="px-2.5 py-1 text-[11px] font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                )}
              </div>

              <div
                ref={sidePreviewBoxRef}
                className="flex-1 min-h-0 bg-neutral-100 relative overflow-hidden flex items-center justify-center p-2.5"
              >
                {!showPreviewModal ? (
                  (() => {
                    const virtualW = 390;
                    const virtualH = 760;
                    const pad = 20;
                    const availW = Math.max(0, previewBoxSize.width - pad);
                    const availH = Math.max(0, previewBoxSize.height - pad);
                    const useScaled = availW > 0 && availH > 0;
                    const scale = useScaled
                      ? Math.min(1, availW / virtualW, availH / virtualH)
                      : 1;
                    const frameW = useScaled ? Math.round(virtualW * scale) : undefined;
                    const frameH = useScaled ? Math.round(virtualH * scale) : undefined;
                    return (
                      <div
                        style={
                          useScaled
                            ? { width: `${frameW}px`, height: `${frameH}px` }
                            : undefined
                        }
                        className={`relative rounded-[20px] overflow-hidden border border-neutral-300/90 shadow-lg bg-white shrink-0 ${
                          useScaled ? '' : 'w-full h-full'
                        }`}
                      >
                        <iframe
                          ref={sidePreviewIframeRef}
                          key={`side:${invitation.slug}:${invitation.themeId || 'default'}:${previewNonce}`}
                          src={previewUrl}
                          onLoad={() => {
                            if (sidePreviewIframeRef.current?.contentWindow && liveSnapshot) {
                              sidePreviewIframeRef.current.contentWindow.postMessage(
                                {
                                  type: 'jigsatech:preview-update',
                                  slug: liveSnapshot.slug,
                                  guestName: liveGuestName,
                                  invitation: liveSnapshot,
                                },
                                window.location.origin,
                              );
                            }
                          }}
                          style={
                            useScaled
                              ? {
                                  width: `${virtualW}px`,
                                  height: `${virtualH}px`,
                                  transform: `scale(${scale})`,
                                  transformOrigin: 'top left',
                                }
                              : undefined
                          }
                          title={`Preview ${invitation.coupleData.groom.nickname} & ${invitation.coupleData.bride.nickname}`}
                          className={`border-0 block bg-white pointer-events-auto ${
                            useScaled ? '' : 'w-full h-full'
                          }`}
                          allow="autoplay; clipboard-write"
                        />
                      </div>
                    );
                  })()
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-neutral-500">
                    Preview sedang dibuka dalam tampilan layar penuh.
                  </div>
                )}
              </div>
              <div className="px-3 py-1.5 border-t border-neutral-200 bg-neutral-50/80 text-[10px] text-neutral-500 text-center shrink-0">
                Klik tombol <strong className="text-neutral-700">Buka Undangan</strong> di dalam preview untuk menelusuri seluruh isi.
              </div>
            </aside>
          )}
        </div>
      )}

      {/* Fullscreen Read-Only Live Preview Modal (works for Draft & Published) */}
      {showPreviewModal && invitation && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/75 backdrop-blur-sm flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Live Undangan"
        >
          {/* Toolbar */}
          <div className="bg-white border-b border-neutral-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 text-xs">
              <span className="font-semibold text-neutral-900 whitespace-nowrap">
                Preview Live Undangan
              </span>
              <span className="text-neutral-300 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span
                className={`hidden sm:inline whitespace-nowrap font-medium ${
                  invitation.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {invitation.status === 'published' ? 'Aktif (Terpublikasi)' : 'Draf (Belum Publik)'}
              </span>
              {hasUnsavedChanges && (
                <>
                  <span className="text-neutral-300 hidden md:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden md:inline text-amber-700 font-medium whitespace-nowrap">
                    Ada perubahan belum disimpan
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveInvitation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                </button>
              )}

              <input
                type="text"
                value={previewGuest}
                onChange={(e) => setPreviewGuest(e.target.value)}
                placeholder="Nama tamu"
                aria-label="Nama tamu uji coba"
                className="hidden sm:block w-36 px-2.5 py-1.5 text-xs border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
              />

              <div className="hidden md:inline-flex items-center border border-neutral-200 rounded-md p-0.5 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  title="Tampilan Ponsel (390px)"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                    previewDevice === 'mobile'
                      ? 'bg-white text-neutral-900 shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>HP</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  title="Tampilan Desktop"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                    previewDevice === 'desktop'
                      ? 'bg-white text-neutral-900 shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Desktop</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setPreviewNonce((n) => n + 1);
                }}
                title="Muat ulang pratinjau"
                className="p-1.5 text-xs border border-neutral-200 rounded-md text-neutral-700 hover:border-neutral-400"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>

              <Link
                to={externalInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Buka di tab baru"
                className="p-1.5 text-xs border border-neutral-200 rounded-md text-neutral-700 hover:border-neutral-400"
              >
                <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
              </Link>

              {invitation.status === 'draft' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveInvitation({ status: 'published' })}
                  className="hidden sm:inline-flex px-2.5 py-1.5 text-xs font-medium border border-neutral-900 text-neutral-900 rounded-md hover:bg-neutral-100 disabled:opacity-60 whitespace-nowrap"
                >
                  Publikasikan
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  stopPreviewAudio();
                  setShowPreviewModal(false);
                }}
                aria-label="Tutup pratinjau"
                className="p-1.5 rounded-md border border-neutral-200 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Mobile guest preview input row */}
          <div className="sm:hidden bg-neutral-50 border-b border-neutral-200 px-3 py-2 shrink-0">
            <input
              type="text"
              value={previewGuest}
              onChange={(e) => setPreviewGuest(e.target.value)}
              placeholder="Nama tamu uji coba..."
              aria-label="Nama tamu uji coba"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-neutral-200 rounded-md focus:outline-none focus:border-neutral-900"
            />
          </div>

          {/* Preview Canvas */}
          <div className="flex-1 min-h-0 overflow-hidden bg-neutral-200/80 flex items-center justify-center p-0 sm:p-4">
            <div
              className={`bg-white overflow-hidden transition-all duration-200 h-full ${
                previewDevice === 'mobile'
                  ? 'w-full sm:w-[390px] sm:rounded-xl sm:border sm:border-neutral-300 sm:shadow-2xl'
                  : 'w-full sm:rounded-lg sm:border sm:border-neutral-300 sm:shadow-xl'
              }`}
            >
              <iframe
                ref={previewIframeRef}
                key={`modal:${invitation.slug}:${invitation.themeId || 'default'}:${previewNonce}`}
                src={previewUrl}
                onLoad={() => {
                  if (previewIframeRef.current?.contentWindow && liveSnapshot) {
                    previewIframeRef.current.contentWindow.postMessage(
                      {
                        type: 'jigsatech:preview-update',
                        slug: liveSnapshot.slug,
                        guestName: liveGuestName,
                        invitation: liveSnapshot,
                      },
                      window.location.origin,
                    );
                  }
                }}
                title={`Pratinjau ${invitation.coupleData.groom.nickname} & ${invitation.coupleData.bride.nickname}`}
                className="w-full h-full border-0 block"
                allow="autoplay; clipboard-write"
              />
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
