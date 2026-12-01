import type { User } from '@supabase/supabase-js';

export interface GoogleSignals {
  meetingsCount: number;
  meetingHours: number;
  events: string[];
  bookings: string[];
}

export interface SpotifySignals {
  listeningMinutes: number;
  topVibe: string;
  artists: string[];
}

export interface HealthSignals {
  sleepHours: number;
  workout: string;
  steps: number;
}

export interface SignalSnapshot {
  date: string;
  google: GoogleSignals;
  spotify: SpotifySignals;
  health: HealthSignals;
}

export interface RawGoogleSignals {
  meetingsCount?: number | string | null;
  meetingHours?: number | string | null;
  events?: string[] | string | null;
  bookings?: string[] | string | null;
}

export interface RawSpotifySignals {
  listeningMinutes?: number | string | null;
  topVibe?: string | null;
  artists?: string[] | string | null;
}

export interface RawHealthSignals {
  sleepHours?: number | string | null;
  workout?: string | null;
  steps?: number | string | null;
}

export interface RawSignalInput {
  date?: string | null;
  google?: RawGoogleSignals | null;
  spotify?: RawSpotifySignals | null;
  health?: RawHealthSignals | null;
}

export type SignalMomentKind = 'sleep' | 'calendar' | 'event' | 'activity' | 'music';

export interface SignalMoment {
  kind: SignalMomentKind;
  label: string;
}

export type QuestionTypeId =
  | 'energy'
  | 'pace'
  | 'highlights'
  | 'gratitude'
  | 'social'
  | 'body'
  | 'unwind'
  | 'tomorrow';

export interface QuestionTypeCatalogItem {
  id: QuestionTypeId;
  label: string;
}

export interface QuestionPrefs {
  questionCount: number;
  questionTypes: QuestionTypeId[];
}

export interface RawQuestionPrefs {
  questionCount?: number | string | null;
  questionTypes?: readonly string[] | null;
}

export type PromptMode = 'single' | 'multi';

export interface PromptItem {
  id: string;
  question: string;
  mode: PromptMode;
  options: string[];
}

export type PromptSource = 'offline' | 'gemini' | (string & {});

export interface GeneratedPrompts {
  source: PromptSource;
  model?: string | null;
  daySnapshot: string;
  prompts: PromptItem[];
}

export interface PhotoAttachment {
  dataUrl: string;
  storagePath?: string | null;
  caption: string;
  capturedAt: string;
}

export interface JournalEntry {
  date: string;
  signals: SignalSnapshot;
  daySnapshot: string;
  prompts: PromptItem[];
  promptSource: PromptSource;
  mood: string;
  answers: Record<string, string[]>;
  eveningTags: string[];
  note: string;
  pingTime: string;
  photo: PhotoAttachment | null;
  savedAt: string | null;
}

export type StatusBannerVariant = 'info' | 'warning' | 'success' | 'danger' | 'error';

export interface StatusBanner {
  variant: StatusBannerVariant;
  title: string;
  body: string;
}

export type AppView = 'today' | 'past-days' | 'ask' | 'looking-back';
export type PageMode = 'edit' | 'read';
export type StorageMode = 'demo' | 'supabase';

export interface AskCitation {
  date: string;
  mood: string;
  snippet: string;
  score: number;
}

export interface AskResult {
  query: string;
  answer: string;
  source: PromptSource;
  citations: AskCitation[];
}

export interface WeeklyReflection {
  weekStart: string;
  weekEnd: string;
  title: string;
  letter: string;
  source: PromptSource;
  generatedAt: string;
}

export interface AppState {
  view: AppView;
  activeDate: string;
  calendarMonth: string;
  days: JournalEntry[];
  questionPrefs: QuestionPrefs;
  focusMode: boolean;
  focusIndex: number;
  pageMode: PageMode;
  statusBanner: StatusBanner | null;
  isGeneratingPrompts: boolean;
  storageMode: StorageMode;
  supabaseConfigured: boolean;
  user: User | null;
}

export interface DemoStoragePayload {
  activeDate: string;
  days: JournalEntry[];
  questionPrefs?: QuestionPrefs;
}

export interface RemoteStorageAdapter {
  readonly mode: 'supabase';
  loadDays(): Promise<JournalEntry[]>;
  saveDay(day: JournalEntry): Promise<JournalEntry>;
}

export interface CalendarCell {
  date: string;
  dayNumber: number;
  inMonth: boolean;
}

export interface ConnectorStatus {
  appleHealthShortcut: boolean;
  googleCalendar: boolean;
  spotify: boolean;
  spotifyConnected?: boolean;
  webPush: boolean;
}

export type DayUpdater = Partial<JournalEntry> | ((current: JournalEntry) => JournalEntry);

export interface UpdateDayOptions {
  syncRemote?: boolean;
}

export type StoreListener = (state: AppState) => void;

export interface DriftStore {
  getState(): AppState;
  subscribe(listener: StoreListener): () => void;
  initSupabaseAuth(): Promise<void>;
  setView(view: AppView): void;
  setActiveDate(date: string): void;
  setPageMode(mode: PageMode): void;
  setCalendarMonth(monthStr: string): void;
  setStatusBanner(banner: StatusBanner | null): void;
  setGeneratingPrompts(flag: boolean): void;
  toggleFocusMode(): void;
  setFocusIndex(index: number): void;
  setQuestionPrefs(nextPrefs: RawQuestionPrefs): void;
  getDay(date?: string): JournalEntry | null;
  ensureDay(date: string): JournalEntry;
  updateDay(date: string, updater: DayUpdater, options?: UpdateDayOptions): JournalEntry;
  resetDemoData(): void;
}

export interface ApiRequest<TBody = Record<string, unknown>> {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: TBody;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): unknown;
  redirect?(statusOrUrl: number | string, url?: string): unknown;
}
