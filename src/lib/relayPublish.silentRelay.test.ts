// @vitest-environment node
//
// Card #253: a relay that accepts the connection but never answers must not
// leave the relay-list publish waiting. These go through a real nostr-tools
// SimplePool, as nostr.ts does, over a WebSocket that opens and then stays
// silent (or asks for AUTH that the signer never gives). The other tests in
// relayPublish.test.ts use a stub pool.
import { afterEach, describe, expect, it } from 'vitest';
import { SimplePool, finalizeEvent, generateSecretKey, type EventTemplate, type VerifiedEvent } from 'nostr-tools';
import { publishToRelays } from './relayPublish';

type Behaviour = 'silent' | 'auth-then-silent';
const behaviourFor = new Map<string, Behaviour>();

// Opens, then never answers anything ('silent'), or opens, sends an AUTH
// challenge, refuses the EVENT with auth-required and then answers nothing
// ('auth-then-silent').
class FakeRelaySocket {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  readyState = 0;
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor(url: string) {
    this.url = url;
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
      if (behaviourFor.get(url.replace(/\/$/, '')) === 'auth-then-silent') {
        this.onmessage?.({ data: JSON.stringify(['AUTH', 'challenge-123']) });
      }
    }, 5);
  }
  send(raw: string) {
    const msg = JSON.parse(raw);
    if (msg[0] === 'EVENT' && behaviourFor.get(this.url.replace(/\/$/, '')) === 'auth-then-silent') {
      setTimeout(() => this.onmessage?.({ data: JSON.stringify(['OK', msg[1].id, false, 'auth-required: sign in']) }), 5);
    }
    // otherwise: silence
  }
  close() { this.readyState = 3; this.onclose?.({ code: 1000, reason: '' }); }
}
// Passed per pool: the 'nostr-tools' entry has its own copy of the pool
// module, so nostr-tools/pool's useWebSocketImplementation would not reach it.
// SimplePool spreads its options over the defaults at runtime; its type just
// does not list websocketImplementation.
const newPool = () =>
  new SimplePool({ websocketImplementation: FakeRelaySocket } as unknown as ConstructorParameters<typeof SimplePool>[0]);

const event = finalizeEvent({ kind: 10002, created_at: 1, tags: [['r', 'wss://x.example']], content: '' }, generateSecretKey());
const BOUND_MS = 400;

describe('publishToRelays through a real SimplePool', () => {
  const pools: SimplePool[] = [];
  afterEach(() => { pools.forEach(p => p.destroy()); pools.length = 0; behaviourFor.clear(); });

  it('a relay that connects but never answers is refused within the bound', async () => {
    behaviourFor.set('wss://silent.example', 'silent');
    const pool = newPool(); pools.push(pool);
    const start = Date.now();
    const outcome = await publishToRelays(pool, ['wss://silent.example'], event, BOUND_MS);
    const took = Date.now() - start;
    expect(outcome.accepted).toEqual([]);
    expect(outcome.refused).toHaveLength(1);
    expect(took).toBeLessThan(BOUND_MS + 300);
  });

  it('a relay that asks for AUTH the signer never gives is refused within the bound', async () => {
    behaviourFor.set('wss://auth.example', 'auth-then-silent');
    const pool = newPool(); pools.push(pool);
    let asked = 0;
    const neverSigns = () => { asked += 1; return new Promise<VerifiedEvent>(() => {}); };
    const start = Date.now();
    const outcome = await publishToRelays(pool, ['wss://auth.example'], event, BOUND_MS, neverSigns as (e: EventTemplate) => Promise<VerifiedEvent>);
    const took = Date.now() - start;
    expect(outcome.accepted).toEqual([]);
    expect(outcome.refused).toHaveLength(1);
    expect(took).toBeLessThan(BOUND_MS + 300);
    expect(asked).toBe(1); // the relay's AUTH challenge reached the signer
  });

  // Control: the fake relay really does hang an unbounded publish, so the
  // tests above would catch a regression to calling pool.publish directly.
  it('control: a raw pool.publish to the silent relay is still pending after the bound', async () => {
    behaviourFor.set('wss://silent.example', 'silent');
    const pool = newPool(); pools.push(pool);
    const [raw] = pool.publish(['wss://silent.example'], event);
    raw.catch(() => {});
    const settled = await Promise.race([raw.then(() => true, () => true), new Promise(r => setTimeout(() => r(false), BOUND_MS + 300))]);
    expect(settled).toBe(false);
  });
});
