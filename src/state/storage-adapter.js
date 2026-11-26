import { getSupabaseClient } from '../services/supabase.js';

const DEMO_STORAGE_KEY = 'drift.demo.v1';
const PHOTO_BUCKET = 'drift-photos';

export const DemoStorageAdapter = {
  mode: 'demo',

  load() {
    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.days)) return null;
      return parsed;
    } catch {
      return null;
    }
  },

  save(payload) {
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

export function createSupabaseStorageAdapter(userId) {
  const client = getSupabaseClient();

  return {
    mode: 'supabase',

    async loadDays() {
      if (!client) return [];
      const { data, error } = await client
        .from('entries')
        .select('*')
        .eq('user_id', userId)
        .order('entry_date', { ascending: true });

      if (error) throw error;

      const mapped = await Promise.all(
        (data || []).map(async (row) => {
          let photo = null;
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
            signals: row.signals || {},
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

    async saveDay(day) {
      if (!client) return day;

      let photoPath = day.photo?.storagePath || null;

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

      const row = {
        user_id: userId,
        entry_date: day.date,
        signals: day.signals || {},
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
      return photoPath && day.photo ? { ...day, photo: { ...day.photo, storagePath: photoPath } } : day;
    }
  };
}

async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}
