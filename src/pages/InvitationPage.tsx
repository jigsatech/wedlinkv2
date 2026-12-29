import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarPlus,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Gift,
  Instagram,
  MailOpen,
  MapPin,
  Pause,
  Play,
  Send,
  Video,
  X,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { InvitationAudioController } from '../lib/ambientAudio.ts';
import { applyInlinePatch } from '../lib/inlineEdit.ts';
import type { InvitationRecord, RsvpRecord, WeddingEvent } from '../types/domain.ts';

const GITHUB_ANIMATED_TEMPLATES = new Set([
  'jawa-keraton',
  'betawi-bapang',
  'bali-pura',
  'kyoto-sakura',
  'minimalist-alabaster',
  'harvestmoon-village',
  'minecraft-voxel',
  'animasi-petualangan-2',
  'animasi-petualangan-1',
  'template-blush',
  'template-violet',
]);

const ADVENTURE_HUD_TEMPLATES = new Set([
  'harvestmoon-village',
  'minecraft-voxel',
  'animasi-petualangan-2',
  'animasi-petualangan-1',
]);

const STAGE_THEME_BAR_TEMPLATES = new Set([
  'jawa-keraton',
  'betawi-bapang',
  'bali-pura',
  'kyoto-sakura',
]);

declare global {
  interface Window {
    __JIGSA_INVITATION_CACHE__?: Record<string, InvitationRecord>;
  }
}

interface ThemePalette {
  isDark: boolean;
  bg: string;
  surface: string;
  cardBg: string;
  text: string;
  title: string;
  muted: string;
  accent: string;
  border: string;
  buttonBg: string;
  buttonText: string;
}

function getThemePalette(componentKey?: string): ThemePalette {
  if (componentKey === 'sage-botanical') {
    return {
      isDark: false,
      bg: '#F4F6F2',
      surface: '#E9EFE6',
      cardBg: '#FAFBF9',
      text: '#1C2920',
      title: '#1C2920',
      muted: '#526357',
      accent: '#3E5C47',
      border: 'rgba(28, 41, 32, 0.12)',
      buttonBg: '#273C2E',
      buttonText: '#F4F6F2',
    };
  }
  if (componentKey === 'obsidian-evening') {
    return {
      isDark: true,
      bg: '#151412',
      surface: '#1E1C19',
      cardBg: '#211F1B',
      text: '#F5F1E8',
      title: '#F5F1E8',
      muted: '#B5ACA0',
      accent: '#CFAF7D',
      border: 'rgba(245, 241, 232, 0.14)',
      buttonBg: '#E6D5B8',
      buttonText: '#151412',
    };
  }
  return {
    isDark: false,
    bg: '#FAF8F5',
    surface: '#F2EDE4',
    cardBg: '#FFFFFF',
    text: '#1C1917',
    title: '#1C1917',
    muted: '#655E57',
    accent: '#8C6A4A',
    border: 'rgba(28, 25, 23, 0.12)',
    buttonBg: '#1C1917',
    buttonText: '#FAF8F5',
  };
}

