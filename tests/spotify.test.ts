import { describe, expect, it } from 'vitest';
import {
  buildSpotifyAuthorizeUrl,
  signOAuthState,
  summariseSpotifyRecentPlays,
  verifyOAuthState
} from '../api/_lib/spotify';

describe('spotify connector helpers', () => {
  it('signs and verifies HMAC OAuth state tokens', () => {
    const token = signOAuthState('user-123', 'test-secret');
    expect(verifyOAuthState(token, 'test-secret')).toEqual({ uid: 'user-123' });
    expect(verifyOAuthState(token, 'wrong-secret')).toBeNull();
    expect(verifyOAuthState('tampered.token', 'test-secret')).toBeNull();
  });

  it('builds a valid Spotify authorize URL with required scopes', () => {
    const url = new URL(
      buildSpotifyAuthorizeUrl({
        clientId: 'cid-1',
        redirectUri: 'https://drift.example/api/connectors/spotify/callback',
        state: 'state-abc'
      })
    );
    expect(url.origin).toBe('https://accounts.spotify.com');
    expect(url.searchParams.get('client_id')).toBe('cid-1');
    expect(url.searchParams.get('scope')).toContain('user-read-recently-played');
    expect(url.searchParams.get('state')).toBe('state-abc');
  });

  it('summarises recent plays into listeningMinutes, topVibe, and artists', () => {
    const summary = summariseSpotifyRecentPlays(
      [
        {
          played_at: '2026-11-26T22:15:00Z',
          track: {
            duration_ms: 240_000,
            artists: [{ id: 'a1', name: 'Nils Frahm' }]
          }
        },
        {
          played_at: '2026-11-26T22:20:00Z',
          track: {
            duration_ms: 300_000,
            artists: [{ id: 'a1', name: 'Nils Frahm' }, { id: 'a2', name: 'Four Tet' }]
          }
        }
      ],
      '2026-11-26',
      ['ambient', 'ambient', 'electronic']
    );

    expect(summary.listeningMinutes).toBe(9);
    expect(summary.topVibe).toBe('ambient');
    expect(summary.artists).toEqual(['Nils Frahm', 'Four Tet']);
  });
});
