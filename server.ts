import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, desc, eq, inArray, like, ne, not, or, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db, getDatabaseProvider, isSupabaseUrlHttpProjectUrl } from './src/db/index.ts';
import {
  galleryImages,
  guests,
  invitationFieldValues,
  invitations,
  mediaAssets,
  profiles,
  rsvps,
  siteSettings,
  templateFields,
  themeFiles,
  themes,
} from './src/db/schema.ts';
import {
  createDefaultInvitationContent,
  DEFAULT_SECTION_CONFIG,
  DEFAULT_WHATSAPP_TEMPLATE,
  ensureSeeded,
} from './src/db/seed.ts';
import {
  canonicalizeEditablePath,
  extractStaticEditableSlotsFromHtml,
  getBuiltinTemplateEditableFields,
  isMeaningfulCustomTemplateField,
  sanitizeEditableConfig,
  sanitizeSlotMappings,
} from './src/lib/templateEditableSchema.ts';
import {
  extractTemplateZip,
  injectBridgeIntoHtml,
  type ExtractedTemplateFile,
} from './src/lib/zipTemplate.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  escapeHtml,
  hashPassword,
  isSafeMediaOrHttpUrl,
  isValidSlug,
  RESERVED_SLUGS,
  sanitizeSlug,
  verifyPassword,
} from './src/lib/security.ts';
import { EDITORIAL_ASSETS } from './src/constants/assets.ts';
import { DEFAULT_LANDING_CONFIG, mergeLandingConfig } from './src/lib/landingConfig.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg']);

function normalizePlanName(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return 'Gold';
  const lower = val.toLowerCase();
  if (lower === 'esensial' || lower === 'silver') return 'Silver';
  if (lower === 'editorial' || lower === 'gold') return 'Gold';
  if (lower === 'eksklusif' || lower === 'platinum') return 'Platinum';
  return val.slice(0, 40);
}

function isPlatinumOrAdmin(profile: { role: string; planName: string }): boolean {
  return (
    profile.role === 'admin' || normalizePlanName(profile.planName).toLowerCase() === 'platinum'
  );
}

