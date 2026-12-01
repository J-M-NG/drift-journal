import { createEmptySignals } from '../services/signals';
import { getAccessToken, getSupabaseClient } from '../services/supabase';
import type {
  DemoStoragePayload,
  JournalEntry,
  PhotoAttachment,
  PromptItem,
  PromptSource,
  RemoteStorageAdapter,
  SignalSnapshot
} from '../types';

const DEMO_STORAGE_KEY = 'drift.demo.v1';
const PHOTO_BUCKET = 'drift-photos';

interface SupabaseEntryRow {
  user_id: string;
  entry_date: string;
  signals: SignalSnapshot | null;
  day_snapshot: string | null;
  prompts: PromptItem[] | null;
  prompt_source: PromptSource | null;
  mood: string | null;
  answers: Record<string, string[]> | null;
  evening_tags: string[] | null;
  note: string | null;
  ping_time: string | null;
  photo_path: string | null;
  photo_caption: string | null;
  photo_captured_at: string | null;
  saved_at: string | null;
}

function isDemoStoragePayload(value: unknown): value is DemoStoragePayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { days?: unknown }).days)
  );
}

export const DemoStorageAdapter = {
  mode: 'demo' as const,

  load(): DemoStoragePayload | null {
    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!isDemoStoragePayload(parsed)) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  save(payload: DemoStoragePayload): void {
    try {
      window.localStorage.setItem(
        DEMO_STORAGE_KEY,
        JSON.stringify({
          activeDate: payload.activeDate,
          days: payload.days,
          questionPrefs: payload.questionPrefs
        })
      );
    } catch {
      // Ignore storage quota errors in Demo Mode
    }
  }
};

export function createSupabaseStorageAdapter(userId: string): RemoteStorageAdapter {
  const client = getSupabaseClient();

  return {
    mode: 'supabase',

    async loadDays(): Promise<JournalEntry[]> {
      if (!client) return [];
      const { data, error } = await client
        .from('entries')
        .select('*')
        .eq('user_id', userId)
        .order('entry_date', { ascending: true });

      if (error) throw error;

      const rows = (data ?? []) as SupabaseEntryRow[];
      const mapped = await Promise.all(
        rows.map(async (row): Promise<JournalEntry> => {
          let photo: PhotoAttachment | null = null;
          if (row.photo_path) {
            const { data: signed } = await client.storage
              .from(PHOTO_BUCKET)
              .createSignedUrl(row.photo_path, 3600);
            if (signed?.signedUrl) {
              photo = {
                dataUrl: signed.signedUrl,
                storagePath: row.photo_path,
                caption: row.photo_caption || '',
                capturedAt: row.photo_captured_at || row.ping_time || '15:42'
              };
            }
          }

          return {
            date: row.entry_date,
            signals: row.signals || createEmptySignals(row.entry_date),
            daySnapshot: row.day_snapshot || '',
            prompts: row.prompts || [],
            promptSource: row.prompt_source || 'offline',
            mood: row.mood || '',
            answers: row.answers || {},
            eveningTags: row.evening_tags || [],
            note: row.note || '',
            pingTime: row.ping_time || '15:42',
            photo,
            savedAt: row.saved_at || null
          };
        })
      );

      return mapped;
    },

    async saveDay(day: JournalEntry): Promise<JournalEntry> {
      if (!client) return day;

      let photoPath: string | null = day.photo?.storagePath || null;

      if (day.photo?.dataUrl && day.photo.dataUrl.startsWith('data:image/')) {
        const blob = await dataUrlToBlob(day.photo.dataUrl);
        const path = `${userId}/${day.date}.jpg`;
        const { error: uploadError } = await client.storage
          .from(PHOTO_BUCKET)
          .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
        if (uploadError) throw uploadError;
        photoPath = path;
      } else if (!day.photo && photoPath) {
        await client.storage.from(PHOTO_BUCKET).remove([photoPath]);
        photoPath = null;
      }

      const row: SupabaseEntryRow = {
        user_id: userId,
        entry_date: day.date,
        signals: day.signals || createEmptySignals(day.date),
        day_snapshot: day.daySnapshot || '',
        prompts: day.prompts || [],
        prompt_source: day.promptSource || 'offline',
        mood: day.mood || '',
        answers: day.answers || {},
        evening_tags: day.eveningTags || [],
        note: day.note || '',
        ping_time: day.pingTime || '15:42',
        photo_path: photoPath,
        photo_caption: day.photo?.caption || null,
        photo_captured_at: day.photo?.capturedAt || null,
        saved_at: day.savedAt || null
      };

      const { error } = await client
        .from('entries')
        .upsert(row, { onConflict: 'user_id,entry_date' });

      if (error) throw error;

      // Index entry into pgvector asynchronously without blocking UI save
      getAccessToken()
        .then((token) => {
          if (!token) return;
          return fetch('/api/embed', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ entry: day })
          });
        })
        .catch(() => {});

      return photoPath && day.photo ? { ...day, photo: { ...day.photo, storagePath: photoPath } } : day;
    }
  };
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}
