import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _pgliteClient: PGlite | undefined;
  var _pgliteSchemaReady: Promise<void> | undefined;
}

export type DatabaseProvider = 'supabase' | 'cloudsql' | 'pglite';

interface ParsedPgConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseSupabaseUri(raw: string): ParsedPgConfig | null {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  const match = trimmed.match(/^postgres(?:ql)?:\/\/(.*)$/i);
  if (!match) return null;

  const rest = match[1];
  const slashIdx = rest.indexOf('/');
  const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
  const pathAndQuery = slashIdx === -1 ? 'postgres' : rest.slice(slashIdx + 1);
  const queryIdx = pathAndQuery.indexOf('?');
  const database = safeDecode((queryIdx === -1 ? pathAndQuery : pathAndQuery.slice(0, queryIdx)) || 'postgres');

  // Use lastIndexOf('@') so unencoded '@' inside password still parses host accurately
  const atIdx = authority.lastIndexOf('@');
  if (atIdx === -1) return null;

  const userInfo = authority.slice(0, atIdx);
  const hostPort = authority.slice(atIdx + 1);

  const colonIdx = userInfo.indexOf(':');
  const user = safeDecode(colonIdx === -1 ? userInfo : userInfo.slice(0, colonIdx));
  const password = safeDecode(colonIdx === -1 ? '' : userInfo.slice(colonIdx + 1));

  let host = hostPort;
  let port = 5432;
  if (hostPort.startsWith('[')) {
    const closeBracket = hostPort.indexOf(']');
    if (closeBracket !== -1) {
      host = hostPort.slice(1, closeBracket);
      const portPart = hostPort.slice(closeBracket + 1);
      if (portPart.startsWith(':')) {
        const parsedPort = Number(portPart.slice(1));
        if (Number.isFinite(parsedPort) && parsedPort > 0) port = parsedPort;
      }
    }
  } else {
    const portColon = hostPort.lastIndexOf(':');
    if (portColon !== -1) {
      host = hostPort.slice(0, portColon);
      const parsedPort = Number(hostPort.slice(portColon + 1));
      if (Number.isFinite(parsedPort) && parsedPort > 0) port = parsedPort;
    }
  }

  if (!host || !user) return null;
  return { host, port, user, password, database };
}

function getSupabaseConfig(): ParsedPgConfig | null {
  const raw = process.env['SUPABASE_DB_URL'] || process.env['DATABASE_URL'] || '';
  if (!raw.trim()) return null;
  return parseSupabaseUri(raw);
}

function hasCloudSqlConfig(): boolean {
  return Boolean(process.env['SQL_HOST'] && process.env['SQL_HOST'].trim());
}