async function startServer() {
  const app = express();
  const isProd = process.env['NODE_ENV'] === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '30mb' }));

  let themesEditableColReady = false;
  async function ensureThemesEditableColumn() {
    if (themesEditableColReady) return;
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
    themesEditableColReady = true;
  }

  let siteSettingsLandingColReady = false;
  async function ensureSiteSettingsLandingColumn() {
    if (siteSettingsLandingColReady) return;
    await db.execute(sql`
      ALTER TABLE public.site_settings
      ADD COLUMN IF NOT EXISTS landing_config jsonb
    `);
    siteSettingsLandingColReady = true;
  }

  let themeFilesTableReady = false;
  async function ensureThemeFilesTable() {
    await ensureThemesEditableColumn();
    if (themeFilesTableReady) return;
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS public.theme_files (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        theme_id uuid NOT NULL REFERENCES public.themes(id) ON DELETE CASCADE,
        file_path text NOT NULL,
        mime_type text NOT NULL,
        content_base64 text NOT NULL,
        size_bytes integer NOT NULL CHECK (size_bytes >= 0),
        created_at timestamp NOT NULL DEFAULT now(),
        UNIQUE (theme_id, file_path)
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_theme_files_theme_path
      ON public.theme_files(theme_id, file_path)
    `);
    themeFilesTableReady = true;
  }

  let templateTablesReady = false;
  async function ensureTemplateTables() {
    if (templateTablesReady) return;
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS public.template_fields (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        theme_id uuid NOT NULL REFERENCES public.themes(id) ON DELETE CASCADE,
        field_key text NOT NULL,
        field_type text NOT NULL DEFAULT 'text' CHECK (field_type IN ('text', 'image')),
        label text NOT NULL,
        section_name text NOT NULL DEFAULT 'Umum',
        default_value text NOT NULL DEFAULT '',
        sort_order integer NOT NULL DEFAULT 0,
        updated_at timestamp NOT NULL DEFAULT now(),
        UNIQUE (theme_id, field_key)
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS public.invitation_field_values (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
        theme_id uuid NOT NULL REFERENCES public.themes(id) ON DELETE CASCADE,
        field_key text NOT NULL,
        field_value text NOT NULL DEFAULT '',
        updated_at timestamp NOT NULL DEFAULT now(),
        UNIQUE (invitation_id, theme_id, field_key)
      )
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_template_fields_theme_sort
      ON public.template_fields(theme_id, sort_order ASC)
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_inv_field_values_lookup
      ON public.invitation_field_values(invitation_id, theme_id)
    `);
    templateTablesReady = true;
  }

  interface TemplateFieldInput {
    fieldKey: string;
    fieldType: 'text' | 'image';
    label: string;
    sectionName: string;
    defaultValue: string;
    sortOrder: number;
  }

  function normalizeTemplateFieldKey(raw: string): string {
    const clean = String(raw || '').trim();
    if (!clean || clean.length > 160) return '';
    if (!/^[a-zA-Z0-9_.:-]+$/.test(clean)) return '';
    return clean;
  }

  async function upsertTemplateFields(
    themeId: string,
    items: TemplateFieldInput[],
    options?: { replace?: boolean },
  ) {
    await ensureTemplateTables();
    const seen = new Set<string>();
    const cleanItems: TemplateFieldInput[] = [];
    for (let i = 0; i < items.length && cleanItems.length < 400; i++) {
      const it = items[i];
      const fieldKey = normalizeTemplateFieldKey(it.fieldKey);
      if (!fieldKey || seen.has(fieldKey)) continue;
      seen.add(fieldKey);
      cleanItems.push({
        fieldKey,
        fieldType: it.fieldType === 'image' ? 'image' : 'text',
        label: String(it.label || fieldKey).trim().slice(0, 120) || fieldKey,
        sectionName: String(it.sectionName || 'Umum').trim().slice(0, 80) || 'Umum',
        defaultValue: String(it.defaultValue || '').slice(0, 2000),
        sortOrder: Number.isFinite(it.sortOrder) ? Math.floor(it.sortOrder) : i,
      });
    }
    if (cleanItems.length === 0) return [];

    // Batch upsert in chunks of 50 rows so syncing 200-400 fields stays sub-second
    const CHUNK_SIZE = 50;
    for (let offset = 0; offset < cleanItems.length; offset += CHUNK_SIZE) {
      const chunk = cleanItems.slice(offset, offset + CHUNK_SIZE);
      const valueTuples = chunk.map(
        (item) => sql`(
          ${themeId}::uuid,
          ${item.fieldKey},
          ${item.fieldType},
          ${item.label},
          ${item.sectionName},
          ${item.defaultValue},
          ${item.sortOrder},
          now()
        )`,
      );
      await db.execute(sql`
        INSERT INTO public.template_fields (
          theme_id, field_key, field_type, label, section_name, default_value, sort_order, updated_at
        )
        VALUES ${sql.join(valueTuples, sql`, `)}
        ON CONFLICT (theme_id, field_key) DO UPDATE SET
          field_type = EXCLUDED.field_type,
          label = EXCLUDED.label,
          section_name = EXCLUDED.section_name,
          default_value = CASE
            WHEN EXCLUDED.default_value <> '' THEN EXCLUDED.default_value
            ELSE public.template_fields.default_value
          END,
          sort_order = EXCLUDED.sort_order,
          updated_at = now()
      `);
    }

    if (options?.replace) {
      const keepKeys = Array.from(seen);
      const keyParams = keepKeys.map((k) => sql`${k}`);
      await db.execute(sql`
        DELETE FROM public.template_fields
        WHERE theme_id = ${themeId}::uuid
          AND field_key NOT IN (${sql.join(keyParams, sql`, `)})
      `);
    }

    return db
      .select()
      .from(templateFields)
      .where(eq(templateFields.themeId, themeId))
      .orderBy(asc(templateFields.sortOrder), asc(templateFields.label));
  }

  async function seedTemplateFieldsForTheme(
    themeRow: typeof themes.$inferSelect,
    indexHtml?: string,
  ) {
    await ensureTemplateTables();
    const isCustomZip = themeRow.componentKey.startsWith('custom:');
    let htmlToParse = indexHtml || '';
    if (isCustomZip && !htmlToParse) {
      const idxFile = await db
        .select({ contentBase64: themeFiles.contentBase64 })
        .from(themeFiles)
        .where(and(eq(themeFiles.themeId, themeRow.id), eq(themeFiles.filePath, 'index.html')))
        .limit(1);
      if (idxFile[0]?.contentBase64) {
        htmlToParse = Buffer.from(idxFile[0].contentBase64, 'base64').toString('utf8');
      }
    }

    if (isCustomZip && htmlToParse) {
      const base = `/uploaded-templates/${encodeURIComponent(themeRow.slug)}`;
      const { fields: staticFields } = extractStaticEditableSlotsFromHtml(htmlToParse, base);
      if (staticFields.length > 0) {
        return upsertTemplateFields(
          themeRow.id,
          staticFields.map((f, idx) => ({
            fieldKey: f.path,
            fieldType: f.kind,
            label: f.label,
            sectionName: f.section,
            defaultValue: f.sampleText || f.sampleImageUrl || '',
            sortOrder: idx,
          })),
        );
      }
    }

    const builtin = getBuiltinTemplateEditableFields(themeRow.componentKey);
    return upsertTemplateFields(
      themeRow.id,
      builtin.map((f, idx) => ({
        fieldKey: f.path,
        fieldType: f.kind,
        label: f.label,
        sectionName: f.section,
        defaultValue: f.sampleText || f.sampleImageUrl || '',
        sortOrder: idx,
      })),
    );
  }

  async function getTemplateFieldsForTheme(themeRow: typeof themes.$inferSelect | null) {
    if (!themeRow) return [];
    await ensureTemplateTables();
    const rows = await db
      .select()
      .from(templateFields)
      .where(eq(templateFields.themeId, themeRow.id))
      .orderBy(asc(templateFields.sortOrder), asc(templateFields.label));
    if (rows.length > 0) {
      const isCustomZip = themeRow.componentKey.startsWith('custom:');
      return rows.filter((r) =>
        isMeaningfulCustomTemplateField({
          fieldKey: r.fieldKey,
          fieldType: r.fieldType === 'image' ? 'image' : 'text',
          label: r.label,
          sectionName: r.sectionName,
          defaultValue: r.defaultValue,
          allowDateOrCoupleName: isCustomZip,
        }),
      );
    }
    return seedTemplateFieldsForTheme(themeRow);
  }

  async function persistInvitationFieldValuesFromCoupleData(
    invitationId: string,
    themeId: string | null | undefined,
    coupleData: Record<string, unknown> | null | undefined,
  ) {
    if (!themeId || !coupleData) return;
    await ensureTemplateTables();
    const pairs: Array<{ key: string; value: string }> = [];
    const customTexts = coupleData.customTexts;
    if (customTexts && typeof customTexts === 'object' && !Array.isArray(customTexts)) {
      for (const [k, v] of Object.entries(customTexts as Record<string, unknown>)) {
        if (/^[a-zA-Z0-9_.:-]{1,120}$/.test(k) && typeof v === 'string') {
          pairs.push({ key: `coupleData.customTexts.${k}`, value: v.slice(0, 2000) });
        }
      }
    }
    const customImages = coupleData.customImages;
    if (customImages && typeof customImages === 'object' && !Array.isArray(customImages)) {
      for (const [k, v] of Object.entries(customImages as Record<string, unknown>)) {
        if (/^[a-zA-Z0-9_.:-]{1,120}$/.test(k) && typeof v === 'string') {
          pairs.push({ key: `coupleData.customImages.${k}`, value: v.trim() });
        }
      }
    }
    for (const pair of pairs) {
      if (pair.value === '') {
        await db
          .delete(invitationFieldValues)
          .where(
            and(
              eq(invitationFieldValues.invitationId, invitationId),
              eq(invitationFieldValues.themeId, themeId),
              eq(invitationFieldValues.fieldKey, pair.key),
            ),
          );
      } else {
        await db.execute(sql`
          INSERT INTO public.invitation_field_values (
            invitation_id, theme_id, field_key, field_value, updated_at
          )
          VALUES (
            ${invitationId}::uuid,
            ${themeId}::uuid,
            ${pair.key},
            ${pair.value},
            now()
          )
          ON CONFLICT (invitation_id, theme_id, field_key) DO UPDATE SET
            field_value = EXCLUDED.field_value,
            updated_at = now()
        `);
      }
    }
  }

  async function mergePerThemeFieldValues<T extends { id: string; themeId: string | null; coupleData: any }>(
    inv: T,
    overrideThemeId?: string | null,
  ): Promise<T> {
    const activeThemeId = overrideThemeId ?? inv.themeId;
    if (!activeThemeId) return inv;
    await ensureTemplateTables();
    const savedRows = await db
      .select({
        fieldKey: invitationFieldValues.fieldKey,
        fieldValue: invitationFieldValues.fieldValue,
      })
      .from(invitationFieldValues)
      .where(
        and(
          eq(invitationFieldValues.invitationId, inv.id),
          eq(invitationFieldValues.themeId, activeThemeId),
        ),
      );
    const baseCouple = inv.coupleData && typeof inv.coupleData === 'object' ? inv.coupleData : {};

    if (savedRows.length > 0) {
      const mergedTexts: Record<string, string> = {};
      const mergedImages: Record<string, string> = {};
      for (const row of savedRows) {
        if (row.fieldKey.startsWith('coupleData.customTexts.')) {
          const key = row.fieldKey.slice('coupleData.customTexts.'.length);
          if (key && row.fieldValue !== '') mergedTexts[key] = row.fieldValue;
        } else if (row.fieldKey.startsWith('coupleData.customImages.')) {
          const key = row.fieldKey.slice('coupleData.customImages.'.length);
          if (key && row.fieldValue !== '' && isSafeMediaOrHttpUrl(row.fieldValue)) {
            mergedImages[key] = row.fieldValue;
          }
        }
      }
      return {
        ...inv,
        coupleData: {
          ...baseCouple,
          customTexts: mergedTexts,
          customImages: mergedImages,
        },
      };
    }

    // No saved custom values for this activeThemeId: check if invitation has values for another theme
    // so custom fields from a previous theme never bleed into the newly active theme.
    const otherThemeRows = await db
      .select({ id: invitationFieldValues.id })
      .from(invitationFieldValues)
      .where(
        and(
          eq(invitationFieldValues.invitationId, inv.id),
          ne(invitationFieldValues.themeId, activeThemeId),
        ),
      )
      .limit(1);

    if (otherThemeRows.length > 0 || (overrideThemeId && inv.themeId && overrideThemeId !== inv.themeId)) {
      return {
        ...inv,
        coupleData: {
          ...baseCouple,
          customTexts: {},
          customImages: {},
        },
      };
    }

    return inv;
  }

  async function ensureShowcaseProfileId(): Promise<string> {
    const showcaseRows = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(inArray(profiles.email, ['showcase@jigsatech.id', 'showcase@seremoni.id']))
      .limit(1);
    if (showcaseRows[0]?.id) return showcaseRows[0].id;

    const [created] = await db
      .insert(profiles)
      .values({
        email: 'showcase@jigsatech.id',
        passwordHash: null,
        fullName: 'Katalog Demo JIGSA TECH',
        phone: '',
        role: 'client',
        planName: 'Platinum',
        isActive: false,
      })
      .onConflictDoNothing({ target: profiles.email })
      .returning({ id: profiles.id });
    if (created?.id) return created.id;

    const retry = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, 'showcase@jigsatech.id'))
      .limit(1);
    return retry[0].id;
  }

  async function ensureDemoInvitationForTheme(
    themeId: string,
    themeSlug: string,
    thumbnailUrl: string,
    _fallbackUserId?: string,
  ): Promise<string> {
    const ownerId = await ensureShowcaseProfileId();

    const existing = await db
      .select({ slug: invitations.slug })
      .from(invitations)
      .where(
        and(
          eq(invitations.themeId, themeId),
          eq(invitations.status, 'published'),
          eq(invitations.userId, ownerId),
        ),
      )
      .limit(1);
    if (existing.length > 0) return existing[0].slug;

    let demoSlug = sanitizeSlug(`demo-${themeSlug}`);
    if (!isValidSlug(demoSlug)) {
      demoSlug = `demo-${Date.now().toString().slice(-6)}`;
    }
    const slugConflict = await db
      .select({ id: invitations.id })
      .from(invitations)
      .where(eq(invitations.slug, demoSlug))
      .limit(1);
    if (slugConflict.length > 0) {
      demoSlug = `${demoSlug.slice(0, 56)}-${Math.floor(100 + Math.random() * 900)}`;
    }

    const defaults = createDefaultInvitationContent('Raka', 'Nadia');
    const [createdInv] = await db
      .insert(invitations)
      .values({
        userId: ownerId,
        themeId,
        slug: demoSlug,
        status: 'published',
        expiresAt: new Date('2029-12-31T23:59:59Z'),
        coverImageUrl: thumbnailUrl || EDITORIAL_ASSETS.heroCouple,
        coupleData: defaults.coupleData,
        eventsData: defaults.eventsData,
        loveStory: defaults.loveStory,
        giftsData: defaults.giftsData,
        musicUrl: 'preset:melodi-pagi',
        musicTitle: 'Melodi Pagi — Akustik Harpa',
        whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
        sectionConfig: DEFAULT_SECTION_CONFIG,
      })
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
      ]);

      await db.insert(rsvps).values([
        {
          invitationId: createdInv.id,
          guestName: 'Bapak Budi Santoso & Keluarga',
          attendance: 'hadir',
          guestCount: 2,
          message: 'Selamat menempuh hidup baru, semoga selalu diberkahi kebahagiaan.',
          isVisible: true,
        },
      ]);
    }

    return demoSlug;
  }

  // =========================================================================
  // PUBLIC UPLOADED ZIP TEMPLATE SERVING (/uploaded-templates/:slug/*)
  // =========================================================================
  app.use('/uploaded-templates', async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.status(405).send('Method Not Allowed');
        return;
      }
      await ensureThemeFilesTable();

      const rawPath = decodeURIComponent(req.path || '/');
      if (rawPath.includes('..') || rawPath.includes('\0')) {
        res.status(400).send('Invalid template path');
        return;
      }

      const trimmed = rawPath.replace(/^\/+/, '');
      if (!trimmed) {
        res.status(404).send('Template not found');
        return;
      }

      const slashIdx = trimmed.indexOf('/');
      const themeSlug = sanitizeSlug(slashIdx === -1 ? trimmed : trimmed.slice(0, slashIdx));
      if (!themeSlug) {
        res.status(404).send('Template not found');
        return;
      }

      // Redirect /uploaded-templates/:slug (without trailing slash) to /index.html so relative paths resolve
      if (slashIdx === -1) {
        const qs = req.originalUrl.includes('?')
          ? req.originalUrl.slice(req.originalUrl.indexOf('?'))
          : '';
        res.redirect(302, `/uploaded-templates/${encodeURIComponent(themeSlug)}/index.html${qs}`);
        return;
      }

      const relPathRaw = trimmed.slice(slashIdx + 1).replace(/^\/+/, '');
      const requestedFile = relPathRaw === '' ? 'index.html' : relPathRaw;

      const themeRows = await db
        .select({ id: themes.id, slug: themes.slug })
        .from(themes)
        .where(eq(themes.slug, themeSlug))
        .limit(1);

      if (themeRows.length === 0) {
        res.status(404).send('Template tidak ditemukan.');
        return;
      }

      const fileRows = await db
        .select({
          mimeType: themeFiles.mimeType,
          contentBase64: themeFiles.contentBase64,
        })
        .from(themeFiles)
        .where(and(eq(themeFiles.themeId, themeRows[0].id), eq(themeFiles.filePath, requestedFile)))
        .limit(1);

      if (fileRows.length === 0) {
        res.status(404).send('Berkas template tidak ditemukan.');
        return;
      }

      const fileRow = fileRows[0];
      res.setHeader('Content-Type', fileRow.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');

      if (fileRow.mimeType.startsWith('text/html')) {
        res.setHeader('Cache-Control', 'no-cache');
        const htmlRaw = Buffer.from(fileRow.contentBase64, 'base64').toString('utf8');
        const hydratedHtml = injectBridgeIntoHtml(htmlRaw);
        res.send(hydratedHtml);
        return;
      }

      const buf = Buffer.from(fileRow.contentBase64, 'base64');
      res.setHeader('Content-Length', buf.length);
      res.send(buf);
    } catch (error) {
      console.error('GET /uploaded-templates error:', error);
      res.status(500).send('Gagal memuat berkas template.');
    }
  });

  // =========================================================================
  // PUBLIC MEDIA SERVING
  // =========================================================================
  app.get('/api/media/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        res.status(400).json({ error: 'ID media tidak valid.' });
        return;
      }
      const rows = await db
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.id, id))
        .limit(1);

      if (rows.length === 0) {
        res.status(404).json({ error: 'Media tidak ditemukan.' });
        return;
      }
      const asset = rows[0];
      const buffer = Buffer.from(asset.dataBase64, 'base64');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Length', buffer.length);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(buffer);
    } catch (error) {
      console.error('Media serve error:', error);
      res.status(500).json({ error: 'Gagal memuat media.' });
    }
  });

  // =========================================================================
  // PUBLIC ENDPOINTS (LANDING PAGE & INVITATION VIEWER)
  // =========================================================================
  app.get('/api/public/landing', async (_req, res) => {
    try {
      await ensureSeeded();
      await ensureThemesEditableColumn();
      await ensureSiteSettingsLandingColumn();
      const [settings] = await db
        .select()
        .from(siteSettings)
        .where(eq(siteSettings.id, 1))
        .limit(1);

      const activeThemes = await db
        .select()
        .from(themes)
        .where(eq(themes.isActive, true))
        .orderBy(asc(themes.sortOrder), asc(themes.createdAt));

      const showcaseOwnerId = await ensureShowcaseProfileId();
      const showcaseProfiles = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(inArray(profiles.email, ['showcase@jigsatech.id', 'showcase@seremoni.id']));
      const showcaseUserIds = new Set(showcaseProfiles.map((p) => p.id));
      showcaseUserIds.add(showcaseOwnerId);

      const showcaseInvs = await db
        .select({
          slug: invitations.slug,
          themeId: invitations.themeId,
          userId: invitations.userId,
        })
        .from(invitations)
        .where(
          and(
            eq(invitations.status, 'published'),
            inArray(invitations.userId, Array.from(showcaseUserIds)),
          ),
        );

      const themePreviewMap = new Map<string, string>();
      // Strictly use dedicated showcase demo invitations — NEVER fall back to real client invitations.
      for (const inv of showcaseInvs) {
        if (inv.themeId && !themePreviewMap.has(inv.themeId)) {
          themePreviewMap.set(inv.themeId, inv.slug);
        }
      }

      const enrichedThemes = await Promise.all(
        activeThemes.map(async (t) => {
          let previewSlug = themePreviewMap.get(t.id);
          if (!previewSlug) {
            previewSlug = await ensureDemoInvitationForTheme(
              t.id,
              t.slug,
              t.thumbnailUrl,
              showcaseOwnerId,
            );
          }
          return {
            ...t,
            previewSlug,
          };
        }),
      );

      res.json({
        settings: settings
          ? {
              ...settings,
              landingConfig: mergeLandingConfig(settings.landingConfig),
            }
          : null,
        themes: enrichedThemes,
      });
    } catch (error) {
      console.error('GET /api/public/landing error:', error);
      res.status(500).json({ error: 'Gagal memuat halaman utama.' });
    }
  });

  app.get('/api/public/invitations/:slug', async (req, res) => {
    try {
      await ensureSeeded();
      await ensureThemesEditableColumn();
      const slug = sanitizeSlug(String(req.params.slug || ''));
      if (!slug) {
        res.status(404).json({ error: 'Undangan tidak ditemukan.' });
        return;
      }

      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.slug, slug))
        .limit(1);

      if (rows.length === 0) {
        res.status(404).json({ error: 'Undangan tidak ditemukan.' });
        return;
      }

      const inv = rows[0];
      if (inv.status !== 'published') {
        res.status(404).json({
          error:
            inv.status === 'expired'
              ? 'Masa aktif undangan ini telah berakhir.'
              : 'Undangan belum dipublikasikan.',
          status: inv.status,
        });
        return;
      }

      if (inv.expiresAt && new Date(inv.expiresAt).getTime() < Date.now()) {
        res.status(410).json({
          error: 'Masa aktif undangan ini telah berakhir.',
          status: 'expired',
        });
        return;
      }

      const theme = inv.themeId
        ? (await db.select().from(themes).where(eq(themes.id, inv.themeId)).limit(1))[0] ?? null
        : null;

      const gallery = await db
        .select()
        .from(galleryImages)
        .where(eq(galleryImages.invitationId, inv.id))
        .orderBy(asc(galleryImages.sortOrder), asc(galleryImages.createdAt));

      const publicRsvps = await db
        .select()
        .from(rsvps)
        .where(and(eq(rsvps.invitationId, inv.id), eq(rsvps.isVisible, true)))
        .orderBy(desc(rsvps.createdAt))
        .limit(100);

      const mergedInv = await mergePerThemeFieldValues(inv, theme?.id ?? inv.themeId);

      res.json({
        invitation: {
          ...mergedInv,
          theme,
          gallery,
          rsvps: publicRsvps,
        },
      });
    } catch (error) {
      console.error('GET /api/public/invitations/:slug error:', error);
      res.status(500).json({ error: 'Gagal memuat undangan.' });
    }
  });

  app.get('/api/client/preview/:slug', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      await ensureThemesEditableColumn();
      const slug = sanitizeSlug(String(req.params.slug || ''));
      if (!slug) {
        res.status(404).json({ error: 'Undangan tidak ditemukan.' });
        return;
      }

      const rows = await db
        .select()
        .from(invitations)
        .where(eq(invitations.slug, slug))
        .limit(1);

      if (rows.length === 0) {
        res.status(404).json({ error: 'Undangan tidak ditemukan.' });
        return;
      }

      const inv = rows[0];
      if (inv.userId !== req.profile!.id && req.profile!.role !== 'admin') {
        res.status(403).json({ error: 'Anda tidak memiliki akses pratinjau untuk undangan ini.' });
        return;
      }

      const theme = inv.themeId
        ? (await db.select().from(themes).where(eq(themes.id, inv.themeId)).limit(1))[0] ?? null
        : null;

      const gallery = await db
        .select()
        .from(galleryImages)
        .where(eq(galleryImages.invitationId, inv.id))
        .orderBy(asc(galleryImages.sortOrder), asc(galleryImages.createdAt));

      const previewRsvps = await db
        .select()
        .from(rsvps)
        .where(eq(rsvps.invitationId, inv.id))
        .orderBy(desc(rsvps.createdAt))
        .limit(100);

      const mergedInv = await mergePerThemeFieldValues(inv, theme?.id ?? inv.themeId);

      res.json({
        invitation: {
          ...mergedInv,
          theme,
          gallery,
          rsvps: previewRsvps,
        },
        isPreview: true,
      });
    } catch (error) {
      console.error('GET /api/client/preview/:slug error:', error);
      res.status(500).json({ error: 'Gagal memuat pratinjau undangan.' });
    }
  });

  app.post('/api/public/invitations/:slug/rsvp', async (req, res) => {
    try {
      await ensureSeeded();
      const slug = sanitizeSlug(String(req.params.slug || ''));
      const invRows = await db
        .select()
        .from(invitations)
        .where(and(eq(invitations.slug, slug), eq(invitations.status, 'published')))
        .limit(1);

      if (invRows.length === 0) {
        res.status(404).json({ error: 'Undangan tidak ditemukan atau belum aktif.' });
        return;
      }

      const guestName = String(req.body?.guestName || '').trim().slice(0, 120);
      const attendanceRaw = String(req.body?.attendance || 'hadir');
      const attendance =
        attendanceRaw === 'tidak_hadir' || attendanceRaw === 'ragu' ? attendanceRaw : 'hadir';
      const guestCountNum = Number(req.body?.guestCount ?? 1);
      const guestCount = Number.isFinite(guestCountNum)
        ? Math.min(10, Math.max(1, Math.round(guestCountNum)))
        : 1;
      const message = String(req.body?.message || '').trim().slice(0, 800);

      if (!guestName) {
        res.status(400).json({ error: 'Nama tamu wajib diisi.' });
        return;
      }

      const [created] = await db
        .insert(rsvps)
        .values({
          invitationId: invRows[0].id,
          guestName,
          attendance,
          guestCount: attendance === 'tidak_hadir' ? 0 : guestCount,
          message,
          isVisible: true,
        })
        .returning();

      res.status(201).json({ rsvp: created });
    } catch (error) {
      console.error('POST /api/public/invitations/:slug/rsvp error:', error);
      res.status(500).json({ error: 'Gagal menyimpan konfirmasi kehadiran.' });
    }
  });

  // =========================================================================
  // AUTHENTICATION ENDPOINTS
  // =========================================================================
  app.get('/api/auth/bootstrap-status', async (_req, res) => {
    try {
      await ensureSeeded();
      const adminRows = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.role, 'admin'))
        .limit(1);

      res.json({
        needsAdminSetup: adminRows.length === 0,
      });
    } catch (error) {
      console.error('GET /api/auth/bootstrap-status error:', error);
      res.status(500).json({ error: 'Gagal memeriksa status sistem.' });
    }
  });

  app.post('/api/auth/bootstrap-admin', async (req, res) => {
    try {
      await ensureSeeded();
      const existingAdmins = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.role, 'admin'))
        .limit(1);

      if (existingAdmins.length > 0) {
        res.status(409).json({ error: 'Akun admin sudah terdaftar. Silakan masuk.' });
        return;
      }

      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const fullName = String(req.body?.fullName || 'Administrator').trim().slice(0, 100);

      if (!email || !email.includes('@') || password.length < 6) {
        res
          .status(400)
          .json({ error: 'Masukkan email yang valid dan kata sandi minimal 6 karakter.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const [created] = await db
        .insert(profiles)
        .values({
          email,
          passwordHash,
          fullName,
          phone: '',
          role: 'admin',
          planName: 'Platinum',
          isActive: true,
        })
        .returning();

      const token = createSessionToken(created.id, 'admin');
      const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
      res.setHeader('Set-Cookie', buildSessionCookie(token, isSecure));
      res.status(201).json({
        token,
        profile: {
          id: created.id,
          email: created.email,
          fullName: created.fullName,
          phone: created.phone,
          role: 'admin',
          planName: created.planName,
          isActive: created.isActive,
        },
      });
    } catch (error) {
      console.error('POST /api/auth/bootstrap-admin error:', error);
      res.status(500).json({ error: 'Gagal menyiapkan akun admin.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      await ensureSeeded();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!email || !password) {
        res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
        return;
      }

      const rows = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, email))
        .limit(1);

      if (rows.length === 0 || !verifyPassword(password, rows[0].passwordHash)) {
        if (isSupabaseUrlHttpProjectUrl()) {
          res.status(503).json({
            error:
              'Secret SUPABASE_DB_URL masih berisi Project URL (https://...). Ganti dengan PostgreSQL Connection String (postgresql://...) dari Supabase → Connect → Transaction pooler.',
          });
          return;
        }
        res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
        return;
      }

      const user = rows[0];
      if (!user.isActive) {
        res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
        return;
      }

      const role: 'admin' | 'client' = user.role === 'admin' ? 'admin' : 'client';
      const token = createSessionToken(user.id, role);
      const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
      res.setHeader('Set-Cookie', buildSessionCookie(token, isSecure));

      res.json({
        token,
        profile: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          role,
          planName: user.planName,
          isActive: user.isActive,
        },
      });
    } catch (error) {
      console.error('POST /api/auth/login error:', error);
      res.status(500).json({ error: 'Gagal memproses login.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', buildClearSessionCookie(isSecure));
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    res.json({ profile: req.profile });
  });

  app.put('/api/auth/account', requireAuth, async (req: AuthRequest, res) => {
    try {
      const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
      const phone = String(req.body?.phone || '').trim().slice(0, 32);
      const newPassword = String(req.body?.newPassword || '');

      const updates: Partial<typeof profiles.$inferInsert> = {};
      if (fullName) updates.fullName = fullName;
      updates.phone = phone;
      if (newPassword) {
        if (newPassword.length < 6) {
          res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
          return;
        }
        updates.passwordHash = hashPassword(newPassword);
      }

      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(eq(profiles.id, req.profile!.id))
        .returning();

      res.json({
        profile: {
          id: updated.id,
          email: updated.email,
          fullName: updated.fullName,
          phone: updated.phone,
          role: updated.role === 'admin' ? 'admin' : 'client',
          planName: updated.planName,
          isActive: updated.isActive,
        },
      });
    } catch (error) {
      console.error('PUT /api/auth/account error:', error);
      res.status(500).json({ error: 'Gagal memperbarui akun.' });
    }
  });

  // =========================================================================
  // AUTHENTICATED MEDIA UPLOAD (IMAGE & MP3)
  // =========================================================================
  app.post('/api/uploads', requireAuth, async (req: AuthRequest, res) => {
    try {
      const mimeType = String(req.body?.mimeType || '').toLowerCase();
      const fileName = String(req.body?.fileName || 'asset')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 120);
      const dataBase64 = String(req.body?.dataBase64 || '');

      const isImage = ALLOWED_IMAGE_MIMES.has(mimeType);
      const isAudio = ALLOWED_AUDIO_MIMES.has(mimeType);
      if (!isImage && !isAudio) {
        res.status(400).json({
          error: 'Format berkas tidak didukung. Gunakan JPG, PNG, WebP, atau MP3.',
        });
        return;
      }

      const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
      const sizeBytes = Buffer.byteLength(cleanBase64, 'base64');
      const maxBytes = isAudio ? 8 * 1024 * 1024 : 5 * 1024 * 1024;
      if (sizeBytes === 0 || sizeBytes > maxBytes) {
        res.status(400).json({
          error: isAudio
            ? 'Ukuran berkas audio maksimal 8 MB.'
            : 'Ukuran berkas gambar maksimal 5 MB.',
        });
        return;
      }

      const [asset] = await db
        .insert(mediaAssets)
        .values({
          ownerId: req.profile!.id,
          mimeType,
          fileName,
          dataBase64: cleanBase64,
          sizeBytes,
        })
        .returning({ id: mediaAssets.id });

      res.status(201).json({
        id: asset.id,
        url: `/api/media/${asset.id}`,
      });
    } catch (error) {
      console.error('POST /api/uploads error:', error);
      res.status(500).json({ error: 'Gagal mengunggah berkas.' });
    }
  });

  // =========================================================================
  // CLIENT DASHBOARD ENDPOINTS (/api/client/*)
  // =========================================================================
  async function getOrCreateClientInvitation(userId: string, fullName: string) {
    await ensureSeeded();
    const existing = await db
      .select()
      .from(invitations)
      .where(and(eq(invitations.userId, userId), not(like(invitations.slug, 'demo-%'))))
      .orderBy(asc(invitations.createdAt))
      .limit(1);

    if (existing.length > 0) return existing[0];

    const firstTheme = (
      await db.select().from(themes).where(eq(themes.isActive, true)).limit(1)
    )[0];

    const rawBaseSlug = sanitizeSlug(fullName || 'undangan') || 'undangan';
    const baseSlug = rawBaseSlug.startsWith('demo-') ? `undangan-${rawBaseSlug.slice(5)}` : rawBaseSlug;
    const uniqueSlug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
    const defaults = createDefaultInvitationContent();
    const oneYear = new Date();
    oneYear.setFullYear(oneYear.getFullYear() + 1);

    const [created] = await db
      .insert(invitations)
      .values({
        userId,
        themeId: firstTheme?.id ?? null,
        slug: uniqueSlug,
        status: 'draft',
        expiresAt: oneYear,
        coverImageUrl: EDITORIAL_ASSETS.heroCouple,
        coupleData: defaults.coupleData,
        eventsData: defaults.eventsData,
        loveStory: defaults.loveStory,
        giftsData: defaults.giftsData,
        musicUrl: 'preset:melodi-pagi',
        musicTitle: 'Melodi Pagi — Akustik Harpa',
        whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
        sectionConfig: DEFAULT_SECTION_CONFIG,
      })
      .returning();

    return created;
  }

  app.get('/api/client/workspace', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureThemesEditableColumn();
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const gallery = await db
        .select()
        .from(galleryImages)
        .where(eq(galleryImages.invitationId, inv.id))
        .orderBy(asc(galleryImages.sortOrder), asc(galleryImages.createdAt));

      const guestRows = await db
        .select()
        .from(guests)
        .where(eq(guests.invitationId, inv.id))
        .orderBy(desc(guests.createdAt));

      const rsvpRows = await db
        .select()
        .from(rsvps)
        .where(eq(rsvps.invitationId, inv.id))
        .orderBy(desc(rsvps.createdAt));

      const currentTheme = inv.themeId
        ? (await db.select().from(themes).where(eq(themes.id, inv.themeId)).limit(1))[0] ?? null
        : (
            await db
              .select()
              .from(themes)
              .where(eq(themes.isActive, true))
              .orderBy(asc(themes.sortOrder), asc(themes.createdAt))
              .limit(1)
          )[0] ?? null;

      const canChangeTheme = isPlatinumOrAdmin(req.profile!);
      let availableThemes = currentTheme ? [currentTheme] : [];
      if (canChangeTheme) {
        const activeThemes = await db
          .select()
          .from(themes)
          .where(eq(themes.isActive, true))
          .orderBy(asc(themes.sortOrder), asc(themes.createdAt));
        availableThemes =
          currentTheme && !activeThemes.some((t) => t.id === currentTheme.id)
            ? [currentTheme, ...activeThemes]
            : activeThemes;
      }

      const activeTemplateFields = await getTemplateFieldsForTheme(currentTheme);
      const mergedInv = await mergePerThemeFieldValues(inv, currentTheme?.id ?? inv.themeId);

      res.json({
        invitation: {
          ...mergedInv,
          theme: currentTheme,
          gallery,
        },
        templateFields: activeTemplateFields,
        themes: availableThemes,
        guests: guestRows,
        rsvps: rsvpRows,
      });
    } catch (error) {
      console.error('GET /api/client/workspace error:', error);
      res.status(500).json({ error: 'Gagal memuat ruang kerja undangan.' });
    }
  });

  app.put('/api/client/invitation', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureThemesEditableColumn();
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const body = req.body ?? {};
      const updates: Partial<typeof invitations.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (typeof body.slug === 'string') {
        const cleanSlug = sanitizeSlug(body.slug);
        if (!isValidSlug(cleanSlug)) {
          res.status(400).json({
            error:
              'Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (minimal 3 karakter, bukan kata sistem).',
          });
          return;
        }
        if (cleanSlug.startsWith('demo-')) {
          res.status(400).json({
            error: 'Slug tidak boleh diawali "demo-" karena dicadangkan untuk demo katalog tema.',
          });
          return;
        }
        if (cleanSlug !== inv.slug) {
          const conflict = await db
            .select({ id: invitations.id })
            .from(invitations)
            .where(eq(invitations.slug, cleanSlug))
            .limit(1);
          if (conflict.length > 0) {
            res.status(409).json({ error: 'Tautan slug tersebut sudah digunakan pasangan lain.' });
            return;
          }
          updates.slug = cleanSlug;
        }
      }

      if (typeof body.status === 'string' && (body.status === 'draft' || body.status === 'published')) {
        if (inv.status !== 'suspended' && inv.status !== 'expired') {
          updates.status = body.status;
        }
      }

      let resolvedTheme: typeof themes.$inferSelect | null = null;
      if (typeof body.themeId === 'string' && body.themeId.trim() !== '') {
        const requestedThemeId = body.themeId.trim();
        if (requestedThemeId !== (inv.themeId || '')) {
          if (!isPlatinumOrAdmin(req.profile!)) {
            res.status(403).json({
              error: 'Perubahan template tema hanya tersedia untuk akun client kategori Platinum.',
            });
            return;
          }
          if (!/^[0-9a-f-]{36}$/i.test(requestedThemeId)) {
            res.status(400).json({ error: 'ID template tema tidak valid.' });
            return;
          }
          const [targetTheme] = await db
            .select()
            .from(themes)
            .where(and(eq(themes.id, requestedThemeId), eq(themes.isActive, true)))
            .limit(1);
          if (!targetTheme) {
            res.status(404).json({ error: 'Template tema tidak ditemukan atau sedang nonaktif.' });
            return;
          }
          updates.themeId = targetTheme.id;
          resolvedTheme = targetTheme;
        }
      }

      if (typeof body.coverImageUrl === 'string' && isSafeMediaOrHttpUrl(body.coverImageUrl)) {
        updates.coverImageUrl = body.coverImageUrl;
      }

      if (body.coupleData && typeof body.coupleData === 'object') {
        const cd = body.coupleData;
        if (cd.groom?.photoUrl && !isSafeMediaOrHttpUrl(cd.groom.photoUrl)) cd.groom.photoUrl = '';
        if (cd.bride?.photoUrl && !isSafeMediaOrHttpUrl(cd.bride.photoUrl)) cd.bride.photoUrl = '';
        if (cd.liveStreamUrl && !isSafeMediaOrHttpUrl(cd.liveStreamUrl)) cd.liveStreamUrl = '';
        if (cd.igFilterUrl && !isSafeMediaOrHttpUrl(cd.igFilterUrl)) cd.igFilterUrl = '';
        if (cd.closingPhotoUrl && !isSafeMediaOrHttpUrl(cd.closingPhotoUrl)) cd.closingPhotoUrl = '';
        if (cd.liveStreamPhotoUrl && !isSafeMediaOrHttpUrl(cd.liveStreamPhotoUrl)) {
          cd.liveStreamPhotoUrl = '';
        }
        if (cd.igFilterPhotoUrl && !isSafeMediaOrHttpUrl(cd.igFilterPhotoUrl)) {
          cd.igFilterPhotoUrl = '';
        }
        if (cd.customImages && typeof cd.customImages === 'object' && !Array.isArray(cd.customImages)) {
          const cleanImgs: Record<string, string> = {};
          for (const [k, v] of Object.entries(cd.customImages as Record<string, unknown>)) {
            if (/^[a-zA-Z0-9_.:-]{1,120}$/.test(k) && typeof v === 'string' && isSafeMediaOrHttpUrl(v)) {
              cleanImgs[k] = v.trim();
            }
          }
          cd.customImages = cleanImgs;
        }
        if (cd.customTexts && typeof cd.customTexts === 'object' && !Array.isArray(cd.customTexts)) {
          const cleanTexts: Record<string, string> = {};
          for (const [k, v] of Object.entries(cd.customTexts as Record<string, unknown>)) {
            if (/^[a-zA-Z0-9_.:-]{1,120}$/.test(k) && typeof v === 'string') {
              cleanTexts[k] = v.slice(0, 2000);
            }
          }
          cd.customTexts = cleanTexts;
        }
        updates.coupleData = cd;
      }
      if (Array.isArray(body.eventsData)) {
        updates.eventsData = body.eventsData.map((evt: Record<string, unknown>) => ({
          ...evt,
          mapsUrl:
            typeof evt?.mapsUrl === 'string' && isSafeMediaOrHttpUrl(evt.mapsUrl)
              ? evt.mapsUrl
              : '',
        }));
      }
      if (Array.isArray(body.loveStory)) {
        updates.loveStory = body.loveStory.map((item: Record<string, unknown>) => ({
          ...item,
          photoUrl:
            typeof item?.photoUrl === 'string' && isSafeMediaOrHttpUrl(item.photoUrl)
              ? item.photoUrl
              : '',
        }));
      }
      if (body.giftsData && typeof body.giftsData === 'object') {
        const gd = body.giftsData;
        if (gd.qrisUrl && !isSafeMediaOrHttpUrl(gd.qrisUrl)) gd.qrisUrl = '';
        updates.giftsData = gd;
      }
      if (typeof body.musicUrl === 'string' && isSafeMediaOrHttpUrl(body.musicUrl)) {
        updates.musicUrl = body.musicUrl;
      }
      if (typeof body.musicTitle === 'string') {
        updates.musicTitle = body.musicTitle.slice(0, 120);
      }
      if (typeof body.whatsappTemplate === 'string') {
        updates.whatsappTemplate = body.whatsappTemplate.slice(0, 1500);
      }
      if (body.sectionConfig && typeof body.sectionConfig === 'object') {
        updates.sectionConfig = body.sectionConfig;
      }

      const switchedTheme =
        typeof updates.themeId === 'string' && updates.themeId !== (inv.themeId || '');

      if (switchedTheme) {
        // Isolate custom fields per (invitation_id, theme_id):
        // Preserve old theme's customTexts/customImages in invitation_field_values under old themeId,
        // and strip them from updates.coupleData so they never overwrite or bleed into the new theme.
        if (inv.themeId && inv.coupleData) {
          await persistInvitationFieldValuesFromCoupleData(
            inv.id,
            inv.themeId,
            inv.coupleData as unknown as Record<string, unknown>,
          );
        }
        const baseCouple = structuredClone(
          (updates.coupleData || inv.coupleData || {}) as unknown as Record<string, unknown>,
        );
        baseCouple.customTexts = {};
        baseCouple.customImages = {};
        updates.coupleData = baseCouple as unknown as typeof invitations.$inferInsert['coupleData'];
      }

      const [updated] = await db
        .update(invitations)
        .set(updates)
        .where(and(eq(invitations.id, inv.id), eq(invitations.userId, req.profile!.id)))
        .returning();

      const activeThemeId = updated?.themeId ?? resolvedTheme?.id ?? inv.themeId;
      if (!switchedTheme && updates.coupleData && activeThemeId) {
        await persistInvitationFieldValuesFromCoupleData(
          inv.id,
          activeThemeId,
          updates.coupleData as unknown as Record<string, unknown>,
        );
      }

      if (!resolvedTheme && updated?.themeId) {
        resolvedTheme =
          (await db.select().from(themes).where(eq(themes.id, updated.themeId)).limit(1))[0] ??
          null;
      }

      const responseInv = await mergePerThemeFieldValues(updated, activeThemeId);
      const responseFields = switchedTheme
        ? await getTemplateFieldsForTheme(resolvedTheme)
        : undefined;

      res.json({
        invitation: { ...responseInv, theme: resolvedTheme },
        ...(responseFields ? { templateFields: responseFields } : {}),
      });
    } catch (error) {
      console.error('PUT /api/client/invitation error:', error);
      res.status(500).json({ error: 'Gagal menyimpan perubahan undangan.' });
    }
  });

  // Read-only lookup of authoritative template fields for the client's active theme.
  // NEVER allows client preview DOM text/images to overwrite the shared master template_fields table.
  app.post('/api/client/template-fields/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureTemplateTables();
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const requestedThemeId = String(req.body?.themeId || inv.themeId || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(requestedThemeId)) {
        res.status(400).json({ error: 'ID tema tidak valid.' });
        return;
      }
      if (requestedThemeId !== inv.themeId && req.profile!.role !== 'admin') {
        res.status(403).json({ error: 'Tema tidak sesuai dengan undangan Anda.' });
        return;
      }
      const [themeRow] = await db
        .select()
        .from(themes)
        .where(eq(themes.id, requestedThemeId))
        .limit(1);
      if (!themeRow) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }

      const fields = await getTemplateFieldsForTheme(themeRow);
      res.json({ templateFields: fields });
    } catch (error) {
      console.error('POST /api/client/template-fields/sync error:', error);
      res.status(500).json({ error: 'Gagal memuat struktur kolom template.' });
    }
  });

  // Client Gallery CRUD
  app.post('/api/client/gallery', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const imageUrl = String(req.body?.imageUrl || '').trim();
      const caption = String(req.body?.caption || '').trim().slice(0, 160);

      if (!imageUrl || !isSafeMediaOrHttpUrl(imageUrl)) {
        res.status(400).json({ error: 'URL foto tidak valid.' });
        return;
      }

      const existingCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(galleryImages)
        .where(eq(galleryImages.invitationId, inv.id));

      if ((existingCount[0]?.count ?? 0) >= 24) {
        res.status(400).json({ error: 'Kuota galeri maksimal 24 foto telah tercapai.' });
        return;
      }

      const [created] = await db
        .insert(galleryImages)
        .values({
          invitationId: inv.id,
          imageUrl,
          caption,
          sortOrder: (existingCount[0]?.count ?? 0) + 1,
        })
        .returning();

      res.status(201).json({ image: created });
    } catch (error) {
      console.error('POST /api/client/gallery error:', error);
      res.status(500).json({ error: 'Gagal menambahkan foto ke galeri.' });
    }
  });

  app.patch('/api/client/gallery/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const id = String(req.params.id || '');
      const updates: Partial<typeof galleryImages.$inferInsert> = {};
      if (typeof req.body?.caption === 'string') {
        updates.caption = req.body.caption.trim().slice(0, 160);
      }
      if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
        const nextUrl = req.body.imageUrl.trim();
        if (!isSafeMediaOrHttpUrl(nextUrl)) {
          res.status(400).json({ error: 'URL foto tidak valid.' });
          return;
        }
        updates.imageUrl = nextUrl;
      }
      if (Object.keys(updates).length === 0) {
        res.status(400).json({ error: 'Tidak ada perubahan untuk disimpan.' });
        return;
      }
      const [updated] = await db
        .update(galleryImages)
        .set(updates)
        .where(and(eq(galleryImages.id, id), eq(galleryImages.invitationId, inv.id)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Foto galeri tidak ditemukan.' });
        return;
      }
      res.json({ image: updated });
    } catch (error) {
      console.error('PATCH /api/client/gallery/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui foto galeri.' });
    }
  });

  app.delete('/api/client/gallery/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const id = String(req.params.id || '');
      await db
        .delete(galleryImages)
        .where(and(eq(galleryImages.id, id), eq(galleryImages.invitationId, inv.id)));
      res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/client/gallery/:id error:', error);
      res.status(500).json({ error: 'Gagal menghapus foto galeri.' });
    }
  });

  // Client Guests CRUD & Bulk Import
  app.post('/api/client/guests', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const items = Array.isArray(req.body?.guests)
        ? req.body.guests
        : [{ name: req.body?.name, phone: req.body?.phone, groupName: req.body?.groupName }];

      const cleanRows = items
        .map((item: { name?: string; phone?: string; groupName?: string }) => ({
          invitationId: inv.id,
          name: String(item?.name || '').trim().slice(0, 120),
          phone: String(item?.phone || '').replace(/[^0-9+]/g, '').slice(0, 24),
          groupName: String(item?.groupName || 'Umum').trim().slice(0, 60) || 'Umum',
          isSent: false,
        }))
        .filter((r: { name: string }) => r.name.length > 0)
        .slice(0, 200);

      if (cleanRows.length === 0) {
        res.status(400).json({ error: 'Masukkan minimal satu nama tamu.' });
        return;
      }

      const created = await db.insert(guests).values(cleanRows).returning();
      res.status(201).json({ guests: created });
    } catch (error) {
      console.error('POST /api/client/guests error:', error);
      res.status(500).json({ error: 'Gagal menyimpan daftar tamu.' });
    }
  });

  app.patch('/api/client/guests/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const id = String(req.params.id || '');
      const updates: Partial<typeof guests.$inferInsert> = {};
      if (typeof req.body?.isSent === 'boolean') updates.isSent = req.body.isSent;
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        updates.name = req.body.name.trim().slice(0, 120);
      }
      if (typeof req.body?.phone === 'string') {
        updates.phone = req.body.phone.replace(/[^0-9+]/g, '').slice(0, 24);
      }
      if (typeof req.body?.groupName === 'string') {
        updates.groupName = req.body.groupName.trim().slice(0, 60) || 'Umum';
      }

      const [updated] = await db
        .update(guests)
        .set(updates)
        .where(and(eq(guests.id, id), eq(guests.invitationId, inv.id)))
        .returning();

      res.json({ guest: updated });
    } catch (error) {
      console.error('PATCH /api/client/guests/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui data tamu.' });
    }
  });

  app.delete('/api/client/guests/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const id = String(req.params.id || '');
      await db
        .delete(guests)
        .where(and(eq(guests.id, id), eq(guests.invitationId, inv.id)));
      res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/client/guests/:id error:', error);
      res.status(500).json({ error: 'Gagal menghapus tamu.' });
    }
  });

  // Client RSVP Moderation
  app.patch('/api/client/rsvps/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const id = String(req.params.id || '');
      const isVisible = Boolean(req.body?.isVisible);

      const [updated] = await db
        .update(rsvps)
        .set({ isVisible })
        .where(and(eq(rsvps.id, id), eq(rsvps.invitationId, inv.id)))
        .returning();

      res.json({ rsvp: updated });
    } catch (error) {
      console.error('PATCH /api/client/rsvps/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui status ucapan.' });
    }
  });

  app.delete('/api/client/rsvps/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const inv = await getOrCreateClientInvitation(req.profile!.id, req.profile!.fullName);
      const id = String(req.params.id || '');
      await db
        .delete(rsvps)
        .where(and(eq(rsvps.id, id), eq(rsvps.invitationId, inv.id)));
      res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/client/rsvps/:id error:', error);
      res.status(500).json({ error: 'Gagal menghapus data RSVP.' });
    }
  });

  // =========================================================================
  // ADMIN DASHBOARD ENDPOINTS (/api/admin/*)
  // =========================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await ensureSeeded();
      const [clientsCount] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(*) filter (where ${profiles.isActive} = true)::int`,
        })
        .from(profiles)
        .where(eq(profiles.role, 'client'));

      const [invCount] = await db
        .select({
          total: sql<number>`count(*)::int`,
          published: sql<number>`count(*) filter (where ${invitations.status} = 'published')::int`,
          draft: sql<number>`count(*) filter (where ${invitations.status} = 'draft')::int`,
        })
        .from(invitations);

      const [guestCount] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(guests);

      const [rsvpCount] = await db
        .select({
          total: sql<number>`count(*)::int`,
          attending: sql<number>`coalesce(sum(${rsvps.guestCount}) filter (where ${rsvps.attendance} = 'hadir'), 0)::int`,
        })
        .from(rsvps);

      // Monthly registrations (last 6 months)
      const recentClients = await db
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          email: profiles.email,
          planName: profiles.planName,
          isActive: profiles.isActive,
          createdAt: profiles.createdAt,
        })
        .from(profiles)
        .where(eq(profiles.role, 'client'))
        .orderBy(desc(profiles.createdAt))
        .limit(8);

      const allClientDates = await db
        .select({ createdAt: profiles.createdAt })
        .from(profiles)
        .where(eq(profiles.role, 'client'));

      const now = new Date();
      const months: { key: string; label: string; count: number }[] = [];
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        months.push({ key, label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, count: 0 });
      }
      for (const row of allClientDates) {
        const d = new Date(row.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const bucket = months.find((m) => m.key === key);
        if (bucket) bucket.count += 1;
      }

      res.json({
        stats: {
          activeClients: clientsCount?.active ?? 0,
          totalClients: clientsCount?.total ?? 0,
          publishedInvitations: invCount?.published ?? 0,
          totalInvitations: invCount?.total ?? 0,
          totalGuests: guestCount?.total ?? 0,
          totalRsvps: rsvpCount?.total ?? 0,
          totalAttendingGuests: rsvpCount?.attending ?? 0,
        },
        registrationChart: months,
        recentClients,
      });
    } catch (error) {
      console.error('GET /api/admin/overview error:', error);
      res.status(500).json({ error: 'Gagal memuat ringkasan admin.' });
    }
  });

  // Admin: Clients Management
  app.get('/api/admin/clients', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await ensureSeeded();
      const clientRows = await db
        .select({
          id: profiles.id,
          email: profiles.email,
          fullName: profiles.fullName,
          phone: profiles.phone,
          role: profiles.role,
          planName: profiles.planName,
          isActive: profiles.isActive,
          createdAt: profiles.createdAt,
        })
        .from(profiles)
        .where(eq(profiles.role, 'client'))
        .orderBy(desc(profiles.createdAt));

      const allInvs = await db
        .select({
          id: invitations.id,
          userId: invitations.userId,
          slug: invitations.slug,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
          themeId: invitations.themeId,
        })
        .from(invitations);

      const invByUser = new Map<string, typeof allInvs[number]>();
      for (const inv of allInvs) {
        if (!invByUser.has(inv.userId)) invByUser.set(inv.userId, inv);
      }

      const enriched = clientRows.map((c) => ({
        ...c,
        invitation: invByUser.get(c.id) ?? null,
      }));

      res.json({ clients: enriched });
    } catch (error) {
      console.error('GET /api/admin/clients error:', error);
      res.status(500).json({ error: 'Gagal memuat daftar client.' });
    }
  });

  app.post('/api/admin/clients', requireAuth, requireAdmin, async (req, res) => {
    try {
      await ensureSeeded();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
      const phone = String(req.body?.phone || '').replace(/[^0-9+]/g, '').slice(0, 24);
      const planName = normalizePlanName(req.body?.planName || 'Gold');
      const themeId = typeof req.body?.themeId === 'string' && req.body.themeId ? req.body.themeId : null;
      const rawSlug = String(req.body?.slug || '');
      const groomNick = String(req.body?.groomName || '').trim() || fullName.split('&')[0]?.trim() || 'Raka';
      const brideNick = String(req.body?.brideName || '').trim() || fullName.split('&')[1]?.trim() || 'Nadia';

      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Alamat email tidak valid.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Kata sandi awal minimal 6 karakter.' });
        return;
      }
      if (!fullName) {
        res.status(400).json({ error: 'Nama lengkap client wajib diisi.' });
        return;
      }

      const existingEmail = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.email, email))
        .limit(1);
      if (existingEmail.length > 0) {
        res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
        return;
      }

      const rawDesiredSlug = sanitizeSlug(rawSlug || `${groomNick}-${brideNick}`);
      const safeDesiredSlug = rawDesiredSlug.startsWith('demo-')
        ? `undangan-${rawDesiredSlug.slice(5)}`
        : rawDesiredSlug;
      let finalSlug = isValidSlug(safeDesiredSlug)
        ? safeDesiredSlug
        : `undangan-${Date.now().toString().slice(-5)}`;
      const slugExists = await db
        .select({ id: invitations.id })
        .from(invitations)
        .where(eq(invitations.slug, finalSlug))
        .limit(1);
      if (slugExists.length > 0) {
        finalSlug = `${finalSlug}-${Math.floor(100 + Math.random() * 900)}`;
      }

      const [client] = await db
        .insert(profiles)
        .values({
          email,
          passwordHash: hashPassword(password),
          fullName,
          phone,
          role: 'client',
          planName,
          isActive: true,
        })
        .returning({
          id: profiles.id,
          email: profiles.email,
          fullName: profiles.fullName,
          phone: profiles.phone,
          role: profiles.role,
          planName: profiles.planName,
          isActive: profiles.isActive,
          createdAt: profiles.createdAt,
        });

      const resolvedThemeId =
        themeId ||
        (await db.select({ id: themes.id }).from(themes).where(eq(themes.isActive, true)).limit(1))[0]?.id ||
        null;

      const defaults = createDefaultInvitationContent(groomNick, brideNick);
      const expiresAt = new Date();
      expiresAt.setFullYear(expiresAt.getFullYear() + 1);

      const [inv] = await db
        .insert(invitations)
        .values({
          userId: client.id,
          themeId: resolvedThemeId,
          slug: finalSlug,
          status: 'draft',
          expiresAt,
          coverImageUrl: EDITORIAL_ASSETS.heroCouple,
          coupleData: defaults.coupleData,
          eventsData: defaults.eventsData,
          loveStory: defaults.loveStory,
          giftsData: defaults.giftsData,
          musicUrl: 'preset:melodi-pagi',
          musicTitle: 'Melodi Pagi — Akustik Harpa',
          whatsappTemplate: DEFAULT_WHATSAPP_TEMPLATE,
          sectionConfig: DEFAULT_SECTION_CONFIG,
        })
        .returning();

      res.status(201).json({
        client: {
          ...client,
          invitation: {
            id: inv.id,
            slug: inv.slug,
            status: inv.status,
            expiresAt: inv.expiresAt,
            themeId: inv.themeId,
          },
        },
      });
    } catch (error) {
      console.error('POST /api/admin/clients error:', error);
      res.status(500).json({ error: 'Gagal membuat akun client baru.' });
    }
  });

  app.patch('/api/admin/clients/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = String(req.params.id || '');
      const updates: Partial<typeof profiles.$inferInsert> = {};
      if (typeof req.body?.isActive === 'boolean') updates.isActive = req.body.isActive;
      if (typeof req.body?.fullName === 'string' && req.body.fullName.trim()) {
        updates.fullName = req.body.fullName.trim().slice(0, 100);
      }
      if (typeof req.body?.phone === 'string') {
        updates.phone = req.body.phone.replace(/[^0-9+]/g, '').slice(0, 24);
      }
      if (typeof req.body?.planName === 'string' && req.body.planName.trim()) {
        updates.planName = normalizePlanName(req.body.planName);
      }
      if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
        if (req.body.newPassword.length < 6) {
          res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
          return;
        }
        updates.passwordHash = hashPassword(req.body.newPassword);
      }

      const [updated] = await db
        .update(profiles)
        .set(updates)
        .where(and(eq(profiles.id, id), eq(profiles.role, 'client')))
        .returning({
          id: profiles.id,
          email: profiles.email,
          fullName: profiles.fullName,
          phone: profiles.phone,
          planName: profiles.planName,
          isActive: profiles.isActive,
        });

      if (!updated) {
        res.status(404).json({ error: 'Client tidak ditemukan.' });
        return;
      }

      res.json({ client: updated });
    } catch (error) {
      console.error('PATCH /api/admin/clients/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui akun client.' });
    }
  });

  app.delete('/api/admin/clients/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = String(req.params.id || '');
      await db
        .delete(profiles)
        .where(and(eq(profiles.id, id), eq(profiles.role, 'client')));
      res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/admin/clients/:id error:', error);
      res.status(500).json({ error: 'Gagal menghapus akun client.' });
    }
  });

  // Admin: Invitations Management
  app.get('/api/admin/invitations', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await ensureSeeded();
      const rows = await db
        .select({
          id: invitations.id,
          slug: invitations.slug,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
          themeId: invitations.themeId,
          coupleData: invitations.coupleData,
          createdAt: invitations.createdAt,
          updatedAt: invitations.updatedAt,
          ownerId: profiles.id,
          ownerName: profiles.fullName,
          ownerEmail: profiles.email,
          ownerPlan: profiles.planName,
          themeName: themes.name,
        })
        .from(invitations)
        .innerJoin(profiles, eq(invitations.userId, profiles.id))
        .leftJoin(themes, eq(invitations.themeId, themes.id))
        .orderBy(desc(invitations.createdAt));

      res.json({ invitations: rows });
    } catch (error) {
      console.error('GET /api/admin/invitations error:', error);
      res.status(500).json({ error: 'Gagal memuat daftar undangan.' });
    }
  });

  app.patch('/api/admin/invitations/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = String(req.params.id || '');
      const updates: Partial<typeof invitations.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (
        typeof req.body?.status === 'string' &&
        ['draft', 'published', 'expired', 'suspended'].includes(req.body.status)
      ) {
        updates.status = req.body.status;
      }
      if (req.body?.expiresAt !== undefined) {
        updates.expiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : null;
      }
      if (typeof req.body?.themeId === 'string' && /^[0-9a-f-]{36}$/i.test(req.body.themeId)) {
        const themeExists = await db
          .select({ id: themes.id })
          .from(themes)
          .where(eq(themes.id, req.body.themeId))
          .limit(1);
        if (themeExists.length === 0) {
          res.status(400).json({ error: 'Tema desain tidak ditemukan.' });
          return;
        }
        updates.themeId = req.body.themeId;
      }

      const [updated] = await db
        .update(invitations)
        .set(updates)
        .where(eq(invitations.id, id))
        .returning();

      res.json({ invitation: updated });
    } catch (error) {
      console.error('PATCH /api/admin/invitations/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui status undangan.' });
    }
  });

  // Admin: Themes Management (Direct ZIP upload + auto-extract fields into template_fields)
  app.get('/api/admin/themes', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await ensureSeeded();
      await ensureThemeFilesTable();
      await ensureTemplateTables();
      const rows = await db.select().from(themes).orderBy(asc(themes.sortOrder), asc(themes.createdAt));

      const fileCounts = await db
        .select({
          themeId: themeFiles.themeId,
          count: sql<number>`count(*)::int`,
        })
        .from(themeFiles)
        .groupBy(themeFiles.themeId);
      const countMap = new Map(fileCounts.map((r) => [r.themeId, r.count]));

      const fieldCounts = await db
        .select({
          themeId: templateFields.themeId,
          count: sql<number>`count(*)::int`,
        })
        .from(templateFields)
        .groupBy(templateFields.themeId);
      const fieldCountMap = new Map(fieldCounts.map((r) => [r.themeId, r.count]));

      const showcaseOwnerId = await ensureShowcaseProfileId();
      const showcaseProfiles = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(inArray(profiles.email, ['showcase@jigsatech.id', 'showcase@seremoni.id']));
      const showcaseUserIds = new Set(showcaseProfiles.map((p) => p.id));
      showcaseUserIds.add(showcaseOwnerId);

      const showcaseInvs = await db
        .select({
          themeId: invitations.themeId,
          slug: invitations.slug,
          userId: invitations.userId,
        })
        .from(invitations)
        .where(
          and(
            eq(invitations.status, 'published'),
            inArray(invitations.userId, Array.from(showcaseUserIds)),
          ),
        );
      const previewMap = new Map<string, string>();
      // Strictly use dedicated showcase demo invitations — NEVER fall back to real client invitations.
      for (const inv of showcaseInvs) {
        if (inv.themeId && !previewMap.has(inv.themeId)) {
          previewMap.set(inv.themeId, inv.slug);
        }
      }

      const enrichedRows = await Promise.all(
        rows.map(async (t) => {
          let previewSlug = previewMap.get(t.id);
          if (!previewSlug) {
            previewSlug = await ensureDemoInvitationForTheme(
              t.id,
              t.slug,
              t.thumbnailUrl,
              showcaseOwnerId,
            );
          }
          return {
            ...t,
            fileCount: countMap.get(t.id) ?? 0,
            templateFieldsCount: fieldCountMap.get(t.id) ?? 0,
            previewSlug,
          };
        }),
      );

      res.json({
        themes: enrichedRows,
      });
    } catch (error) {
      console.error('GET /api/admin/themes error:', error);
      res.status(500).json({ error: 'Gagal memuat daftar tema.' });
    }
  });

  app.post('/api/admin/themes', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      await ensureThemeFilesTable();
      await ensureTemplateTables();
      const name = String(req.body?.name || '').trim().slice(0, 80);
      const baseSlug = sanitizeSlug(String(req.body?.slug || name));
      const category = String(req.body?.category || 'Custom ZIP').trim().slice(0, 40) || 'Custom ZIP';
      const description = String(req.body?.description || '').trim().slice(0, 280);
      const requestedThumbnail = String(req.body?.thumbnailUrl || '').trim();
      const defaultFont = String(req.body?.defaultFont || 'Cormorant Garamond').trim();
      const defaultColors = req.body?.defaultColors || {
        bg: '#FAF8F5',
        surface: '#F2EDE4',
        text: '#1C1917',
        accent: '#8C6A4A',
      };
      const zipBase64 = typeof req.body?.zipBase64 === 'string' ? req.body.zipBase64.trim() : '';

      if (!name || !baseSlug) {
        res.status(400).json({ error: 'Nama tema wajib diisi.' });
        return;
      }

      if (!zipBase64) {
        res.status(400).json({ error: 'Wajib mengunggah file .zip template tema.' });
        return;
      }

      let extractedFiles: ExtractedTemplateFile[];
      let detectedThumbnailPath: string | null = null;
      try {
        const extracted = extractTemplateZip(zipBase64);
        extractedFiles = extracted.files;
        detectedThumbnailPath = extracted.detectedThumbnailPath;
      } catch (zipErr) {
        res.status(400).json({
          error: zipErr instanceof Error ? zipErr.message : 'File ZIP tidak valid.',
        });
        return;
      }

      let finalSlug = baseSlug;
      const slugExists = await db
        .select({ id: themes.id })
        .from(themes)
        .where(eq(themes.slug, finalSlug))
        .limit(1);
      if (slugExists.length > 0) {
        finalSlug = `${finalSlug.slice(0, 56)}-${Math.floor(100 + Math.random() * 900)}`;
      }

      const autoThumb = detectedThumbnailPath
        ? `/uploaded-templates/${finalSlug}/${detectedThumbnailPath}`
        : '';
      const thumbnailUrl = requestedThumbnail || autoThumb || EDITORIAL_ASSETS.themeIvory;

      if (!isSafeMediaOrHttpUrl(thumbnailUrl)) {
        res.status(400).json({ error: 'URL thumbnail tidak valid.' });
        return;
      }

      const componentKey = `custom:${finalSlug}`;

      const sortOrder = Number(req.body?.sortOrder || 0);
      const [created] = await db
        .insert(themes)
        .values({
          name,
          slug: finalSlug,
          category,
          description,
          thumbnailUrl,
          componentKey,
          defaultColors,
          defaultFont,
          sortOrder,
          isActive: true,
        })
        .returning();

      // Insert extracted ZIP files in chunks to avoid oversized parameter lists
      const chunkSize = 25;
      for (let i = 0; i < extractedFiles.length; i += chunkSize) {
        const chunk = extractedFiles.slice(i, i + chunkSize).map((f) => ({
          themeId: created.id,
          filePath: f.filePath,
          mimeType: f.mimeType,
          contentBase64: f.contentBase64,
          sizeBytes: f.sizeBytes,
        }));
        await db.insert(themeFiles).values(chunk);
      }

      const indexFile =
        extractedFiles.find((f) => f.filePath === 'index.html') ||
        extractedFiles.find((f) => f.filePath.toLowerCase() === 'index.html');
      const indexHtml = indexFile
        ? Buffer.from(indexFile.contentBase64, 'base64').toString('utf8')
        : '';
      const indexedFields = await seedTemplateFieldsForTheme(created, indexHtml);

      const previewSlug = await ensureDemoInvitationForTheme(
        created.id,
        created.slug,
        created.thumbnailUrl,
        req.profile!.id,
      );

      res.status(201).json({
        theme: {
          ...created,
          fileCount: extractedFiles.length,
          templateFieldsCount: indexedFields.length,
          previewSlug,
        },
      });
    } catch (error) {
      console.error('POST /api/admin/themes error:', error);
      res.status(500).json({ error: 'Gagal menambahkan tema baru.' });
    }
  });

  app.put('/api/admin/themes/reorder', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      await ensureThemesEditableColumn();
      const orderedIds = Array.isArray(req.body?.orderedIds)
        ? req.body.orderedIds
            .map((id: unknown) => String(id || '').trim())
            .filter((id: string) => /^[0-9a-f-]{36}$/i.test(id))
        : [];

      if (orderedIds.length === 0) {
        res.status(400).json({ error: 'Daftar urutan tema tidak valid.' });
        return;
      }

      await db.transaction(async (tx) => {
        for (let idx = 0; idx < orderedIds.length; idx++) {
          await tx
            .update(themes)
            .set({ sortOrder: idx + 1 })
            .where(eq(themes.id, orderedIds[idx]));
        }
      });

      res.json({ ok: true, count: orderedIds.length });
    } catch (err) {
      console.error('PUT /api/admin/themes/reorder error:', err);
      res.status(500).json({ error: 'Gagal menyimpan urutan posisi tema.' });
    }
  });

  app.patch('/api/admin/themes/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureThemeFilesTable();
      await ensureTemplateTables();
      const id = String(req.params.id || '');
      const existingRows = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (existingRows.length === 0) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }
      const existingTheme = existingRows[0];

      const updates: Partial<typeof themes.$inferInsert> = {};
      if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        updates.name = req.body.name.trim().slice(0, 80);
      }
      if (typeof req.body?.category === 'string') {
        updates.category = req.body.category.trim().slice(0, 40);
      }
      if (typeof req.body?.description === 'string') {
        updates.description = req.body.description.trim().slice(0, 280);
      }
      const requestedThumbRaw =
        typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl.trim() : undefined;
      if (requestedThumbRaw && isSafeMediaOrHttpUrl(requestedThumbRaw)) {
        updates.thumbnailUrl = requestedThumbRaw;
      }
      if (typeof req.body?.defaultFont === 'string') {
        updates.defaultFont = req.body.defaultFont;
      }
      if (req.body?.defaultColors && typeof req.body.defaultColors === 'object') {
        updates.defaultColors = req.body.defaultColors;
      }
      if (req.body?.sortOrder !== undefined) {
        updates.sortOrder = Number(req.body.sortOrder) || 0;
      }
      if (typeof req.body?.isActive === 'boolean') {
        updates.isActive = req.body.isActive;
      }
      if (req.body?.editableConfig !== undefined) {
        const sanitizedCfg = sanitizeEditableConfig(req.body.editableConfig);
        if (sanitizedCfg) {
          updates.editableConfig = sanitizedCfg;
        }
      }
      if (
        req.body?.slotMappings &&
        typeof req.body.slotMappings === 'object' &&
        !Array.isArray(req.body.slotMappings)
      ) {
        const cleanMappings = sanitizeSlotMappings(req.body.slotMappings);
        const baseCfg =
          (updates.editableConfig as Record<string, unknown> | undefined) ||
          (existingTheme.editableConfig as Record<string, unknown> | null) ||
          {};
        updates.editableConfig = {
          verified: Boolean(baseCfg.verified ?? true),
          verifiedAt:
            typeof baseCfg.verifiedAt === 'string'
              ? baseCfg.verifiedAt
              : new Date().toISOString(),
          fields: Array.isArray(baseCfg.fields) ? baseCfg.fields : [],
          slotMappings: cleanMappings,
        };
      }

      let replacedFileCount: number | undefined;
      const zipBase64 = typeof req.body?.zipBase64 === 'string' ? req.body.zipBase64.trim() : '';

      let replacementFiles: ExtractedTemplateFile[] | null = null;
      let replacementDetectedThumb: string | null = null;

      if (zipBase64) {
        try {
          const extracted = extractTemplateZip(zipBase64);
          replacementFiles = extracted.files;
          replacementDetectedThumb = extracted.detectedThumbnailPath;
        } catch (zipErr) {
          res.status(400).json({
            error: zipErr instanceof Error ? zipErr.message : 'File ZIP tidak valid.',
          });
          return;
        }
      }

      if (replacementFiles) {
        await db.delete(themeFiles).where(eq(themeFiles.themeId, id));
        const chunkSize = 25;
        for (let i = 0; i < replacementFiles.length; i += chunkSize) {
          const chunk = replacementFiles.slice(i, i + chunkSize).map((f) => ({
            themeId: id,
            filePath: f.filePath,
            mimeType: f.mimeType,
            contentBase64: f.contentBase64,
            sizeBytes: f.sizeBytes,
          }));
          await db.insert(themeFiles).values(chunk);
        }
        updates.componentKey = `custom:${existingTheme.slug}`;
        replacedFileCount = replacementFiles.length;

        const hasExplicitCustomThumb =
          Boolean(requestedThumbRaw) && requestedThumbRaw !== EDITORIAL_ASSETS.themeIvory;
        if (!hasExplicitCustomThumb) {
          updates.thumbnailUrl = replacementDetectedThumb
            ? `/uploaded-templates/${existingTheme.slug}/${replacementDetectedThumb}`
            : EDITORIAL_ASSETS.themeIvory;
        }
      } else if (requestedThumbRaw === '') {
        updates.thumbnailUrl = EDITORIAL_ASSETS.themeIvory;
      }

      const [updated] = await db
        .update(themes)
        .set(updates)
        .where(eq(themes.id, id))
        .returning();

      let previewSlug: string | undefined;
      let templateFieldsCount: number | undefined;
      if (replacementFiles) {
        const indexFile =
          replacementFiles.find((f) => f.filePath === 'index.html') ||
          replacementFiles.find((f) => f.filePath.toLowerCase() === 'index.html');
        const indexHtml = indexFile
          ? Buffer.from(indexFile.contentBase64, 'base64').toString('utf8')
          : '';
        await db.delete(templateFields).where(eq(templateFields.themeId, id));
        const indexedFields = await seedTemplateFieldsForTheme(updated, indexHtml);
        templateFieldsCount = indexedFields.length;

        previewSlug = await ensureDemoInvitationForTheme(
          updated.id,
          updated.slug,
          updated.thumbnailUrl,
          req.profile!.id,
        );
      }

      res.json({
        theme: {
          ...updated,
          ...(replacedFileCount !== undefined ? { fileCount: replacedFileCount } : {}),
          ...(templateFieldsCount !== undefined ? { templateFieldsCount } : {}),
          ...(previewSlug ? { previewSlug } : {}),
        },
      });
    } catch (error) {
      console.error('PATCH /api/admin/themes/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui tema.' });
    }
  });

  const isEditableTextMime = (mime: string): boolean => {
    const m = String(mime || '').toLowerCase();
    return (
      m.startsWith('text/') ||
      m.includes('javascript') ||
      m.includes('json') ||
      m === 'image/svg+xml'
    );
  };

  async function resolveThemeDemoInvitation(themeRow: typeof themes.$inferSelect, fallbackUserId: string) {
    const demoSlug = await ensureDemoInvitationForTheme(
      themeRow.id,
      themeRow.slug,
      themeRow.thumbnailUrl,
      fallbackUserId,
    );
    const [invRow] = await db
      .select()
      .from(invitations)
      .where(eq(invitations.slug, demoSlug))
      .limit(1);
    return invRow || null;
  }

  app.get('/api/admin/themes/:id/content', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      await ensureThemeFilesTable();
      await ensureTemplateTables();
      const id = String(req.params.id || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        res.status(400).json({ error: 'ID tema tidak valid.' });
        return;
      }

      const [themeRow] = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (!themeRow) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }

      const demoInvRaw = await resolveThemeDemoInvitation(themeRow, req.profile!.id);
      if (!demoInvRaw) {
        res.status(500).json({ error: 'Gagal menyiapkan data isi template.' });
        return;
      }

      const demoInv = await mergePerThemeFieldValues(demoInvRaw, themeRow.id);
      const gallery = await db
        .select()
        .from(galleryImages)
        .where(eq(galleryImages.invitationId, demoInv.id))
        .orderBy(asc(galleryImages.sortOrder), asc(galleryImages.createdAt));

      const fields = await getTemplateFieldsForTheme(themeRow);

      let editableFiles: Array<{ filePath: string; mimeType: string; sizeBytes: number }> = [];
      if (themeRow.componentKey.startsWith('custom:')) {
        const files = await db
          .select({
            filePath: themeFiles.filePath,
            mimeType: themeFiles.mimeType,
            sizeBytes: themeFiles.sizeBytes,
          })
          .from(themeFiles)
          .where(eq(themeFiles.themeId, themeRow.id))
          .orderBy(asc(themeFiles.filePath));
        editableFiles = files.filter((f) => isEditableTextMime(f.mimeType));
      }

      res.json({
        theme: themeRow,
        invitation: demoInv,
        gallery,
        templateFields: fields,
        editableFiles,
      });
    } catch (error) {
      console.error('GET /api/admin/themes/:id/content error:', error);
      res.status(500).json({ error: 'Gagal memuat isi template.' });
    }
  });

  app.put('/api/admin/themes/:id/content', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      await ensureTemplateTables();
      const id = String(req.params.id || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        res.status(400).json({ error: 'ID tema tidak valid.' });
        return;
      }

      const [themeRow] = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (!themeRow) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }

      const demoInv = await resolveThemeDemoInvitation(themeRow, req.profile!.id);
      if (!demoInv) {
        res.status(500).json({ error: 'Gagal menemukan data demo template.' });
        return;
      }

      const body = req.body ?? {};
      const updates: Partial<typeof invitations.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (typeof body.coverImageUrl === 'string' && isSafeMediaOrHttpUrl(body.coverImageUrl)) {
        updates.coverImageUrl = body.coverImageUrl.trim();
      }

      if (body.coupleData && typeof body.coupleData === 'object' && !Array.isArray(body.coupleData)) {
        const cd = structuredClone(body.coupleData);
        if (cd.groom?.photoUrl && !isSafeMediaOrHttpUrl(cd.groom.photoUrl)) cd.groom.photoUrl = '';
        if (cd.bride?.photoUrl && !isSafeMediaOrHttpUrl(cd.bride.photoUrl)) cd.bride.photoUrl = '';
        if (cd.liveStreamUrl && !isSafeMediaOrHttpUrl(cd.liveStreamUrl)) cd.liveStreamUrl = '';
        if (cd.igFilterUrl && !isSafeMediaOrHttpUrl(cd.igFilterUrl)) cd.igFilterUrl = '';
        if (cd.closingPhotoUrl && !isSafeMediaOrHttpUrl(cd.closingPhotoUrl)) cd.closingPhotoUrl = '';
        if (cd.liveStreamPhotoUrl && !isSafeMediaOrHttpUrl(cd.liveStreamPhotoUrl)) {
          cd.liveStreamPhotoUrl = '';
        }
        if (cd.igFilterPhotoUrl && !isSafeMediaOrHttpUrl(cd.igFilterPhotoUrl)) {
          cd.igFilterPhotoUrl = '';
        }
        if (cd.customImages && typeof cd.customImages === 'object' && !Array.isArray(cd.customImages)) {
          const cleanImgs: Record<string, string> = {};
          for (const [k, v] of Object.entries(cd.customImages as Record<string, unknown>)) {
            if (/^[a-zA-Z0-9_.:-]{1,120}$/.test(k) && typeof v === 'string' && isSafeMediaOrHttpUrl(v)) {
              cleanImgs[k] = v.trim();
            }
          }
          cd.customImages = cleanImgs;
        }
        if (cd.customTexts && typeof cd.customTexts === 'object' && !Array.isArray(cd.customTexts)) {
          const cleanTexts: Record<string, string> = {};
          for (const [k, v] of Object.entries(cd.customTexts as Record<string, unknown>)) {
            if (/^[a-zA-Z0-9_.:-]{1,120}$/.test(k) && typeof v === 'string') {
              cleanTexts[k] = v.slice(0, 2000);
            }
          }
          cd.customTexts = cleanTexts;
        }
        updates.coupleData = cd;
      }

      if (Array.isArray(body.eventsData)) {
        updates.eventsData = body.eventsData.slice(0, 12).map((evt: Record<string, unknown>) => ({
          ...evt,
          mapsUrl:
            typeof evt?.mapsUrl === 'string' && isSafeMediaOrHttpUrl(evt.mapsUrl)
              ? evt.mapsUrl.trim()
              : '',
        }));
      }

      if (Array.isArray(body.loveStory)) {
        updates.loveStory = body.loveStory.slice(0, 20).map((item: Record<string, unknown>) => ({
          ...item,
          photoUrl:
            typeof item?.photoUrl === 'string' && isSafeMediaOrHttpUrl(item.photoUrl)
              ? item.photoUrl.trim()
              : '',
        }));
      }

      if (body.giftsData && typeof body.giftsData === 'object' && !Array.isArray(body.giftsData)) {
        const gd = structuredClone(body.giftsData);
        if (gd.qrisUrl && !isSafeMediaOrHttpUrl(gd.qrisUrl)) gd.qrisUrl = '';
        updates.giftsData = gd;
      }

      if (typeof body.musicUrl === 'string' && isSafeMediaOrHttpUrl(body.musicUrl)) {
        updates.musicUrl = body.musicUrl.trim();
      }
      if (typeof body.musicTitle === 'string') {
        updates.musicTitle = body.musicTitle.slice(0, 120);
      }
      if (body.sectionConfig && typeof body.sectionConfig === 'object' && !Array.isArray(body.sectionConfig)) {
        updates.sectionConfig = {
          showCouple: Boolean(body.sectionConfig.showCouple),
          showEvents: Boolean(body.sectionConfig.showEvents),
          showCountdown: Boolean(body.sectionConfig.showCountdown),
          showLoveStory: Boolean(body.sectionConfig.showLoveStory),
          showGallery: Boolean(body.sectionConfig.showGallery),
          showGifts: Boolean(body.sectionConfig.showGifts),
          showRsvp: Boolean(body.sectionConfig.showRsvp),
          showMusic: Boolean(body.sectionConfig.showMusic),
        };
      }

      const [updatedInv] = await db
        .update(invitations)
        .set(updates)
        .where(eq(invitations.id, demoInv.id))
        .returning();

      if (updates.coupleData) {
        await persistInvitationFieldValuesFromCoupleData(
          demoInv.id,
          themeRow.id,
          updates.coupleData as unknown as Record<string, unknown>,
        );
      }

      const merged = await mergePerThemeFieldValues(updatedInv, themeRow.id);
      res.json({ invitation: merged });
    } catch (error) {
      console.error('PUT /api/admin/themes/:id/content error:', error);
      res.status(500).json({ error: 'Gagal menyimpan isi template.' });
    }
  });

  app.put('/api/admin/themes/:id/fields', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      await ensureThemesEditableColumn();
      await ensureTemplateTables();

      const id = String(req.params.id || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        res.status(400).json({ error: 'ID tema tidak valid.' });
        return;
      }

      const [themeRow] = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (!themeRow) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }

      const body = req.body ?? {};
      const isCustomZip = themeRow.componentKey.startsWith('custom:');
      let updatedThemeRow = themeRow;

      if (Array.isArray(body.fields)) {
        const rawFields = body.fields.slice(0, 300);
        const normalized: Array<{
          fieldKey: string;
          fieldType: 'text' | 'image';
          label: string;
          sectionName: string;
          defaultValue: string;
          sortOrder: number;
        }> = [];
        const seenKeys = new Set<string>();

        rawFields.forEach((raw: Record<string, unknown>, idx: number) => {
          const rawKey = String(raw?.fieldKey || raw?.path || '').trim();
          if (!rawKey || rawKey.length > 160) return;

          const isCustomText = rawKey.startsWith('coupleData.customTexts.');
          const isCustomImage = rawKey.startsWith('coupleData.customImages.');
          let fieldKey = rawKey;

          if (isCustomText) {
            const slotKey = rawKey.slice('coupleData.customTexts.'.length);
            if (!/^[a-zA-Z0-9_.:-]{1,120}$/.test(slotKey)) return;
          } else if (isCustomImage) {
            const slotKey = rawKey.slice('coupleData.customImages.'.length);
            if (!/^[a-zA-Z0-9_.:-]{1,120}$/.test(slotKey)) return;
          } else {
            fieldKey = canonicalizeEditablePath(rawKey);
            if (!/^[a-zA-Z0-9_.:-]{1,120}$/.test(fieldKey)) return;
          }

          if (seenKeys.has(fieldKey)) return;

          const rawType = String(raw?.fieldType || raw?.kind || 'text').toLowerCase();
          const fieldType: 'text' | 'image' =
            isCustomImage || rawType === 'image' ? 'image' : 'text';
          const label = String(raw?.label || fieldKey).trim().slice(0, 140) || fieldKey;
          const sectionName = String(raw?.sectionName || raw?.section || 'Umum').trim().slice(0, 80) || 'Umum';
          const rawDefault = String(
            raw?.defaultValue ?? raw?.sampleText ?? raw?.sampleImageUrl ?? '',
          ).trim();
          const defaultValue =
            fieldType === 'image'
              ? isSafeMediaOrHttpUrl(rawDefault)
                ? rawDefault.slice(0, 1000)
                : ''
              : rawDefault.slice(0, 1500);

          if (
            (isCustomText || isCustomImage) &&
            !isMeaningfulCustomTemplateField({
              fieldKey,
              fieldType,
              label,
              sectionName,
              defaultValue,
              allowDateOrCoupleName: isCustomZip,
            })
          ) {
            return;
          }

          seenKeys.add(fieldKey);
          normalized.push({
            fieldKey,
            fieldType,
            label,
            sectionName,
            defaultValue,
            sortOrder: idx,
          });
        });

        if (normalized.length > 0) {
          await upsertTemplateFields(themeRow.id, normalized, {
            replace: body.replace !== false,
          });
        }
      }

      if (
        body.slotMappings &&
        typeof body.slotMappings === 'object' &&
        !Array.isArray(body.slotMappings)
      ) {
        const cleanMappings = sanitizeSlotMappings(body.slotMappings);
        const existingCfg =
          (themeRow.editableConfig as Record<string, unknown> | null) || {};
        const nextEditableConfig = {
          verified: true,
          verifiedAt: new Date().toISOString(),
          fields: Array.isArray(existingCfg.fields) ? existingCfg.fields : [],
          slotMappings: cleanMappings,
        };
        const [savedTheme] = await db
          .update(themes)
          .set({ editableConfig: nextEditableConfig })
          .where(eq(themes.id, themeRow.id))
          .returning();
        if (savedTheme) {
          updatedThemeRow = savedTheme;
        }
      }

      const freshFields = await getTemplateFieldsForTheme(updatedThemeRow);
      res.json({
        templateFields: freshFields,
        editableConfig: updatedThemeRow.editableConfig || null,
        theme: updatedThemeRow,
      });
    } catch (error) {
      console.error('PUT /api/admin/themes/:id/fields error:', error);
      res.status(500).json({ error: 'Gagal menyinkronkan kolom template.' });
    }
  });

  app.post('/api/admin/themes/:id/gallery', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        res.status(400).json({ error: 'ID tema tidak valid.' });
        return;
      }
      const imageUrl = String(req.body?.imageUrl || '').trim();
      const caption = String(req.body?.caption || '').trim().slice(0, 160);
      if (!imageUrl || !isSafeMediaOrHttpUrl(imageUrl)) {
        res.status(400).json({ error: 'URL foto tidak valid.' });
        return;
      }

      const [themeRow] = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (!themeRow) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }
      const demoInv = await resolveThemeDemoInvitation(themeRow, req.profile!.id);
      if (!demoInv) {
        res.status(500).json({ error: 'Gagal menyiapkan data galeri tema.' });
        return;
      }

      const existing = await db
        .select({ id: galleryImages.id })
        .from(galleryImages)
        .where(eq(galleryImages.invitationId, demoInv.id));

      const [created] = await db
        .insert(galleryImages)
        .values({
          invitationId: demoInv.id,
          imageUrl,
          caption,
          sortOrder: existing.length + 1,
        })
        .returning();

      res.status(201).json({ image: created });
    } catch (error) {
      console.error('POST /api/admin/themes/:id/gallery error:', error);
      res.status(500).json({ error: 'Gagal menambahkan foto galeri.' });
    }
  });

  app.delete(
    '/api/admin/themes/:id/gallery/:imageId',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const id = String(req.params.id || '').trim();
        const imageId = String(req.params.imageId || '').trim();
        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRe.test(id) || !uuidRe.test(imageId)) {
          res.status(400).json({ error: 'ID tidak valid.' });
          return;
        }
        const [themeRow] = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
        if (!themeRow) {
          res.status(404).json({ error: 'Tema tidak ditemukan.' });
          return;
        }
        const demoInv = await resolveThemeDemoInvitation(themeRow, req.profile!.id);
        if (!demoInv) {
          res.status(404).json({ error: 'Data demo tema tidak ditemukan.' });
          return;
        }
        await db
          .delete(galleryImages)
          .where(and(eq(galleryImages.id, imageId), eq(galleryImages.invitationId, demoInv.id)));
        res.json({ ok: true });
      } catch (error) {
        console.error('DELETE /api/admin/themes/:id/gallery/:imageId error:', error);
        res.status(500).json({ error: 'Gagal menghapus foto galeri.' });
      }
    },
  );

  app.get('/api/admin/themes/:id/files/read', requireAuth, requireAdmin, async (req, res) => {
    try {
      await ensureThemeFilesTable();
      const id = String(req.params.id || '').trim();
      const filePath = String(req.query.path || '').trim();
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
        !filePath ||
        filePath.includes('..') ||
        filePath.includes('\0') ||
        filePath.startsWith('/')
      ) {
        res.status(400).json({ error: 'Parameter berkas tidak valid.' });
        return;
      }

      const [fileRow] = await db
        .select()
        .from(themeFiles)
        .where(and(eq(themeFiles.themeId, id), eq(themeFiles.filePath, filePath)))
        .limit(1);
      if (!fileRow) {
        res.status(404).json({ error: 'Berkas template tidak ditemukan.' });
        return;
      }
      if (!isEditableTextMime(fileRow.mimeType)) {
        res.status(400).json({ error: 'Hanya berkas teks/kode yang dapat diedit di sini.' });
        return;
      }

      const content = Buffer.from(fileRow.contentBase64, 'base64').toString('utf8');
      res.json({
        filePath: fileRow.filePath,
        mimeType: fileRow.mimeType,
        sizeBytes: fileRow.sizeBytes,
        content,
      });
    } catch (error) {
      console.error('GET /api/admin/themes/:id/files/read error:', error);
      res.status(500).json({ error: 'Gagal membaca berkas template.' });
    }
  });

  app.put('/api/admin/themes/:id/files', requireAuth, requireAdmin, async (req, res) => {
    try {
      await ensureThemeFilesTable();
      await ensureTemplateTables();
      const id = String(req.params.id || '').trim();
      const filePath = String(req.body?.filePath || '').trim();
      const content = typeof req.body?.content === 'string' ? req.body.content : null;

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
        !filePath ||
        filePath.includes('..') ||
        filePath.includes('\0') ||
        filePath.startsWith('/') ||
        content === null
      ) {
        res.status(400).json({ error: 'Parameter berkas tidak valid.' });
        return;
      }

      const contentBuf = Buffer.from(content, 'utf8');
      if (contentBuf.length > 512 * 1024) {
        res.status(400).json({ error: 'Ukuran berkas melebihi batas maksimum 512 KB.' });
        return;
      }

      const [themeRow] = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (!themeRow) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }

      const [existingFile] = await db
        .select()
        .from(themeFiles)
        .where(and(eq(themeFiles.themeId, id), eq(themeFiles.filePath, filePath)))
        .limit(1);
      if (!existingFile) {
        res.status(404).json({ error: 'Berkas template tidak ditemukan.' });
        return;
      }
      if (!isEditableTextMime(existingFile.mimeType)) {
        res.status(400).json({ error: 'Hanya berkas teks/kode yang dapat diedit di sini.' });
        return;
      }

      await db
        .update(themeFiles)
        .set({
          contentBase64: contentBuf.toString('base64'),
          sizeBytes: contentBuf.length,
        })
        .where(eq(themeFiles.id, existingFile.id));

      if (filePath.toLowerCase() === 'index.html') {
        await db.delete(templateFields).where(eq(templateFields.themeId, id));
        await seedTemplateFieldsForTheme(themeRow, content);
      }

      res.json({ ok: true, filePath, sizeBytes: contentBuf.length });
    } catch (error) {
      console.error('PUT /api/admin/themes/:id/files error:', error);
      res.status(500).json({ error: 'Gagal menyimpan berkas template.' });
    }
  });

  app.delete('/api/admin/themes/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidPattern.test(id)) {
        res.status(400).json({ error: 'ID tema tidak valid.' });
        return;
      }

      const existingRows = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
      if (existingRows.length === 0) {
        res.status(404).json({ error: 'Tema tidak ditemukan.' });
        return;
      }
      const target = existingRows[0];

      // Clean up auto-created demo / showcase invitations referencing this theme
      const showcaseProfiles = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(inArray(profiles.email, ['showcase@jigsatech.id', 'showcase@seremoni.id']));
      const showcaseIds = showcaseProfiles.map((p) => p.id);

      const demoCondition =
        showcaseIds.length > 0
          ? or(
              eq(invitations.slug, `demo-${target.slug}`),
              inArray(invitations.userId, showcaseIds),
            )
          : eq(invitations.slug, `demo-${target.slug}`);

      await db
        .delete(invitations)
        .where(and(eq(invitations.themeId, id), demoCondition));

      const remainingInvRows = await db
        .select({ id: invitations.id })
        .from(invitations)
        .where(eq(invitations.themeId, id));
      const detachedClientInvitations = remainingInvRows.length;

      if (target.componentKey.startsWith('custom:')) {
        await ensureThemeFilesTable();
        await db.delete(themeFiles).where(eq(themeFiles.themeId, id));
      }

      await db.delete(themes).where(eq(themes.id, id));
      res.json({ ok: true, detachedClientInvitations });
    } catch (error) {
      console.error('DELETE /api/admin/themes/:id error:', error);
      res.status(500).json({ error: 'Gagal menghapus tema.' });
    }
  });

  // Admin: Global Site Settings
  app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req, res) => {
    try {
      await ensureSeeded();
      await ensureSiteSettingsLandingColumn();
      const [settings] = await db
        .select()
        .from(siteSettings)
        .where(eq(siteSettings.id, 1))
        .limit(1);
      res.json({
        settings: settings
          ? {
              ...settings,
              landingConfig: mergeLandingConfig(settings.landingConfig),
            }
          : null,
      });
    } catch (error) {
      console.error('GET /api/admin/settings error:', error);
      res.status(500).json({ error: 'Gagal memuat pengaturan website.' });
    }
  });

  app.put('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    try {
      await ensureSeeded();
      await ensureSiteSettingsLandingColumn();
      const body = req.body ?? {};
      const updates: Partial<typeof siteSettings.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (typeof body.siteName === 'string' && body.siteName.trim()) {
        updates.siteName = body.siteName.trim().slice(0, 80);
      }
      if (typeof body.logoUrl === 'string' && isSafeMediaOrHttpUrl(body.logoUrl)) {
        updates.logoUrl = body.logoUrl;
      }
      if (typeof body.faviconUrl === 'string' && isSafeMediaOrHttpUrl(body.faviconUrl)) {
        updates.faviconUrl = body.faviconUrl;
      }
      if (typeof body.seoDescription === 'string') {
        updates.seoDescription = body.seoDescription.trim().slice(0, 320);
      }
      if (typeof body.whatsappCs === 'string') {
        updates.whatsappCs = body.whatsappCs.replace(/[^0-9]/g, '').slice(0, 20);
      }
      if (typeof body.instagram === 'string') {
        updates.instagram = body.instagram.trim().slice(0, 80);
      }
      if (typeof body.contactEmail === 'string') {
        updates.contactEmail = body.contactEmail.trim().slice(0, 120);
      }
      if (body.heroData && typeof body.heroData === 'object') {
        updates.heroData = body.heroData;
      }
      if (Array.isArray(body.pricingPlans)) {
        updates.pricingPlans = body.pricingPlans;
      }
      if (Array.isArray(body.faqs)) {
        updates.faqs = body.faqs;
      }
      if (body.landingConfig && typeof body.landingConfig === 'object') {
        const merged = mergeLandingConfig(body.landingConfig);
        if (merged.features.imageUrl && !isSafeMediaOrHttpUrl(merged.features.imageUrl)) {
          merged.features.imageUrl = DEFAULT_LANDING_CONFIG.features.imageUrl;
        }
        updates.landingConfig = merged;
      }

      const [updated] = await db
        .update(siteSettings)
        .set(updates)
        .where(eq(siteSettings.id, 1))
        .returning();

      res.json({
        settings: updated
          ? {
              ...updated,
              landingConfig: mergeLandingConfig(updated.landingConfig),
            }
          : null,
      });
    } catch (error) {
      console.error('PUT /api/admin/settings error:', error);
      res.status(500).json({ error: 'Gagal menyimpan pengaturan website.' });
    }
  });

  // =========================================================================
  // DYNAMIC OPEN GRAPH META INJECTION FOR INVITATION ROUTES (/:slug)
  // =========================================================================
  async function injectDynamicOgTags(html: string, reqPath: string): Promise<string> {
    const cleanPath = reqPath.replace(/^\/+|\/+$/g, '');
    if (!cleanPath || cleanPath.includes('/') || RESERVED_SLUGS.has(cleanPath)) {
      return html;
    }
    try {
      await ensureSeeded();
      const rows = await db
        .select({
          slug: invitations.slug,
          coverImageUrl: invitations.coverImageUrl,
          coupleData: invitations.coupleData,
          status: invitations.status,
        })
        .from(invitations)
        .where(and(eq(invitations.slug, cleanPath), eq(invitations.status, 'published')))
        .limit(1);

      if (rows.length === 0) return html;
      const inv = rows[0];
      const title = `Undangan Pernikahan ${inv.coupleData.groom.nickname} & ${inv.coupleData.bride.nickname}`;
      const desc = `Kami mengundang Anda untuk menghadiri hari bahagia ${inv.coupleData.groom.fullName} & ${inv.coupleData.bride.fullName} pada ${inv.coupleData.weddingDateLabel}.`;
      const safeTitle = escapeHtml(title);
      const safeDesc = escapeHtml(desc);
      const safeImg = escapeHtml(inv.coverImageUrl || EDITORIAL_ASSETS.heroCouple);

      return html
        .replace(/<title>.*?<\/title>/, `<title>${safeTitle}</title>`)
        .replace(
          /<meta property="og:title" content=".*?" \/>/,
          `<meta property="og:title" content="${safeTitle}" />`,
        )
        .replace(
          /<meta property="og:description" content=".*?" \/>/,
          `<meta property="og:description" content="${safeDesc}" />\n    <meta property="og:image" content="${safeImg}" />`,
        );
    } catch {
      return html;
    }
  }

  // =========================================================================
  // STATIC SERVING FOR ANIMATED GITHUB TEMPLATES (/templates/*)
  // =========================================================================
  const templatesDir = isProd
    ? path.resolve(__dirname, 'dist/templates')
    : path.resolve(__dirname, 'public/templates');
  app.use('/templates', (req, res, next) => {
    if (req.path.endsWith('/jigsatech-bridge.js')) {
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
    }
    next();
  }, express.static(templatesDir));

  // =========================================================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
  // =========================================================================
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        template = await injectDynamicOgTags(template, req.path);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(distDir, 'index.html');
        let template = fs.readFileSync(indexPath, 'utf-8');
        template = await injectDynamicOgTags(template, req.path);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `JIGSA TECH server running on http://0.0.0.0:${port} (database: ${getDatabaseProvider()})`,
    );
  });
}

startServer();
