const PIN_HASH_KEY = 'drift.pin.hash.v1';

export async function hashPin(pin: string | number): Promise<string> {
  const bytes = new TextEncoder().encode(`drift-pin:${String(pin).trim()}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hasPinLock(): boolean {
  try {
    return Boolean(window.localStorage.getItem(PIN_HASH_KEY));
  } catch {
    return false;
  }
}

export async function setPinLock(pin: string | number): Promise<void> {
  const clean = String(pin || '').trim();
  if (!/^\d{4,6}$/.test(clean)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const hashed = await hashPin(clean);
  window.localStorage.setItem(PIN_HASH_KEY, hashed);
}

export function clearPinLock(): void {
  window.localStorage.removeItem(PIN_HASH_KEY);
}

export async function verifyPinLock(pin: string | number): Promise<boolean> {
  const stored = window.localStorage.getItem(PIN_HASH_KEY);
  if (!stored) return true;
  const candidate = await hashPin(pin);
  return candidate === stored;
}
