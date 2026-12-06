export type ReleaseType = "Album" | "EP" | "Single" | "Live Session";

export type CreditRoleId =
  | "producer"
  | "recordingEngineer"
  | "mixingEngineer"
  | "masteringEngineer"
  | "assistantEngineer"
  | "artwork"
  | "musician";

export interface CreditRoleDefinition {
  readonly id: CreditRoleId;
  readonly label: string;
  readonly bandcampLabel: string;
  readonly youtubeLabel: string;
  readonly musicBrainzRel: string;
  readonly discogsRole: string;
  readonly schemaRoleName: string;
}

export interface CreditEntryInput {
  role: CreditRoleId | string;
  name: string;
  alias?: string;
  instrument?: string;
  url?: string;
  sameAs?: string[] | string;
}

export interface CreditEntry {
  role: CreditRoleId;
  name: string;
  alias: string;
  instrument: string;
  url: string;
  sameAs: string[];
}

export interface TrackEntryInput {
  position?: number;
  title: string;
  duration?: string;
  isrc?: string;
  note?: string;
  credits?: CreditEntryInput[];
}

export interface TrackEntry {
  position: number;
  title: string;
  duration: string;
  isrc: string;
  note: string;
  credits: CreditEntry[];
}

export interface LabelInfo {
  name: string;
  url: string;
}

export interface StudioInfo {
  name: string;
  city: string;
  country: string;
  url: string;
  sameAs: string[];
}

export interface ReleaseMetadataInput {
  artistName?: string;
  artistUrl?: string;
  artistSameAs?: string[] | string;
  releaseTitle?: string;
  releaseType?: ReleaseType | string;
  releaseDate?: string;
  releaseUrl?: string;
  catalogNumber?: string;
  upc?: string;
  label?: Partial<LabelInfo>;
  labelName?: string;
  labelUrl?: string;
  studio?: Partial<Omit<StudioInfo, "sameAs">> & { sameAs?: string[] | string };
  studioName?: string;
  studioCity?: string;
  studioCountry?: string;
  studioUrl?: string;
  studioSameAs?: string[] | string;
  credits?: CreditEntryInput[];
  tracks?: TrackEntryInput[];
}

export interface ReleaseMetadata {
  artistName: string;
  artistUrl: string;
  artistSameAs: string[];
  releaseTitle: string;
  releaseType: ReleaseType;
  releaseDate: string;
  releaseUrl: string;
  catalogNumber: string;
  upc: string;
  label: LabelInfo;
  studio: StudioInfo;
  credits: CreditEntry[];
  tracks: TrackEntry[];
}

export interface ValidationIssue {
  code: string;
  field: string;
  message: string;
  fix?: string;
  referenceUrl?: string;
}

export interface ValidationReport {
  valid: boolean;
  status: "pass" | "warn" | "fail";
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  stats: {
    trackCount: number;
    creditCount: number;
    isrcCount: number;
    totalDurationSeconds: number;
  };
}

export interface IsrcValidationResult {
  valid: boolean;
  empty?: boolean;
  formatted?: string;
  compact?: string;
  error?: string;
}

export interface UpcValidationResult {
  valid: boolean;
  empty?: boolean;
  digits?: string;
  type?: "UPC-A" | "EAN-13";
  expectedCheckDigit?: number;
  error?: string;
}

export interface DateValidationResult {
  valid: boolean;
  empty?: boolean;
  value?: string;
  error?: string;
}

export interface UrlValidationResult {
  valid: boolean;
  empty?: boolean;
  href?: string;
  error?: string;
}

export interface DurationParseResult {
  valid: boolean;
  empty?: boolean;
  seconds?: number;
  display?: string;
  iso8601?: string;
  error?: string;
}

export interface ProjectParseResult {
  ok: boolean;
  release?: ReleaseMetadata;
  schemaVersion?: string;
  error?: string;
}

export interface DistributorRoleRow {
  roleId: CreditRoleId;
  label: string;
  names: string[];
  distrokid: string;
  tunecore: string;
  cdbaby: string;
  amuse: string;
  dsps: {
    appleMusic: boolean;
    tidal: boolean;
    spotify: boolean;
  };
}

export interface DistributorMatrix {
  releaseTitle: string;
  artistName: string;
  upc: string;
  releaseDate: string;
  labelName: string;
  studioName: string;
  roles: DistributorRoleRow[];
  tracks: TrackEntry[];
}

export interface GeneratedReleaseOutputs {
  normalized: ReleaseMetadata;
  validation: ValidationReport;
  outputs: {
    bandcamp: string;
    youtube: string;
    distributors: string;
    press: string;
    musicbrainzDiscogs: string;
    jsonLd: string;
    jsonLdObject: Record<string, unknown>;
    jsonLdScript: string;
  };
}

export const PROJECT_FORMAT_ID: string;
export const PROJECT_SCHEMA_VERSION: string;
export const PRESS_CREDIT_STUDY_URL: string;
export const RELEASE_TYPES: readonly ReleaseType[];
export const CREDIT_ROLES: readonly CreditRoleDefinition[];
export const CREDIT_ROLE_MAP: Readonly<Record<CreditRoleId, CreditRoleDefinition>>;
export const EXAMPLE_INDIE_EP: Readonly<ReleaseMetadata>;
export const EXAMPLE_LIVE_SESSION: Readonly<ReleaseMetadata>;

export function escapeHtml(value: unknown): string;
export function sanitizeSingleLine(value: unknown): string;
export function safeJsonLdStringify(value: unknown, indent?: number): string;

export function normalizeSameAs(input: unknown): string[];
export function normalizeCredit(credit?: CreditEntryInput): CreditEntry;
export function normalizeTrack(track?: TrackEntryInput, index?: number): TrackEntry;
export function normalizeRelease(input?: ReleaseMetadataInput): ReleaseMetadata;
export function createEmptyRelease(): ReleaseMetadata;
export function serializeProject(input: ReleaseMetadataInput): string;
export function parseProjectJson(jsonText: string): ProjectParseResult;

export function computeGs1CheckDigit(payloadDigits: string): number;
export function validateISRC(raw: string): IsrcValidationResult;
export function validateUPC(raw: string): UpcValidationResult;
export function validateDate(raw: string): DateValidationResult;
export function validateUrl(raw: string): UrlValidationResult;
export function parseDuration(raw: string): DurationParseResult;
export function identifySameAsRegistry(url: string): string;
export function validateRelease(input: ReleaseMetadataInput): ValidationReport;

export function formatBandcamp(input: ReleaseMetadataInput): string;
export function formatYouTube(input: ReleaseMetadataInput): string;
export function buildDistributorMatrix(input: ReleaseMetadataInput): DistributorMatrix;
export function formatDistributorChecklist(input: ReleaseMetadataInput): string;
export function formatPressSheet(input: ReleaseMetadataInput): string;
export function formatMusicBrainzDiscogs(input: ReleaseMetadataInput): string;
export function buildJsonLdObject(input: ReleaseMetadataInput): Record<string, unknown>;
export function formatJsonLd(
  input: ReleaseMetadataInput,
  options?: { escapeHtmlChars?: boolean }
): string;
export function formatJsonLdScriptTag(input: ReleaseMetadataInput): string;
export function generateAllOutputs(input: ReleaseMetadataInput): GeneratedReleaseOutputs;
