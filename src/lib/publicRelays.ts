/**
 * Public (non-Cloistr) relays used alongside the Cloistr relay for fetching
 * and publishing the user's kind 10002 relay list.
 *
 * Read from the runtime config written by the container (`publicRelays`, a
 * comma-separated string from CLOISTR_PUBLIC_RELAYS). An explicit value,
 * including an empty one, is used as given. Otherwise ("auto", or no value at
 * all) a config that says `environment: "production"` gets
 * DEFAULT_PUBLIC_RELAYS and anything else gets none, including a missing or
 * empty environment. A deployment that forgets its config must not publish
 * test relay lists to the real network, where they would overwrite that key's
 * real list. The environment is read from the runtime config itself, because
 * collab-common's getServiceConfig() reports "production" when it is unset.
 */
export const DEFAULT_PUBLIC_RELAYS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
];

export function getPublicRelays(): string[] {
  const config = (globalThis as {
    __CLOISTR_CONFIG__?: { publicRelays?: unknown; environment?: unknown };
  }).__CLOISTR_CONFIG__;
  const raw = config?.publicRelays;
  // "${...}" means nginx left the variable unsubstituted (it was never defined).
  if (typeof raw === 'string' && raw !== 'auto' && !raw.includes('${')) {
    return raw.split(',').map(s => s.trim()).filter(Boolean);
  }
  return config?.environment === 'production' ? DEFAULT_PUBLIC_RELAYS : [];
}
