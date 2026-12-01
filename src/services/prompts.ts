import { normaliseSignals } from './signals';
import type {
  GeneratedPrompts,
  PromptItem,
  PromptSource,
  QuestionPrefs,
  QuestionTypeCatalogItem,
  QuestionTypeId,
  RawQuestionPrefs,
  RawSignalInput
} from '../types';

export const QUESTION_TYPE_CATALOG: QuestionTypeCatalogItem[] = [
  { id: 'energy', label: 'Energy & mood' },
  { id: 'pace', label: 'Pace & focus' },
  { id: 'highlights', label: 'Highlights & wins' },
  { id: 'gratitude', label: 'Small gratitude' },
  { id: 'social', label: 'Social & connection' },
  { id: 'body', label: 'Body & movement' },
  { id: 'unwind', label: 'Unwind & switch off' },
  { id: 'tomorrow', label: 'Tomorrow intention' }
];

export const DEFAULT_QUESTION_PREFS: QuestionPrefs = {
  questionCount: 3,
  questionTypes: ['energy', 'pace', 'highlights']
};

export function normaliseQuestionPrefs(raw?: RawQuestionPrefs | null): QuestionPrefs {
  const count = Math.min(
    8,
    Math.max(1, Number(raw?.questionCount) || DEFAULT_QUESTION_PREFS.questionCount)
  );
  const validIds = new Set<string>(QUESTION_TYPE_CATALOG.map((t) => t.id));
  const isQuestionTypeId = (id: string): id is QuestionTypeId => validIds.has(id);
  const types: QuestionTypeId[] = Array.isArray(raw?.questionTypes)
    ? raw.questionTypes.filter(isQuestionTypeId)
    : [];
  return {
    questionCount: count,
    questionTypes: types.length > 0 ? types : [...DEFAULT_QUESTION_PREFS.questionTypes]
  };
}

/**
 * Deterministic offline prompt generator so Demo Mode always works
 * with zero API key and zero login.
 */