export function isSupabaseUrlHttpProjectUrl(): boolean {
  const raw = (process.env['SUPABASE_DB_URL'] || '').trim().replace(/^["']|["']$/g, '');
  return /^https?:\/\//i.test(raw);
}

export function getDatabaseProvider(): DatabaseProvider {
  if (getSupabaseConfig()) return 'supabase';
  if (hasCloudSqlConfig()) return 'cloudsql';
  return 'pglite';
}

const EMBEDDED_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text,
  full_name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'client' CHECK (role IN ('admin', 'client')),
  plan_name text NOT NULL DEFAULT 'Gold',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.themes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  category text NOT NULL DEFAULT 'Editorial',
  description text NOT NULL DEFAULT '',
  thumbnail_url text NOT NULL,
  component_key text NOT NULL DEFAULT 'ivory-editorial',
  default_colors jsonb NOT NULL DEFAULT '{"bg":"#FAF8F5","surface":"#F2EDE4","text":"#1C1917","accent":"#8C6A4A"}'::jsonb,
  default_font text NOT NULL DEFAULT 'Cormorant Garamond',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  editable_config jsonb,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme_id uuid REFERENCES public.themes(id) ON DELETE SET NULL,
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'expired', 'suspended')),
  expires_at timestamp,
  cover_image_url text NOT NULL DEFAULT '',
  couple_data jsonb NOT NULL,
  events_data jsonb NOT NULL,
  love_story jsonb NOT NULL,
  gifts_data jsonb NOT NULL,
  music_url text NOT NULL DEFAULT 'preset:melodi-pagi',
  music_title text NOT NULL DEFAULT 'Melodi Pagi — Akustik Harpa',
  whatsapp_template text NOT NULL DEFAULT '',
  section_config jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gallery_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  caption text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  group_name text NOT NULL DEFAULT 'Umum',
  is_sent boolean NOT NULL DEFAULT false,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  guest_name text NOT NULL,
  attendance text NOT NULL DEFAULT 'hadir' CHECK (attendance IN ('hadir', 'tidak_hadir', 'ragu')),
  guest_count integer NOT NULL DEFAULT 1 CHECK (guest_count >= 0 AND guest_count <= 20),
  message text NOT NULL DEFAULT '',
  is_visible boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  site_name text NOT NULL DEFAULT 'JIGSA TECH',
  logo_url text NOT NULL DEFAULT '/assets/aistudio/jigsatech_J_f0f377b0.png',
  favicon_url text NOT NULL DEFAULT '/assets/aistudio/jigsatech_J_f0f377b0.png',
  seo_description text NOT NULL DEFAULT '',
  whatsapp_cs text NOT NULL DEFAULT '6281234567890',
  instagram text NOT NULL DEFAULT '@jigsatech.id',
  contact_email text NOT NULL DEFAULT 'jigsatech@gmail.com',
  hero_data jsonb NOT NULL,
  pricing_plans jsonb NOT NULL,
  faqs jsonb NOT NULL,
  landing_config jsonb,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  mime_type text NOT NULL,
  file_name text NOT NULL,
  data_base64 text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.theme_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  theme_id uuid NOT NULL REFERENCES public.themes(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  mime_type text NOT NULL,
  content_base64 text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes >= 0),
  created_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (theme_id, file_path)
);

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
);

CREATE TABLE IF NOT EXISTS public.invitation_field_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id uuid NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  theme_id uuid NOT NULL REFERENCES public.themes(id) ON DELETE CASCADE,
  field_key text NOT NULL,
  field_value text NOT NULL DEFAULT '',
  updated_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (invitation_id, theme_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_themes_sort_order ON public.themes(sort_order ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_invitations_user_id ON public.invitations(user_id);
CREATE INDEX IF NOT EXISTS idx_invitations_theme_id ON public.invitations(theme_id);
CREATE INDEX IF NOT EXISTS idx_invitations_status ON public.invitations(status);
CREATE INDEX IF NOT EXISTS idx_gallery_invitation_sort ON public.gallery_images(invitation_id, sort_order ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_guests_invitation_created ON public.guests(invitation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rsvps_invitation_visible_created ON public.rsvps(invitation_id, is_visible, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_theme_files_theme_path ON public.theme_files(theme_id, file_path);
CREATE INDEX IF NOT EXISTS idx_template_fields_theme_sort ON public.template_fields(theme_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_inv_field_values_lookup ON public.invitation_field_values(invitation_id, theme_id);
`;

export const createPool = (): Pool | null => {
  const provider = getDatabaseProvider();
  if (provider === 'pglite') return null;

  if (!global._postgresPool) {
    const supabaseCfg = getSupabaseConfig();

    if (supabaseCfg) {
      global._postgresPool = new Pool({
        host: supabaseCfg.host,
        port: supabaseCfg.port,
        user: supabaseCfg.user,
        password: supabaseCfg.password,
        database: supabaseCfg.database,
        ssl: { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 25000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 25000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

function getPgliteClient(): PGlite {
  if (!global._pgliteClient) {
    global._pgliteClient = new PGlite();
  }
  return global._pgliteClient;
}

export async function ensureSchemaReady(): Promise<void> {
  if (getDatabaseProvider() !== 'pglite') return;
  if (!global._pgliteSchemaReady) {
    const client = getPgliteClient();
    global._pgliteSchemaReady = client.exec(EMBEDDED_SCHEMA_SQL).then(() => undefined);
  }
  await global._pgliteSchemaReady;
}

function createDb(): NodePgDatabase<typeof schema> {
  const pool = createPool();
  if (pool) {
    return drizzle(pool, { schema });
  }
  const pgliteClient = getPgliteClient();
  return drizzlePglite(pgliteClient, { schema }) as unknown as NodePgDatabase<typeof schema>;
}

export const db: NodePgDatabase<typeof schema> = createDb();
