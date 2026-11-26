import { createClient } from '@supabase/supabase-js';

let cachedClient = null;

export function getSupabaseConfig() {
  const url = import.meta.env?.VITE_SUPABASE_URL || '';
  const anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';
  return { url: url.trim(), anonKey: anonKey.trim() };
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey);
}

export function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    const { url, anonKey } = getSupabaseConfig();
    cachedClient = createClient(url, anonKey);
  }
  return cachedClient;
}

export async function signInWithMagicLink(email) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured in this environment.');
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin }
  });
  if (error) throw error;
}

export async function signOutSupabase() {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw error;
}
