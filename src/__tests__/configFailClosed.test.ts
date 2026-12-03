/**
 * The app must refuse to start without /config.js, never guess servers.
 * The shared test setup installs a full config, so this test removes it
 * and proves the refusal is still there.
 */
import { describe, expect, it, vi } from 'vitest';
import { clearTestRuntimeConfig } from '@cloistr/collab-common/testing';

describe('without runtime config', () => {
  it('refuses at import and shows the config error banner', async () => {
    clearTestRuntimeConfig();
    vi.resetModules();

    await expect(import('../lib/nostr')).rejects.toMatchObject({
      name: 'RuntimeConfigError',
      keys: ['relayUrl', 'blossomUrl', 'discoveryUrl', 'signerUrl', 'environment'],
    });
    expect(document.getElementById('cloistr-config-error')?.getAttribute('role')).toBe('alert');
  });

  it('loads with the config the test setup installs', async () => {
    vi.resetModules();
    await expect(import('../lib/nostr')).resolves.toBeDefined();
  });
});
