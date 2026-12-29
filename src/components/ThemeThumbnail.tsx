import { useEffect, useRef, useState } from 'react';
import { SafeImage } from './SafeImage.tsx';
import { EDITORIAL_ASSETS } from '../constants/assets.ts';
import type { ThemeRecord } from '../types/domain.ts';

const GENERIC_FALLBACK_THUMBS: Set<string> = new Set([EDITORIAL_ASSETS.themeIvory]);

export function usesLiveZipOpeningPreview(theme?: ThemeRecord | null): boolean {
  if (!theme?.componentKey?.startsWith('custom:')) return false;
  const thumb = (theme.thumbnailUrl || '').trim();
  return !thumb || GENERIC_FALLBACK_THUMBS.has(thumb);
}

interface ThemeThumbnailProps {
  theme?: ThemeRecord | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
}

/**
 * Displays a theme's preview image, or — for custom ZIP templates that contain
 * no local cover photo — renders a scaled, non-interactive live preview of the
 * template's actual opening screen.
 */
export function ThemeThumbnail({
  theme,
  alt,
  className = 'w-full h-full relative overflow-hidden',
  imgClassName = 'w-full h-full object-cover',
}: ThemeThumbnailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const showLiveIframe = usesLiveZipOpeningPreview(theme);

  useEffect(() => {
    if (!showLiveIframe) return;
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };

    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showLiveIframe]);

  if (!showLiveIframe || !theme) {
    return (
      <div className={className}>
        <SafeImage
          src={theme?.thumbnailUrl || EDITORIAL_ASSETS.themeIvory}
          alt={alt || theme?.name || 'Pratinjau tema'}
          className={imgClassName}
        />
      </div>
    );
  }

  const customSlug = theme.componentKey.slice('custom:'.length) || theme.slug;
  const query = new URLSearchParams({ thumbnail: '1' });
  if (theme.previewSlug) {
    query.set('slug', theme.previewSlug);
  }
  const iframeSrc = `/uploaded-templates/${encodeURIComponent(customSlug)}/index.html?${query.toString()}`;

  const virtualWidth = 390;
  const scale = size.width > 0 ? size.width / virtualWidth : 0.75;
  const virtualHeight =
    size.width > 0 && size.height > 0
      ? Math.max(480, Math.round(virtualWidth * (size.height / size.width)))
      : 488;

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ backgroundColor: theme.defaultColors?.bg || '#FAF8F5' }}
    >
      <iframe
        src={iframeSrc}
        title={alt || `Pratinjau pembuka ${theme.name}`}
        loading="lazy"
        scrolling="no"
        sandbox="allow-scripts allow-same-origin"
        tabIndex={-1}
        aria-hidden="true"
        className="border-0 pointer-events-none select-none block absolute top-0 left-0"
        style={{
          width: `${virtualWidth}px`,
          height: `${virtualHeight}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
      <div className="absolute inset-0 pointer-events-none" />
    </div>
  );
}
