import { afterEach, describe, expect, it } from 'vitest';
import { clearTestRuntimeConfig } from '@cloistr/collab-common/testing';
import { DEFAULT_PUBLIC_RELAYS, getPublicRelays } from './publicRelays';

const g = globalThis as { __CLOISTR_CONFIG__?: Record<string, unknown> };

describe('getPublicRelays', () => {
  afterEach(() => {
    delete g.__CLOISTR_CONFIG__;
  });

  // Fail-closed: only a config that says production gets the public relays.
  // A missing /config.js must not make a test deployment publish to them.
  it('returns no relays when there is no runtime config', () => {
    // The test setup installs a full config; this case is about having none.
    clearTestRuntimeConfig();
    expect(getPublicRelays()).toEqual([]);
  });

  it('returns no relays for "auto" when the environment is not configured', () => {
    g.__CLOISTR_CONFIG__ = { publicRelays: 'auto' };
    expect(getPublicRelays()).toEqual([]);
  });

  it('returns no relays for "auto" when the environment is empty', () => {
    g.__CLOISTR_CONFIG__ = { environment: '', publicRelays: 'auto' };
    expect(getPublicRelays()).toEqual([]);
  });

  it('uses production defaults for "auto" in production', () => {
    g.__CLOISTR_CONFIG__ = { environment: 'production', publicRelays: 'auto' };
    expect(getPublicRelays()).toEqual(DEFAULT_PUBLIC_RELAYS);
  });

  it('returns no relays for "auto" outside production', () => {
    g.__CLOISTR_CONFIG__ = { environment: 'staging', publicRelays: 'auto' };
    expect(getPublicRelays()).toEqual([]);
  });

  it('returns no relays when the field is absent outside production', () => {
    g.__CLOISTR_CONFIG__ = { environment: 'staging' };
    expect(getPublicRelays()).toEqual([]);
  });

  it('treats an unsubstituted nginx variable as unset', () => {
    g.__CLOISTR_CONFIG__ = { environment: 'staging', publicRelays: '${CLOISTR_PUBLIC_RELAYS}' };
    expect(getPublicRelays()).toEqual([]);
  });

  it('returns no relays when explicitly empty, even in production', () => {
    g.__CLOISTR_CONFIG__ = { environment: 'production', publicRelays: '' };
    expect(getPublicRelays()).toEqual([]);
  });

  it('does not list relay.nostr.band (unreachable since 2026-10-09; a dead relay stalled every list load)', () => {
    expect(DEFAULT_PUBLIC_RELAYS).not.toContain('wss://relay.nostr.band');
  });

  it('parses an explicit comma-separated list, trimming blanks', () => {
    g.__CLOISTR_CONFIG__ = { environment: 'staging', publicRelays: ' wss://a.example , ,wss://b.example' };
    expect(getPublicRelays()).toEqual(['wss://a.example', 'wss://b.example']);
  });
});
