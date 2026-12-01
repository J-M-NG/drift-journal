/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '../static/ui-kit/ui-kit.js' {}

interface DriftSpeechRecognitionAlternative {
  readonly transcript: string;
}

interface DriftSpeechRecognitionResult {
  readonly [index: number]: DriftSpeechRecognitionAlternative | undefined;
}

interface DriftSpeechRecognitionResultList {
  readonly [index: number]: DriftSpeechRecognitionResult | undefined;
}

interface DriftSpeechRecognitionEvent {
  readonly results?: DriftSpeechRecognitionResultList;
}

interface DriftSpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((event: DriftSpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
}

interface DriftSpeechRecognitionConstructor {
  new (): DriftSpeechRecognitionInstance;
}

interface Window {
  SpeechRecognition?: DriftSpeechRecognitionConstructor;
  webkitSpeechRecognition?: DriftSpeechRecognitionConstructor;
}