export function buildOfflinePrompts(
  rawSignals?: RawSignalInput | null,
  rawPrefs: RawQuestionPrefs | null = DEFAULT_QUESTION_PREFS
): GeneratedPrompts {
  const s = normaliseSignals(rawSignals);
  const prefs = normaliseQuestionPrefs(rawPrefs);
  const summaryParts: string[] = [];

  if (s.health.sleepHours < 6.5) {
    summaryParts.push(`You started on ${s.health.sleepHours}h of sleep`);
  } else if (s.health.sleepHours >= 8) {
    summaryParts.push(`You had a solid ${s.health.sleepHours}h of sleep`);
  } else {
    summaryParts.push(`You slept ${s.health.sleepHours}h`);
  }

  if (s.google.meetingsCount >= 4) {
    summaryParts.push(`moved through ${s.google.meetingsCount} meetings (${s.google.meetingHours}h)`);
  } else if (s.google.meetingsCount > 0) {
    const label = s.google.meetingsCount === 1 ? '1 meeting' : `${s.google.meetingsCount} meetings`;
    summaryParts.push(`had ${label}`);
  } else {
    summaryParts.push('kept the calendar clear of meetings');
  }

  if (s.health.workout) {
    summaryParts.push(`fit in ${s.health.workout.toLowerCase()}`);
  } else if (s.health.steps >= 8000) {
    summaryParts.push(`walked ${s.health.steps.toLocaleString('en-GB')} steps`);
  }

  if (s.spotify.listeningMinutes >= 45) {
    summaryParts.push(`and spent ${s.spotify.listeningMinutes} min with ${s.spotify.topVibe} tracks`);
  }

  const daySnapshot = `${summaryParts.join(', ')}.`;

  const energyQuestion =
    s.health.sleepHours < 6.5
      ? 'Running on a shorter night, how did your energy hold up?'
      : s.google.meetingsCount >= 4
        ? 'After a meeting-heavy stretch, how is your headspace now?'
        : 'How did today feel overall?';

  const paceOptions =
    s.google.meetingsCount >= 3
      ? ['Steady', 'A bit stretched', 'Surprisingly calm', 'Ready to switch off']
      : ['Unrushed', 'Focused', 'Scattered', 'Restorative'];

  const eventAnchor = s.google.bookings[0] || s.google.events[0] || '';
  const highlightsPrompt: PromptItem = eventAnchor
    ? {
        id: 'highlights',
        question: `How did ${eventAnchor} go?`,
        mode: 'single',
        options: ['Loved it', 'Glad I went', 'A bit tiring', 'Rescheduled']
      }
    : {
        id: 'highlights',
        question: 'Anything worth keeping from today?',
        mode: 'multi',
        options: [
          s.health.workout || 'Moved my body',
          s.health.steps >= 7000 ? 'Got outside for a walk' : 'Took a proper break',
          s.spotify.listeningMinutes > 0
            ? `${capFirst(s.spotify.topVibe)} soundtrack helped`
            : 'Quiet background',
          'Finished on time'
        ]
      };

  const pool: Record<QuestionTypeId, PromptItem> = {
    energy: {
      id: 'energy',
      question: energyQuestion,
      mode: 'single',
      options: ['Light', 'Steady', 'Tired', 'Drained']
    },
    pace: {
      id: 'pace',
      question: 'Which word fits the pace of today?',
      mode: 'single',
      options: paceOptions
    },
    highlights: highlightsPrompt,
    gratitude: {
      id: 'gratitude',
      question: 'One small thing that helped today?',
      mode: 'multi',
      options: ['A good conversation', 'Quiet moment', 'Good food or coffee', 'Time outdoors']
    },
    social: {
      id: 'social',
      question: 'How did time with people feel today?',
      mode: 'single',
      options: ['Connected', 'Short catch-ups', 'Mostly solo', 'Needed quiet']
    },
    body: {
      id: 'body',
      question: 'How did your body feel by evening?',
      mode: 'single',
      options: ['Rested', 'Moved plenty', 'A bit stiff', 'Ready for sleep']
    },
    unwind: {
      id: 'unwind',
      question: 'How are you switching off tonight?',
      mode: 'multi',
      options: ['Away from screens', 'Music or reading', 'Taking it slow', 'Early night']
    },
    tomorrow: {
      id: 'tomorrow',
      question: 'What would make tomorrow feel easy?',
      mode: 'single',
      options: ['Keep it light', 'Deep focus early', 'Get outside', 'Early night']
    }
  };

  const orderedIds: QuestionTypeId[] = [
    ...prefs.questionTypes,
    ...QUESTION_TYPE_CATALOG.map((t) => t.id).filter((id) => !prefs.questionTypes.includes(id))
  ];
  const prompts = orderedIds.slice(0, prefs.questionCount).map((id) => pool[id]);

  return {
    source: 'offline',
    daySnapshot,
    prompts
  };
}

/**
 * Calls POST /api/prompts and falls back cleanly to deterministic prompts
 * when offline, static-hosted, or when no GEMINI_API_KEY is configured.
 */
export async function generatePromptsForSignals(
  signals?: RawSignalInput | null,
  preferences: RawQuestionPrefs | null = DEFAULT_QUESTION_PREFS,
  recentContext: Array<{ date: string; mood?: string; eveningTags?: string[]; note?: string }> = []
): Promise<GeneratedPrompts> {
  const normalised = normaliseSignals(signals);
  const prefs = normaliseQuestionPrefs(preferences);
  try {
    const response = await fetch('/api/prompts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signals: normalised, preferences: prefs, recentContext })
    });

    if (!response.ok) {
      return buildOfflinePrompts(normalised, prefs);
    }

    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== 'object' ||
      !('daySnapshot' in data) ||
      !data.daySnapshot ||
      !('prompts' in data) ||
      !Array.isArray(data.prompts) ||
      data.prompts.length === 0
    ) {
      return buildOfflinePrompts(normalised, prefs);
    }

    const payload = data as {
      source?: PromptSource;
      model?: string | null;
      daySnapshot: unknown;
      prompts: PromptItem[];
    };

    return {
      source: payload.source || 'offline',
      model: payload.model || null,
      daySnapshot: String(payload.daySnapshot),
      prompts: payload.prompts.slice(0, prefs.questionCount)
    };
  } catch {
    return buildOfflinePrompts(normalised, prefs);
  }
}

function capFirst(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
