export interface CouplePerson {
  nickname: string;
  fullName: string;
  fatherName: string;
  motherName: string;
  childOrder: string;
  photoUrl: string;
  instagram: string;
}

export interface CoupleData {
  groom: CouplePerson;
  bride: CouplePerson;
  openingQuote: string;
  quoteSource: string;
  weddingDateLabel: string;
  city: string;
  greetingText?: string;
  heroSubtitle?: string;
  closingGreeting?: string;
  closingMessage?: string;
  coHosts?: string;
  dressCodeNote?: string;
  liveStreamUrl?: string;
  igFilterUrl?: string;
  closingPhotoUrl?: string;
  liveStreamPhotoUrl?: string;
  igFilterPhotoUrl?: string;
  customTexts?: Record<string, string>;
  customImages?: Record<string, string>;
}

export interface EventRundownItem {
  id: string;
  time: string;
  title: string;
}

export interface WeddingEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  timezone: string; // WIB / WITA / WIT
  venueName: string;
  address: string;
  mapsUrl: string;
  dressCode?: string;
  rundown?: EventRundownItem[];
}

export interface LoveStoryItem {
  id: string;
  year: string;
  title: string;
  description: string;
  photoUrl?: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface GiftsData {
  banks: BankAccount[];
  qrisUrl: string;
  physicalAddress: string;
  recipientName: string;
  intro?: string;
}

export interface SectionConfig {
  showCouple: boolean;
  showEvents: boolean;
  showCountdown: boolean;
  showLoveStory: boolean;
  showGallery: boolean;
  showGifts: boolean;
  showRsvp: boolean;
  showMusic: boolean;
}

export interface ThemeColors {
  bg: string;
  surface: string;
  text: string;
  accent: string;
}

export interface EditableFieldItem {
  path: string;
  kind: 'text' | 'image';
  label: string;
  section: string;
  enabled: boolean;
  sampleText?: string;
  sampleImageUrl?: string;
}

export interface ThemeEditableConfig {
  verified: boolean;
  verifiedAt?: string;
  fields: EditableFieldItem[];
  slotMappings?: Record<string, string>;
}

export interface TemplateFieldRecord {
  id?: string;
  themeId?: string;
  fieldKey: string;
  fieldType: 'text' | 'image';
  label: string;
  sectionName: string;
  defaultValue: string;
  sortOrder: number;
}

export interface ThemeRecord {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  thumbnailUrl: string;
  componentKey: 'ivory-editorial' | 'sage-botanical' | 'obsidian-evening' | string;
  defaultColors: ThemeColors;
  defaultFont: string;
  sortOrder: number;
  isActive: boolean;
  editableConfig?: ThemeEditableConfig | null;
  templateFieldsCount?: number;
  previewSlug?: string;
  fileCount?: number;
  createdAt?: string;
}

export interface PricingPlan {
  id: string;
  name: string;
  audience: string;
  price: number;
  duration: string;
  highlighted: boolean;
  features: string[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface HeroData {
  headline: string;
  subheadline: string;
  ctaPrimary: string;
  ctaSecondary: string;
}

export interface LandingHighlightItem {
  id: string;
  title: string;
  description: string;
}

export interface LandingFeatureItem {
  id: string;
  title: string;
  description: string;
}

export interface LandingConfig {
  palette: {
    bg: string;
    surface: string;
    text: string;
    mutedText: string;
    accent: string;
  };
  header: {
    navCatalogLabel: string;
    navPricingLabel: string;
    navFeaturesLabel: string;
    navFaqLabel: string;
    loginButtonLabel: string;
  };
  hero: {
    showSection: boolean;
    eyebrow: string;
    highlights: LandingHighlightItem[];
    showPhonePreview: boolean;
    phoneTopLabel: string;
    phoneGuestIntro: string;
    phoneSampleGuest: string;
    phoneSampleDate: string;
    phoneCtaLabel: string;
  };
  catalog: {
    showSection: boolean;
    eyebrow: string;
    title: string;
    demoButtonLabel: string;
    orderButtonLabel: string;
  };
  features: {
    showSection: boolean;
    eyebrow: string;
    title: string;
    subtitle: string;
    imageUrl: string;
    items: LandingFeatureItem[];
  };
  pricing: {
    showSection: boolean;
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaPrefix: string;
  };
  faq: {
    showSection: boolean;
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
  };
  footer: {
    description: string;
    loginLabel: string;
    copyrightText: string;
    whatsappMessageTemplate: string;
  };
}

export interface SiteSettingsRecord {
  id: number;
  siteName: string;
  logoUrl: string;
  faviconUrl: string;
  seoDescription: string;
  whatsappCs: string;
  instagram: string;
  contactEmail: string;
  heroData: HeroData;
  pricingPlans: PricingPlan[];
  faqs: FaqItem[];
  landingConfig?: LandingConfig | null;
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: 'admin' | 'client';
  planName: string;
  isActive: boolean;
  createdAt?: string;
}

export interface GalleryImageRecord {
  id: string;
  invitationId: string;
  imageUrl: string;
  caption: string;
  sortOrder: number;
}

export interface GuestRecord {
  id: string;
  invitationId: string;
  name: string;
  phone: string;
  groupName: string;
  isSent: boolean;
  createdAt?: string;
}

export interface RsvpRecord {
  id: string;
  invitationId: string;
  guestName: string;
  attendance: 'hadir' | 'tidak_hadir' | 'ragu';
  guestCount: number;
  message: string;
  isVisible: boolean;
  createdAt: string;
}

export interface InvitationRecord {
  id: string;
  userId: string;
  themeId: string | null;
  slug: string;
  status: 'draft' | 'published' | 'expired' | 'suspended';
  expiresAt: string | null;
  coverImageUrl: string;
  coupleData: CoupleData;
  eventsData: WeddingEvent[];
  loveStory: LoveStoryItem[];
  giftsData: GiftsData;
  musicUrl: string;
  musicTitle: string;
  whatsappTemplate: string;
  sectionConfig: SectionConfig;
  createdAt?: string;
  updatedAt?: string;
  theme?: ThemeRecord | null;
  gallery?: GalleryImageRecord[];
  rsvps?: RsvpRecord[];
  owner?: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    planName: string;
  };
}
