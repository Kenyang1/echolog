import { newClientId } from '@/lib/ids';

// The idempotency key (audit B6): shape and collision resistance matter —
// a malformed or colliding id would silently merge two different captures.

describe('newClientId', () => {
  it('EC-: produces RFC 4122 v4 shaped ids', () => {
    const id = newClientId();
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
  });

  it('EC-: never repeats across a burst of generations', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) seen.add(newClientId());
    expect(seen.size).toBe(1000);
  });
});