function buildGoogleCalendarUrl(event: WeddingEvent, coupleLabel: string): string {
  const dateCompact = (event.date || '2027-06-19').replace(/-/g, '');
  const startCompact = (event.startTime || '09:00').replace(/:/g, '') + '00';
  const endCompact = (event.endTime || '12:00').replace(/:/g, '') + '00';
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${event.title} — Pernikahan ${coupleLabel}`,
    dates: `${dateCompact}T${startCompact}/${dateCompact}T${endCompact}`,
    details: `Undangan pernikahan ${coupleLabel} di ${event.venueName}.`,
    location: `${event.venueName}, ${event.address}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function formatEventDate(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

function safeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export default function InvitationPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const { authFetch } = useAuth();
  const guestParam = searchParams.get('to') || searchParams.get('kepada') || '';
  const isPreview = searchParams.get('preview') === '1';
  const initialEditParam = searchParams.get('edit') === '1';
  const isEmbedded = useMemo(() => {
    try {
      return typeof window !== 'undefined' && window.parent !== window;
    } catch {
      return false;
    }
  }, []);
  const [isEditMode, setIsEditMode] = useState(isPreview && initialEditParam);
  const embeddedIframeRef = useRef<HTMLIFrameElement | null>(null);

  const [invitation, setInvitation] = useState<InvitationRecord | null>(null);
  const latestEditModeRef = useRef(isEditMode);
  const latestInvitationRef = useRef<InvitationRecord | null>(null);
  const hasLiveParentDraftRef = useRef(false);
  latestEditModeRef.current = isEditMode;
  latestInvitationRef.current = invitation;
  const [rsvps, setRsvps] = useState<RsvpRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFoundMsg, setNotFoundMsg] = useState('');
  const [isOpened, setIsOpened] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<{ url: string; caption: string } | null>(null);

  // RSVP form state
  const [guestName, setGuestName] = useState(guestParam);
  const latestGuestNameRef = useRef(guestName);
  latestGuestNameRef.current = guestName;
  const [attendance, setAttendance] = useState<'hadir' | 'tidak_hadir' | 'ragu'>('hadir');
  const [guestCount, setGuestCount] = useState(1);
  const [message, setMessage] = useState('');
  const [rsvpSubmitting, setRsvpSubmitting] = useState(false);
  const [rsvpFeedback, setRsvpFeedback] = useState('');
  const [rsvpError, setRsvpError] = useState('');

  // Countdown state
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  const audioRef = useRef<InvitationAudioController | null>(null);

  useEffect(() => {
    setGuestName(guestParam);
  }, [guestParam]);

  useEffect(() => {
    let active = true;
    const targetSlug = slug || '';
    setNotFoundMsg('');

    if (isPreview && isEmbedded && targetSlug) {
      try {
        const cached = window.parent.__JIGSA_INVITATION_CACHE__?.[targetSlug];
        if (cached) {
          setInvitation(cached);
          setRsvps(cached.rsvps || []);
          setLoading(false);
          return () => {
            active = false;
          };
        }
      } catch {
        // Cross-origin fallback ignored
      }
    }

    setLoading(true);
    const fetcher = isPreview
      ? authFetch(`/api/client/preview/${encodeURIComponent(targetSlug)}`)
      : fetch(`/api/public/invitations/${encodeURIComponent(targetSlug)}`);

    fetcher
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data.error ||
              (isPreview
                ? 'Silakan masuk ke akun pemilik untuk melihat pratinjau draf ini.'
                : 'Undangan tidak ditemukan.'),
          );
        }
        return data;
      })
      .then((data) => {
        if (!active || hasLiveParentDraftRef.current) return;
        setInvitation(data.invitation);
        setRsvps(data.invitation.rsvps || []);
      })
      .catch((err) => {
        if (!active) return;
        setNotFoundMsg(err instanceof Error ? err.message : 'Undangan tidak ditemukan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, isPreview, isEmbedded, authFetch]);

  useEffect(() => {
    setIsEditMode(isPreview && initialEditParam);
  }, [isPreview, initialEditParam]);

  useEffect(() => {
    if (!isPreview) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as {
        type?: string;
        slug?: string;
        guestName?: string;
        path?: string;
        value?: string;
        currentUrl?: string;
        label?: string;
        enabled?: boolean;
        invitation?: InvitationRecord;
      } | null;
      if (!payload?.type) return;

      if (
        payload.type === 'jigsatech:preview-update' &&
        payload.invitation &&
        (!slug || payload.slug === slug)
      ) {
        hasLiveParentDraftRef.current = true;
        window.__JIGSA_INVITATION_CACHE__ = window.__JIGSA_INVITATION_CACHE__ || {};
        window.__JIGSA_INVITATION_CACHE__[payload.invitation.slug] = payload.invitation;
        latestInvitationRef.current = payload.invitation;
        setInvitation(payload.invitation);
        if (typeof payload.guestName === 'string') {
          latestGuestNameRef.current = payload.guestName;
          setGuestName(payload.guestName);
        }
        if (Array.isArray(payload.invitation.rsvps)) {
          setRsvps(payload.invitation.rsvps);
        }
        setLoading(false);
        if (embeddedIframeRef.current?.contentWindow) {
          embeddedIframeRef.current.contentWindow.postMessage(payload, window.location.origin);
        }
      } else if (payload.type === 'jigsatech:edit-mode') {
        const nextEnabled = Boolean(payload.enabled);
        setIsEditMode(nextEnabled);
        if (embeddedIframeRef.current?.contentWindow) {
          embeddedIframeRef.current.contentWindow.postMessage(
            { type: 'jigsatech:edit-mode', enabled: nextEnabled },
            window.location.origin,
          );
        }
      } else if (payload.type === 'jigsatech:request-template-schema' || payload.type === 'jigsatech:highlight-field') {
        if (embeddedIframeRef.current?.contentWindow) {
          embeddedIframeRef.current.contentWindow.postMessage(payload, window.location.origin);
        }
      } else if (payload.type === 'jigsatech:template-schema') {
        if (window.parent && window.parent !== window && event.source !== window.parent) {
          window.parent.postMessage(payload, window.location.origin);
        }
      } else if (payload.type === 'jigsatech:stop-audio') {
        audioRef.current?.stop();
        setIsPlaying(false);
        if (embeddedIframeRef.current?.contentWindow) {
          embeddedIframeRef.current.contentWindow.postMessage(
            { type: 'jigsatech:stop-audio' },
            window.location.origin,
          );
        }
      } else if (payload.type === 'jigsatech:bridge-ready') {
        if (embeddedIframeRef.current?.contentWindow) {
          embeddedIframeRef.current.contentWindow.postMessage(
            { type: 'jigsatech:edit-mode', enabled: latestEditModeRef.current },
            window.location.origin,
          );
          const freshInv = latestInvitationRef.current;
          if (freshInv) {
            embeddedIframeRef.current.contentWindow.postMessage(
              {
                type: 'jigsatech:preview-update',
                slug: freshInv.slug,
                guestName: latestGuestNameRef.current || guestParam,
                invitation: freshInv,
              },
              window.location.origin,
            );
          }
        }
        if (window.parent && window.parent !== window && event.source !== window.parent) {
          window.parent.postMessage(payload, window.location.origin);
        }
      } else if (
        payload.type === 'jigsatech:inline-patch' &&
        typeof payload.path === 'string' &&
        typeof payload.value === 'string'
      ) {
        setInvitation((prev) => {
          if (!prev) return prev;
          return applyInlinePatch(prev, payload.path!, payload.value!) || prev;
        });
        if (isEmbedded) {
          window.parent.postMessage(
            {
              type: 'jigsatech:inline-patch',
              slug: slug || payload.slug || '',
              path: payload.path,
              value: payload.value,
            },
            window.location.origin,
          );
        }
      } else if (
        payload.type === 'jigsatech:pick-photo' &&
        typeof payload.path === 'string' &&
        isEmbedded
      ) {
        window.parent.postMessage(
          {
            type: 'jigsatech:pick-photo',
            slug: slug || payload.slug || '',
            path: payload.path,
            currentUrl: payload.currentUrl || '',
            label: payload.label || 'Foto Undangan',
          },
          window.location.origin,
        );
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isPreview, isEmbedded, slug]);

  const triggerPhotoEdit = (path: string, currentUrl: string, label: string) => {
    if (!isEditMode || !isEmbedded) return;
    window.parent.postMessage(
      {
        type: 'jigsatech:pick-photo',
        slug: invitation?.slug || slug || '',
        path,
        currentUrl,
        label,
      },
      window.location.origin,
    );
  };

  const commitInlineEdit = (path: string, nextValue: string) => {
    setInvitation((prev) => {
      if (!prev) return prev;
      return applyInlinePatch(prev, path, nextValue) || prev;
    });
    if (isEmbedded) {
      window.parent.postMessage(
        {
          type: 'jigsatech:inline-patch',
          slug: invitation?.slug || slug || '',
          path,
          value: nextValue,
        },
        window.location.origin,
      );
    }
  };

  const renderEditable = (
    path: string,
    value: string,
    options?: { multiline?: boolean; placeholder?: string; className?: string },
  ) => {
    if (!isEditMode) return value;
    const isMulti = Boolean(options?.multiline);
    return (
      <span
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={isMulti || undefined}
        title="Klik untuk mengedit teks langsung"
        data-jt-inline={path}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (!isMulti && e.key === 'Enter') {
            e.preventDefault();
            (e.currentTarget as HTMLElement).blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.currentTarget.textContent = value;
            (e.currentTarget as HTMLElement).blur();
          }
        }}
        onBlur={(e) => {
          const next = (e.currentTarget.textContent || '').replace(/\u00a0/g, ' ').trim();
          if (next !== value) {
            commitInlineEdit(path, next);
          }
        }}
        className={`cursor-text rounded px-0.5 -mx-0.5 outline-1 outline-dashed outline-amber-400/75 hover:outline-amber-400 focus:outline-2 focus:outline-amber-500 focus:bg-amber-50/15 transition-colors empty:before:content-[attr(data-placeholder)] empty:before:opacity-50 ${options?.className || ''}`}
        data-placeholder={options?.placeholder || 'Tulis teks...'}
      >
        {value}
      </span>
    );
  };

  useEffect(() => {
    const controller = new InvitationAudioController((playingState) => {
      setIsPlaying(playingState);
    });
    audioRef.current = controller;
    return () => {
      try {
        embeddedIframeRef.current?.contentWindow?.postMessage(
          { type: 'jigsatech:stop-audio' },
          window.location.origin,
        );
      } catch {
        // Ignore cross-origin error on unmount
      }
      controller.dispose();
    };
  }, []);

  useEffect(() => {
    if (invitation?.musicUrl && audioRef.current) {
      audioRef.current.setSource(invitation.musicUrl);
    }
  }, [invitation?.musicUrl]);

  useEffect(() => {
    if (invitation?.sectionConfig?.showMusic === false && audioRef.current) {
      audioRef.current.stop();
      setIsPlaying(false);
    }
  }, [invitation?.sectionConfig?.showMusic]);

  const targetDateMs = useMemo(() => {
    const first = invitation?.eventsData?.[0];
    if (!first?.date) return Date.now() + 1000 * 60 * 60 * 24 * 60;
    const d = new Date(`${first.date}T${first.startTime || '08:00'}:00`);
    return Number.isNaN(d.getTime()) ? Date.now() + 1000 * 60 * 60 * 24 * 60 : d.getTime();
  }, [invitation]);

  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, targetDateMs - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);
      setCountdown({ days, hours, minutes, seconds });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [targetDateMs]);

  const handleOpenInvitation = async () => {
    setIsOpened(true);
    if (invitation?.sectionConfig?.showMusic !== false && audioRef.current) {
      const ok = await audioRef.current.play();
      setIsPlaying(ok);
    }
  };

  const toggleMusic = async () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.stop();
      setIsPlaying(false);
    } else {
      const ok = await audioRef.current.play();
      setIsPlaying(ok);
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // Fallback silent
    }
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitation) return;
    setRsvpError('');
    setRsvpFeedback('');
    if (isPreview && invitation.status !== 'published') {
      setRsvpFeedback(
        'Mode pratinjau: form RSVP dan buku tamu akan aktif setelah undangan dipublikasikan.',
      );
      return;
    }
    setRsvpSubmitting(true);
    try {
      const res = await fetch(`/api/public/invitations/${encodeURIComponent(invitation.slug)}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          attendance,
          guestCount: attendance === 'tidak_hadir' ? 0 : guestCount,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim konfirmasi.');
      }
      setRsvps((prev) => [data.rsvp, ...prev]);
      setMessage('');
      setRsvpFeedback('Terima kasih. Konfirmasi kehadiran dan ucapan Anda telah tercatat.');
    } catch (err) {
      setRsvpError(err instanceof Error ? err.message : 'Gagal mengirim ucapan.');
    } finally {
      setRsvpSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <p className="font-serif text-2xl text-[#1C1917]">Memuat undangan...</p>
          <p className="text-xs text-[#78716C]">Menyiapkan halaman untuk Anda</p>
        </div>
      </div>
    );
  }

  if (notFoundMsg || !invitation) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-5 p-8 border border-[#1C1917]/12 rounded-md bg-white">
          <h1 className="font-serif text-3xl">Undangan Tidak Tersedia</h1>
          <p className="text-sm text-[#57534E]">
            {notFoundMsg || 'Tautan undangan yang Anda tuju belum aktif atau tidak ditemukan.'}
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium bg-[#1C1917] text-[#FAF8F5] rounded-md hover:bg-[#332E2A] transition-colors"
          >
            Kembali ke JIGSA TECH
          </Link>
        </div>
      </div>
    );
  }

  const componentKey = invitation.theme?.componentKey;
  const isCustomZipTemplate = Boolean(componentKey && componentKey.startsWith('custom:'));
  const isBuiltInTemplate = Boolean(componentKey && GITHUB_ANIMATED_TEMPLATES.has(componentKey));

  // Render built-in animated templates OR Admin-uploaded custom ZIP templates
  // hydrated dynamically with this invitation's live database data.
  if (componentKey && (isBuiltInTemplate || isCustomZipTemplate)) {
    window.__JIGSA_INVITATION_CACHE__ = window.__JIGSA_INVITATION_CACHE__ || {};
    window.__JIGSA_INVITATION_CACHE__[invitation.slug] = invitation;

    const query = new URLSearchParams({ slug: invitation.slug });
    if (guestParam) query.set('to', guestParam);
    if (isPreview) query.set('preview', '1');
    if (isEditMode) query.set('edit', '1');

    const customSlug = isCustomZipTemplate
      ? componentKey.slice('custom:'.length) || invitation.theme?.slug || ''
      : '';
    const iframeSrc = isCustomZipTemplate
      ? `/uploaded-templates/${encodeURIComponent(customSlug)}/index.html?${query.toString()}`
      : `/templates/${componentKey}/index.html?${query.toString()}`;

    const backBtnPosition = ADVENTURE_HUD_TEMPLATES.has(componentKey)
      ? 'top-[104px] left-3 sm:top-16 sm:left-3'
      : STAGE_THEME_BAR_TEMPLATES.has(componentKey)
        ? 'top-14 left-3 sm:top-4 sm:left-4'
        : 'top-3 left-3 sm:top-4 sm:left-4';

    return (
      <div className="fixed inset-0 w-full h-dvh bg-[#110F0E] overflow-hidden">
        <iframe
          ref={embeddedIframeRef}
          key={`${componentKey}:${invitation.slug}:${guestParam}`}
          src={iframeSrc}
          onLoad={() => {
            if (isPreview && embeddedIframeRef.current?.contentWindow) {
              embeddedIframeRef.current.contentWindow.postMessage(
                { type: 'jigsatech:edit-mode', enabled: isEditMode },
                window.location.origin,
              );
              embeddedIframeRef.current.contentWindow.postMessage(
                {
                  type: 'jigsatech:preview-update',
                  slug: invitation.slug,
                  guestName: latestGuestNameRef.current || guestParam,
                  invitation,
                },
                window.location.origin,
              );
            }
          }}
          title={`Undangan ${invitation.coupleData.groom.nickname} & ${invitation.coupleData.bride.nickname}`}
          className="w-full h-full border-0 block"
          allow="autoplay; clipboard-write"
        />
        {!isEmbedded && (
          <Link
            to="/"
            aria-label="Kembali ke JIGSA TECH"
            title="Kembali ke JIGSA TECH"
            className={`fixed z-50 h-8 px-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/55 hover:bg-black/75 text-white/90 text-xs font-medium backdrop-blur-md border border-white/15 transition-colors ${backBtnPosition}`}
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">JIGSA TECH</span>
          </Link>
        )}
        {isPreview && !isEmbedded && invitation.status !== 'published' && (
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-amber-950/90 text-amber-100 text-[11px] font-medium border border-amber-400/30 backdrop-blur-md whitespace-nowrap pointer-events-none">
            Mode Pratinjau Draf · Belum Publik
          </div>
        )}
      </div>
    );
  }

  const palette = getThemePalette(componentKey);
  const { coupleData, eventsData, loveStory, giftsData, sectionConfig } = invitation;
  const customTexts = coupleData.customTexts || {};
  const editCustom = (key: string, fallback: string, options?: { multiline?: boolean; placeholder?: string }) =>
    renderEditable(`coupleData.customTexts.${key}`, customTexts[key] ?? fallback, options);
  const coupleShort = `${coupleData.groom.nickname} & ${coupleData.bride.nickname}`;
  const coverImage = invitation.coverImageUrl || invitation.theme?.thumbnailUrl;

  // Full-screen Cover Envelope before opening
  if (!isOpened) {
    return (
      <div
        className="min-h-dvh flex items-center justify-center relative overflow-hidden"
        style={{ backgroundColor: palette.bg, color: '#FAF8F5' }}
      >
        <SafeImage
          src={coverImage}
          alt={`Undangan ${coupleShort}`}
          className="absolute inset-0 w-full h-full object-cover"
          dark
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/30" />
        {isEditMode && (
          <button
            type="button"
            onClick={() => triggerPhotoEdit('coverImageUrl', coverImage || '', 'Foto Sampul Cover')}
            className="absolute top-3 right-3 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-neutral-950 text-[11px] font-semibold shadow-lg transition-colors"
          >
            <Camera className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Ganti Foto Sampul</span>
          </button>
        )}

        <div className="relative z-10 w-full max-w-md mx-auto px-5 sm:px-6 py-8 sm:py-12 min-h-dvh flex flex-col justify-between text-center">
          <div className="space-y-2 pt-2 sm:pt-4">
            <p className="text-[11px] sm:text-xs tracking-[0.22em] uppercase text-[#FAF8F5]/80">
              {renderEditable('coupleData.greetingText', coupleData.greetingText || 'Undangan Pernikahan')}
            </p>
            <p className="text-xs text-[#FAF8F5]/70">
              {renderEditable('coupleData.city', coupleData.city || '')}
            </p>
          </div>

          <div className="space-y-5 sm:space-y-6 my-auto py-6 sm:py-8">
            <h1 className="font-serif text-4xl sm:text-6xl font-normal tracking-tight leading-none text-[#FAF8F5]">
              {renderEditable('coupleData.groom.nickname', coupleData.groom.nickname)}
              <span className="block font-serif italic text-2xl sm:text-4xl my-2 opacity-80">
                &amp;
              </span>
              {renderEditable('coupleData.bride.nickname', coupleData.bride.nickname)}
            </h1>
            <p className="text-xs sm:text-sm text-[#FAF8F5]/85">
              {renderEditable('coupleData.weddingDateLabel', coupleData.weddingDateLabel)}
            </p>
            {(coupleData.heroSubtitle || isEditMode) && (
              <p className="text-xs text-[#FAF8F5]/75 leading-relaxed max-w-xs mx-auto">
                {renderEditable('coupleData.heroSubtitle', coupleData.heroSubtitle || '', {
                  multiline: true,
                  placeholder: 'Tambahkan subjudul singkat...',
                })}
              </p>
            )}
          </div>

          <div className="space-y-4 sm:space-y-5 pb-3 sm:pb-4">
            <div className="space-y-1.5 border-y border-white/20 py-3.5 sm:py-4">
              <p className="text-xs text-[#FAF8F5]/75">
                {editCustom('cover_to_label', 'Kepada Yth. Bapak/Ibu/Saudara/i')}
              </p>
              <p className="font-serif text-xl sm:text-2xl text-[#FAF8F5]">
                {guestParam || 'Tamu Kehormatan'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenInvitation}
              className="w-full min-h-[48px] px-6 py-3 inline-flex items-center justify-center gap-2.5 text-sm font-medium bg-[#FAF8F5] text-[#1C1917] rounded-md hover:bg-[#EFEAE1] transition-colors"
            >
              <MailOpen className="w-4 h-4" strokeWidth={1.5} />
              <span>{editCustom('cover_open_btn', 'Buka Undangan')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-dvh transition-colors duration-300 overflow-x-clip"
      style={{ backgroundColor: palette.bg, color: palette.text }}
    >
      {/* Mobile-First Editorial Centered Column (full-width on mobile, framed column on tablet/desktop) */}
      <main
        className="w-full max-w-[540px] md:max-w-[580px] mx-auto min-h-dvh sm:border-x"
        style={{ borderColor: palette.border }}
      >
        {/* Hero Editorial Header */}
        <section className="relative">
          <div className="aspect-[4/5] w-full overflow-hidden relative">
            <SafeImage
              src={coverImage}
              alt={`Foto sampul ${coupleShort}`}
              className="w-full h-full object-cover"
              dark={palette.isDark}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
            {isEditMode && (
              <button
                type="button"
                onClick={() => triggerPhotoEdit('coverImageUrl', coverImage || '', 'Foto Sampul Hero')}
                className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-neutral-950 text-[11px] font-semibold shadow-lg transition-colors"
              >
                <Camera className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Ganti Foto</span>
              </button>
            )}
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-9 text-[#FAF8F5] space-y-2">
              <p className="text-xs tracking-[0.2em] uppercase text-[#FAF8F5]/80">
                {editCustom('hero_eyebrow', 'The Wedding of')}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl font-normal tracking-tight leading-none">
                {renderEditable('coupleData.groom.nickname', coupleData.groom.nickname)}
                <span className="mx-2 italic opacity-85">&amp;</span>
                {renderEditable('coupleData.bride.nickname', coupleData.bride.nickname)}
              </h1>
              <p className="text-xs sm:text-sm text-[#FAF8F5]/85 pt-1">
                {renderEditable('coupleData.weddingDateLabel', coupleData.weddingDateLabel)}
                {' · '}
                {renderEditable('coupleData.city', coupleData.city)}
              </p>
            </div>
          </div>

          {/* Quote Block */}
          {(coupleData.openingQuote || coupleData.greetingText || isEditMode) && (
            <div
              className="px-5 sm:px-10 py-9 sm:py-10 text-center space-y-4 border-b"
              style={{ borderColor: palette.border }}
            >
              {(coupleData.greetingText || isEditMode) && (
                <p
                  className="text-xs tracking-[0.16em] uppercase"
                  style={{ color: palette.accent }}
                >
                  {renderEditable('coupleData.greetingText', coupleData.greetingText || '', {
                    placeholder: 'Salam pembuka...',
                  })}
                </p>
              )}
              {guestParam && (
                <p className="text-xs" style={{ color: palette.muted }}>
                  Kepada Yth. <span style={{ color: palette.text }}>{guestParam}</span>
                </p>
              )}
              {(coupleData.openingQuote || isEditMode) && (
                <blockquote
                  className="font-serif italic text-xl sm:text-2xl leading-relaxed"
                  style={{ color: palette.title }}
                >
                  &ldquo;
                  {renderEditable('coupleData.openingQuote', coupleData.openingQuote || '', {
                    multiline: true,
                    placeholder: 'Tulis kutipan atau ayat...',
                  })}
                  &rdquo;
                </blockquote>
              )}
              {(coupleData.quoteSource || isEditMode) && (
                <p className="text-xs tracking-wide" style={{ color: palette.muted }}>
                  —{' '}
                  {renderEditable('coupleData.quoteSource', coupleData.quoteSource || '', {
                    placeholder: 'Sumber kutipan...',
                  })}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Profil Mempelai */}
        {sectionConfig?.showCouple !== false && (
          <section
            className="px-5 sm:px-10 py-12 sm:py-14 space-y-10 sm:space-y-12 border-b"
            style={{ borderColor: palette.border }}
          >
            <div className="text-center space-y-2">
              <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
                {editCustom('sec_couple_kicker', 'Mempelai')}
              </p>
              <h2
                className="font-serif text-3xl sm:text-4xl font-normal"
                style={{ color: palette.title }}
              >
                {editCustom('sec_couple_title', 'Dua Hati, Satu Langkah')}
              </h2>
            </div>

            <div className="space-y-10">
              {[coupleData.groom, coupleData.bride].map((person, idx) => (
                <div key={idx} className="text-center space-y-4">
                  <div
                    className={`w-44 h-44 mx-auto rounded-full overflow-hidden border p-1.5 relative group ${
                      isEditMode ? 'cursor-pointer ring-2 ring-dashed ring-amber-400/80' : ''
                    }`}
                    style={{ borderColor: palette.border }}
                    onClick={() => {
                      if (!isEditMode) return;
                      const photoPath = `coupleData.${idx === 0 ? 'groom' : 'bride'}.photoUrl`;
                      const photoLabel =
                        idx === 0 ? 'Foto Profil Mempelai Pria' : 'Foto Profil Mempelai Wanita';
                      triggerPhotoEdit(photoPath, person.photoUrl || '', photoLabel);
                    }}
                  >
                    <SafeImage
                      src={person.photoUrl}
                      alt={person.fullName}
                      className="w-full h-full object-cover rounded-full"
                      dark={palette.isDark}
                    />
                    {isEditMode && (
                      <div className="absolute inset-1.5 rounded-full bg-black/45 opacity-90 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-neutral-950 text-[11px] font-semibold shadow">
                          <Camera className="w-3 h-3" strokeWidth={2} />
                          <span>Ganti Foto</span>
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-serif text-3xl font-normal">
                      {renderEditable(
                        `coupleData.${idx === 0 ? 'groom' : 'bride'}.fullName`,
                        person.fullName,
                      )}
                    </h3>
                    <p className="text-xs" style={{ color: palette.muted }}>
                      {renderEditable(
                        `coupleData.${idx === 0 ? 'groom' : 'bride'}.childOrder`,
                        person.childOrder,
                      )}
                    </p>
                    <p className="text-sm">
                      {renderEditable(
                        `coupleData.${idx === 0 ? 'groom' : 'bride'}.fatherName`,
                        person.fatherName,
                      )}{' '}
                      &amp;{' '}
                      {renderEditable(
                        `coupleData.${idx === 0 ? 'groom' : 'bride'}.motherName`,
                        person.motherName,
                      )}
                    </p>
                    {(person.instagram || isEditMode) &&
                      (isEditMode ? (
                        <p
                          className="inline-flex items-center gap-1.5 text-xs pt-1"
                          style={{ color: palette.accent }}
                        >
                          <Instagram className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>@</span>
                          {renderEditable(
                            `coupleData.${idx === 0 ? 'groom' : 'bride'}.instagram`,
                            (person.instagram || '').replace(/^@/, ''),
                            { placeholder: 'username' },
                          )}
                        </p>
                      ) : (
                        <a
                          href={`https://instagram.com/${person.instagram.replace(/^@/, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs pt-1 hover:underline underline-offset-4"
                          style={{ color: palette.accent }}
                        >
                          <Instagram className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>@{person.instagram.replace(/^@/, '')}</span>
                        </a>
                      ))}
                  </div>
                  {idx === 0 && (
                    <div
                      className="font-serif italic text-3xl pt-4"
                      style={{ color: palette.accent }}
                    >
                      &amp;
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Countdown */}
        {sectionConfig?.showCountdown !== false && (
          <section
            className="px-5 sm:px-10 py-10 sm:py-12 border-b text-center space-y-5 sm:space-y-6"
            style={{ backgroundColor: palette.surface, borderColor: palette.border }}
          >
            <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
              {editCustom('sec_countdown_title', 'Menuju Hari Bahagia')}
            </p>
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {[
                { label: 'Hari', value: countdown.days },
                { label: 'Jam', value: countdown.hours },
                { label: 'Menit', value: countdown.minutes },
                { label: 'Detik', value: countdown.seconds },
              ].map((item) => (
                <div
                  key={item.label}
                  className="py-3 sm:py-4 px-1.5 sm:px-2 rounded-md border"
                  style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}
                >
                  <p className="font-serif text-2xl sm:text-4xl tabular-nums leading-none">
                    {String(item.value).padStart(2, '0')}
                  </p>
                  <p className="text-[10px] sm:text-[11px] mt-1.5" style={{ color: palette.muted }}>
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Detail Acara */}
        {sectionConfig?.showEvents !== false && eventsData.length > 0 && (
          <section
            className="px-5 sm:px-10 py-12 sm:py-14 space-y-7 sm:space-y-8 border-b"
            style={{ borderColor: palette.border }}
          >
            <div className="text-center space-y-2">
              <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
                {editCustom('sec_events_kicker', 'Rangkaian Acara')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal">
                {editCustom('sec_events_title', 'Waktu & Lokasi')}
              </h2>
            </div>

            <div className="space-y-6">
              {eventsData.map((evt, evtIdx) => (
                <div
                  key={evt.id}
                  className="p-6 sm:p-7 rounded-md border space-y-4"
                  style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}
                >
                  <div className="space-y-1">
                    <h3 className="font-serif text-2xl font-medium">
                      {renderEditable(`eventsData.${evtIdx}.title`, evt.title)}
                    </h3>
                    <p className="text-sm font-medium" style={{ color: palette.accent }}>
                      {isEditMode ? (
                        renderEditable(`eventsData.${evtIdx}.date`, evt.date, { placeholder: 'YYYY-MM-DD' })
                      ) : (
                        formatEventDate(evt.date)
                      )}
                    </p>
                    <p className="text-sm tabular-nums" style={{ color: palette.muted }}>
                      Pukul {renderEditable(`eventsData.${evtIdx}.startTime`, evt.startTime)} –{' '}
                      {renderEditable(`eventsData.${evtIdx}.endTime`, evt.endTime)}{' '}
                      {renderEditable(`eventsData.${evtIdx}.timezone`, evt.timezone || 'WIB')}
                    </p>
                  </div>

                  <div className="pt-3 border-t space-y-1" style={{ borderColor: palette.border }}>
                    <p className="text-sm font-medium">
                      {renderEditable(`eventsData.${evtIdx}.venueName`, evt.venueName)}
                    </p>
                    <p className="text-xs leading-relaxed" style={{ color: palette.muted }}>
                      {renderEditable(`eventsData.${evtIdx}.address`, evt.address, {
                        multiline: true,
                      })}
                    </p>
                    {(evt.dressCode || isEditMode) && (
                      <p className="text-xs pt-1" style={{ color: palette.accent }}>
                        Busana:{' '}
                        {renderEditable(`eventsData.${evtIdx}.dressCode`, evt.dressCode || '', {
                          placeholder: 'Contoh: Earth tone / Batik',
                        })}
                      </p>
                    )}
                  </div>

                  {evt.rundown && evt.rundown.length > 0 && (
                    <div
                      className="pt-3 border-t space-y-2"
                      style={{ borderColor: palette.border }}
                    >
                      <p
                        className="text-[11px] tracking-[0.14em] uppercase"
                        style={{ color: palette.muted }}
                      >
                        {editCustom('sec_rundown_title', 'Susunan Acara')}
                      </p>
                      <ul className="space-y-1.5">
                        {evt.rundown.map((step, rIdx) => (
                          <li
                            key={step.id}
                            className="flex items-baseline gap-3 text-xs leading-relaxed"
                          >
                            <span
                              className="font-mono tabular-nums shrink-0"
                              style={{ color: palette.accent }}
                            >
                              {renderEditable(`eventsData.${evtIdx}.rundown.${rIdx}.time`, step.time)}
                            </span>
                            <span style={{ color: palette.text }}>
                              {renderEditable(`eventsData.${evtIdx}.rundown.${rIdx}.title`, step.title)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5 pt-2">
                    {evt.mapsUrl && (
                      <a
                        href={evt.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-[140px] min-h-[44px] px-4 py-2.5 inline-flex items-center justify-center gap-2 text-xs font-medium rounded-md transition-opacity hover:opacity-90"
                        style={{ backgroundColor: palette.buttonBg, color: palette.buttonText }}
                      >
                        <MapPin className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Buka Google Maps</span>
                      </a>
                    )}
                    <a
                      href={buildGoogleCalendarUrl(evt, coupleShort)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[140px] min-h-[44px] px-4 py-2.5 inline-flex items-center justify-center gap-2 text-xs font-medium rounded-md border transition-colors"
                      style={{ borderColor: palette.border, color: palette.text }}
                    >
                      <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Simpan Kalender</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {(coupleData.dressCodeNote ||
              safeExternalUrl(coupleData.liveStreamUrl) ||
              safeExternalUrl(coupleData.igFilterUrl) ||
              isEditMode) && (
              <div
                className="p-5 sm:p-6 rounded-md border space-y-4 text-center"
                style={{ backgroundColor: palette.surface, borderColor: palette.border }}
              >
                {(coupleData.dressCodeNote || isEditMode) && (
                  <div className="space-y-1">
                    <p
                      className="text-[11px] tracking-[0.14em] uppercase"
                      style={{ color: palette.muted }}
                    >
                      {editCustom('sec_dresscode_title', 'Catatan Dress Code & Adab')}
                    </p>
                    <p className="text-xs leading-relaxed" style={{ color: palette.text }}>
                      {renderEditable('coupleData.dressCodeNote', coupleData.dressCodeNote || '', {
                        multiline: true,
                        placeholder: 'Tambahkan catatan busana / adab tamu...',
                      })}
                    </p>
                  </div>
                )}

                {(safeExternalUrl(coupleData.liveStreamUrl) ||
                  safeExternalUrl(coupleData.igFilterUrl)) && (
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {safeExternalUrl(coupleData.liveStreamUrl) && (
                      <a
                        href={safeExternalUrl(coupleData.liveStreamUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-4 py-2 inline-flex items-center justify-center gap-2 text-xs font-medium rounded-md border transition-colors"
                        style={{
                          backgroundColor: palette.cardBg,
                          borderColor: palette.border,
                          color: palette.text,
                        }}
                      >
                        <Video className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Live Streaming</span>
                      </a>
                    )}
                    {safeExternalUrl(coupleData.igFilterUrl) && (
                      <a
                        href={safeExternalUrl(coupleData.igFilterUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-4 py-2 inline-flex items-center justify-center gap-2 text-xs font-medium rounded-md border transition-colors"
                        style={{
                          backgroundColor: palette.cardBg,
                          borderColor: palette.border,
                          color: palette.text,
                        }}
                      >
                        <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Filter Instagram</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Love Story */}
        {sectionConfig?.showLoveStory !== false && loveStory.length > 0 && (
          <section
            className="px-5 sm:px-10 py-12 sm:py-14 space-y-7 sm:space-y-8 border-b"
            style={{ borderColor: palette.border }}
          >
            <div className="text-center space-y-2">
              <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
                {editCustom('sec_story_kicker', 'Kisah Kami')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal">
                {editCustom('sec_story_title', 'Perjalanan Cinta')}
              </h2>
            </div>

            <div className="divide-y" style={{ borderColor: palette.border }}>
              {loveStory.map((item, sIdx) => (
                <div
                  key={item.id}
                  className="py-6 first:pt-0 last:pb-0 space-y-2"
                  style={{ borderColor: palette.border }}
                >
                  <p className="font-mono text-xs tabular-nums" style={{ color: palette.accent }}>
                    {renderEditable(`loveStory.${sIdx}.year`, item.year)}
                  </p>
                  <h3 className="font-serif text-2xl font-normal">
                    {renderEditable(`loveStory.${sIdx}.title`, item.title)}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: palette.muted }}>
                    {renderEditable(`loveStory.${sIdx}.description`, item.description, {
                      multiline: true,
                    })}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Galeri Foto */}
        {sectionConfig?.showGallery !== false && (invitation.gallery?.length ?? 0) > 0 && (
          <section
            className="px-5 sm:px-10 py-12 sm:py-14 space-y-7 sm:space-y-8 border-b"
            style={{ backgroundColor: palette.surface, borderColor: palette.border }}
          >
            <div className="text-center space-y-2">
              <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
                {editCustom('sec_gallery_kicker', 'Galeri')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal">
                {editCustom('sec_gallery_title', 'Momen Terabadikan')}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {invitation.gallery!.map((img, idx) => (
                <div
                  key={img.id}
                  className={`group relative overflow-hidden rounded-md border text-left ${
                    idx % 3 === 0 ? 'col-span-2 aspect-[4/3]' : 'aspect-[3/4]'
                  } ${isEditMode ? 'ring-2 ring-dashed ring-amber-400/80' : ''}`}
                  style={{ borderColor: palette.border }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditMode) {
                        triggerPhotoEdit(
                          `gallery.${idx}.imageUrl`,
                          img.imageUrl,
                          `Foto Galeri ${idx + 1}`,
                        );
                      } else {
                        setLightboxUrl({ url: img.imageUrl, caption: img.caption });
                      }
                    }}
                    className="w-full h-full block text-left"
                  >
                    <SafeImage
                      src={img.imageUrl}
                      alt={img.caption || `Foto galeri ${idx + 1}`}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      dark={palette.isDark}
                    />
                    {isEditMode && (
                      <span className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-neutral-950 text-[11px] font-semibold shadow">
                        <Camera className="w-3 h-3" strokeWidth={2} />
                        <span>Ganti Foto</span>
                      </span>
                    )}
                  </button>
                  {isEditMode && (
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-black/65 text-white text-[11px]">
                      {renderEditable(`gallery.${idx}.caption`, img.caption || '', {
                        placeholder: 'Tulis keterangan foto...',
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Amplop Digital (Wedding Gift) */}
        {sectionConfig?.showGifts !== false &&
          ((giftsData?.banks?.length ?? 0) > 0 ||
            giftsData?.qrisUrl ||
            giftsData?.physicalAddress ||
            isEditMode) && (
            <section
              className="px-5 sm:px-10 py-12 sm:py-14 space-y-7 sm:space-y-8 border-b"
              style={{ borderColor: palette.border }}
            >
              <div className="text-center space-y-2">
                <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
                  {editCustom('sec_gifts_kicker', 'Tanda Kasih')}
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal">
                  {editCustom('sec_gifts_title', 'Amplop Digital')}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: palette.muted }}>
                  {renderEditable(
                    'giftsData.intro',
                    giftsData.intro ||
                      'Doa restu Anda merupakan karunia terindah bagi kami. Namun jika berkenan memberi tanda kasih, dapat disampaikan melalui informasi berikut.',
                    { multiline: true },
                  )}
                </p>
              </div>

              <div className="space-y-4">
                {(giftsData.banks || []).map((bank, bIdx) => (
                  <div
                    key={bank.id}
                    className="p-4 sm:p-5 rounded-md border flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                    style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-medium" style={{ color: palette.muted }}>
                        {renderEditable(`giftsData.banks.${bIdx}.bankName`, bank.bankName)}
                      </p>
                      <p className="font-mono text-base sm:text-lg font-medium tracking-wider tabular-nums">
                        {renderEditable(
                          `giftsData.banks.${bIdx}.accountNumber`,
                          bank.accountNumber,
                        )}
                      </p>
                      <p className="text-xs truncate" style={{ color: palette.muted }}>
                        a.n.{' '}
                        {renderEditable(
                          `giftsData.banks.${bIdx}.accountHolder`,
                          bank.accountHolder,
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(bank.id, bank.accountNumber)}
                      className="min-h-[44px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-medium rounded-md border shrink-0 transition-colors"
                      style={{ borderColor: palette.border }}
                    >
                      {copiedId === bank.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}

                {(giftsData.qrisUrl || isEditMode) && (
                  <div
                    className={`p-6 rounded-md border text-center space-y-3 relative ${
                      isEditMode ? 'cursor-pointer ring-2 ring-dashed ring-amber-400/75' : ''
                    }`}
                    style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}
                    onClick={() => {
                      if (isEditMode) {
                        triggerPhotoEdit('giftsData.qrisUrl', giftsData.qrisUrl || '', 'Kode QRIS');
                      }
                    }}
                  >
                    <p className="text-xs font-medium" style={{ color: palette.muted }}>
                      {editCustom('sec_qris_label', 'Pindai Kode QRIS')}
                    </p>
                    {giftsData.qrisUrl ? (
                      <div className="max-w-[220px] mx-auto rounded overflow-hidden">
                        <SafeImage
                          src={giftsData.qrisUrl}
                          alt="Kode QRIS Amplop Digital"
                          className="w-full h-auto object-contain"
                          dark={palette.isDark}
                        />
                      </div>
                    ) : (
                      <p className="text-xs py-6 opacity-70">Klik untuk mengunggah gambar QRIS</p>
                    )}
                    {isEditMode && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-neutral-950 text-[11px] font-semibold shadow">
                        <Camera className="w-3 h-3" strokeWidth={2} />
                        <span>{giftsData.qrisUrl ? 'Ganti QRIS' : 'Unggah QRIS'}</span>
                      </span>
                    )}
                  </div>
                )}

                {(giftsData.physicalAddress || isEditMode) && (
                  <div
                    className="p-5 rounded-md border space-y-3"
                    style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}
                  >
                    <div className="flex items-center gap-2 text-xs font-medium" style={{ color: palette.muted }}>
                      <Gift className="w-4 h-4" strokeWidth={1.5} />
                      <span>{editCustom('sec_shipping_title', 'Pengiriman Kado Fisik')}</span>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {renderEditable(
                          'giftsData.recipientName',
                          giftsData.recipientName || coupleShort,
                          { placeholder: 'Nama penerima kado...' },
                        )}
                      </p>
                      <p className="text-xs leading-relaxed" style={{ color: palette.muted }}>
                        {renderEditable('giftsData.physicalAddress', giftsData.physicalAddress || '', {
                          multiline: true,
                          placeholder: 'Tulis alamat lengkap pengiriman kado fisik...',
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('physical', giftsData.physicalAddress)}
                      className="min-h-[40px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-medium rounded-md border"
                      style={{ borderColor: palette.border }}
                    >
                      {copiedId === 'physical' ? (
                        <>
                          <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Alamat Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>Salin Alamat</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

        {/* RSVP & Buku Tamu */}
        {sectionConfig?.showRsvp !== false && (
          <section className="px-5 sm:px-10 py-12 sm:py-14 space-y-8 sm:space-y-10">
            <div className="text-center space-y-2">
              <p className="text-xs tracking-[0.18em] uppercase" style={{ color: palette.muted }}>
                {editCustom('sec_rsvp_kicker', 'Konfirmasi & Doa')}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal">
                {editCustom('sec_rsvp_title', 'RSVP & Buku Tamu')}
              </h2>
            </div>

            <form
              onSubmit={handleRsvpSubmit}
              className="p-6 rounded-md border space-y-4"
              style={{ backgroundColor: palette.cardBg, borderColor: palette.border }}
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: palette.muted }}>
                  Nama Anda
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Tulis nama lengkap Anda"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-md border bg-transparent focus:outline-none"
                  style={{ borderColor: palette.border }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: palette.muted }}>
                  Konfirmasi Kehadiran
                </label>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {[
                    { value: 'hadir', label: 'Hadir' },
                    { value: 'tidak_hadir', label: 'Berhalangan' },
                    { value: 'ragu', label: 'Masih Ragu' },
                  ].map((opt) => {
                    const active = attendance === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setAttendance(opt.value as 'hadir' | 'tidak_hadir' | 'ragu')
                        }
                        className="min-h-[44px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-xs font-medium rounded-md border transition-colors leading-tight"
                        style={{
                          backgroundColor: active ? palette.buttonBg : 'transparent',
                          color: active ? palette.buttonText : palette.text,
                          borderColor: active ? palette.buttonBg : palette.border,
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {attendance !== 'tidak_hadir' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: palette.muted }}>
                    Jumlah Tamu
                  </label>
                  <select
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-md border bg-transparent focus:outline-none tabular-nums"
                    style={{ borderColor: palette.border, color: palette.text }}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n} style={{ color: '#1C1917' }}>
                        {n} Orang
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: palette.muted }}>
                  Ucapan &amp; Doa
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tuliskan doa terbaik untuk kedua mempelai..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-md border bg-transparent focus:outline-none resize-none"
                  style={{ borderColor: palette.border }}
                />
              </div>

              {rsvpError && <p className="text-xs text-[#DC2626]">{rsvpError}</p>}
              {rsvpFeedback && (
                <p className="text-xs" style={{ color: palette.accent }}>
                  {rsvpFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={rsvpSubmitting}
                className="w-full min-h-[46px] px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-medium rounded-md transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: palette.buttonBg, color: palette.buttonText }}
              >
                <Send className="w-4 h-4" strokeWidth={1.5} />
                <span>{rsvpSubmitting ? 'Mengirim...' : 'Kirim Konfirmasi & Ucapan'}</span>
              </button>
            </form>

            {/* Live Wishes Feed */}
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs" style={{ color: palette.muted }}>
                <span>Ucapan Tamu</span>
                <span className="tabular-nums">{rsvps.length} kiriman</span>
              </div>

              {rsvps.length === 0 ? (
                <p className="text-sm text-center py-6" style={{ color: palette.muted }}>
                  Jadilah yang pertama menuliskan doa restu untuk kedua mempelai.
                </p>
              ) : (
                <div className="divide-y" style={{ borderColor: palette.border }}>
                  {rsvps.map((item) => (
                    <div
                      key={item.id}
                      className="py-4 space-y-1.5"
                      style={{ borderColor: palette.border }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">{item.guestName}</p>
                        <span className="text-[11px]" style={{ color: palette.muted }}>
                          {item.attendance === 'hadir'
                            ? `Hadir · ${item.guestCount} orang`
                            : item.attendance === 'tidak_hadir'
                              ? 'Berhalangan'
                              : 'Masih Ragu'}
                        </span>
                      </div>
                      {item.message && (
                        <p className="text-sm leading-relaxed" style={{ color: palette.muted }}>
                          {item.message}
                        </p>
                      )}
                      <p className="text-[11px] opacity-65">
                        {formatRelativeDate(item.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Closing Footer */}
        <footer
          className="px-5 sm:px-10 py-12 sm:py-14 text-center space-y-4 border-t"
          style={{ borderColor: palette.border }}
        >
          {(coupleData.closingGreeting || isEditMode) && (
            <p className="text-xs tracking-[0.16em] uppercase" style={{ color: palette.accent }}>
              {renderEditable('coupleData.closingGreeting', coupleData.closingGreeting || '', {
                placeholder: 'Salam penutup...',
              })}
            </p>
          )}
          <p className="text-xs leading-relaxed" style={{ color: palette.muted }}>
            {renderEditable(
              'coupleData.closingMessage',
              coupleData.closingMessage ||
                'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir untuk memberikan doa restu.',
              { multiline: true },
            )}
          </p>
          {(coupleData.coHosts || isEditMode) && (
            <p className="text-[11px] leading-relaxed" style={{ color: palette.muted }}>
              Turut Mengundang:{' '}
              {renderEditable('coupleData.coHosts', coupleData.coHosts || '', {
                placeholder: 'Keluarga besar / kerabat...',
              })}
            </p>
          )}
          <p className="font-serif text-3xl">
            {renderEditable('coupleData.groom.nickname', coupleData.groom.nickname)} &amp;{' '}
            {renderEditable('coupleData.bride.nickname', coupleData.bride.nickname)}
          </p>
          <div className="pt-4">
            <Link
              to="/"
              className="text-[11px] hover:underline underline-offset-4"
              style={{ color: palette.muted }}
            >
              Dibuat oleh JIGSA TECH · SMART DIGITAL SOLUTION
            </Link>
          </div>
        </footer>
      </main>

      {/* Floating Music Control */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
        {sectionConfig?.showMusic !== false && (
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={isPlaying ? 'Jeda musik latar' : 'Putar musik latar'}
            title={invitation.musicTitle || 'Musik Latar'}
            className="w-11 h-11 rounded-full flex items-center justify-center border shadow-sm transition-transform hover:scale-105"
            style={{
              backgroundColor: palette.buttonBg,
              color: palette.buttonText,
              borderColor: palette.border,
            }}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Play className="w-4 h-4 ml-0.5" strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>

      {/* Gallery Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
            aria-label="Tutup pratinjau foto"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
          <div
            className="max-w-2xl w-full space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxUrl.url}
              alt={lightboxUrl.caption || 'Foto galeri'}
              referrerPolicy="no-referrer"
              className="max-h-[78dvh] max-w-full mx-auto rounded-md object-contain"
            />
            {lightboxUrl.caption && (
              <p className="text-sm text-white/80">{lightboxUrl.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
