import { buildSaveEntryArgs, type SaveEntryInput } from '@/features/entries/saveEntry';

// The date arithmetic behind every save (audit B17's #1 highest-risk
// untested unit): a wrong local_date files a user's entry under the wrong
// calendar day permanently. buildSaveEntryArgs is pure — no network needed.

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
}));

function mkInput(overrides: Partial<SaveEntryInput> = {}): SaveEntryInput {
  return {
    clientId: 'test-client-id',
    transcript: 'raw words',
    polishedText: 'Polished words.',
    moodScore: 3,
    moodLabels: ['ok'],
    logs: [
      {
        category: 'workout',
        value: null,
        unit: null,
        duration_min: 30,
        details: { activity: 'run' },
        occurred_on: '2026-08-22',
        confidence: 0.9,
      },
    ],
    source: 'voice',
    sensitive: false,
    modelMeta: { model: 'test' },
    capturedAt: new Date(2026, 7, 22, 18, 0).getTime(),
    ...overrides,
  };
}

describe('buildSaveEntryArgs', () => {
  it('EC13: files under the capture-time local day and passes the idempotency key', () => {
    const { p_entry } = buildSaveEntryArgs(mkInput());
    expect(p_entry.client_id).toBe('test-client-id');
    expect(p_entry.local_date).toBe('2026-08-22');
    expect(p_entry.source).toBe('voice');
  });

  it('EC13: a 23:58 capture files under its own day even if saved after midnight (W23)', () => {
    const { p_entry } = buildSaveEntryArgs(
      mkInput({ capturedAt: new Date(2026, 7, 22, 23, 58).getTime() })
    );
    expect(p_entry.local_date).toBe('2026-08-22');
  });

  it('EC13: logForYesterday shifts local_date and rewrites only today-dated logs (edge case 13)', () => {
    // Literals, not values derived from the functions under test (qa gate:
    // a shiftBackOneDay regression must not move the expectation in lockstep).
    const capturedAt = new Date(2026, 7, 23, 0, 30).getTime(); // 00:30 local Aug 23
    const { p_entry, p_logs } = buildSaveEntryArgs(
      mkInput({
        capturedAt,
        logForYesterday: true,
        logs: [
          { ...mkInput().logs[0], occurred_on: '2026-08-23' },
          // an explicitly different day ("Tuesday's run") must NOT be rewritten
          { ...mkInput().logs[0], occurred_on: '2026-08-18' },
        ],
      })
    );
    expect(p_entry.local_date).toBe('2026-08-22');
    expect(p_logs[0].occurred_on).toBe('2026-08-22');
    expect(p_logs[1].occurred_on).toBe('2026-08-18');
  });

  it('EC4: keeps every log field intact through the payload builder (W25 integrity)', () => {
    const { p_logs } = buildSaveEntryArgs(mkInput());
    // Whole-object equality: dropping value/unit/details/category from the
    // mapper must fail here, not slip through a field-subset check.
    expect(p_logs[0]).toEqual({
      category: 'workout',
      value: null,
      unit: null,
      duration_min: 30,
      details: { activity: 'run' },
      occurred_on: '2026-08-22',
    });
  });

  it('EC16: zeroes the AI reflection on sensitive entries (SPEC §9.8 / audit W30)', () => {
    const sensitive = buildSaveEntryArgs(
      mkInput({ sensitive: true, modelMeta: { model: 'm', reflection: 'ai words' } })
    );
    expect((sensitive.p_entry.model_meta as Record<string, unknown>).reflection).toBe('');
    const normal = buildSaveEntryArgs(
      mkInput({ sensitive: false, modelMeta: { model: 'm', reflection: 'ai words' } })
    );
    expect((normal.p_entry.model_meta as Record<string, unknown>).reflection).toBe('ai words');
  });

  it('EC-: resolves the day in the captured timezone when one is stored (W22)', () => {
    // 2026-08-22T23:30:00Z: already Aug 23 in Tokyo, still Aug 22 in LA.
    const instant = Date.UTC(2026, 7, 22, 23, 30);
    expect(
      buildSaveEntryArgs(mkInput({ capturedAt: instant, timezone: 'Asia/Tokyo' })).p_entry
        .local_date
    ).toBe('2026-08-23');
    expect(
      buildSaveEntryArgs(mkInput({ capturedAt: instant, timezone: 'America/Los_Angeles' }))
        .p_entry.local_date
    ).toBe('2026-08-22');
  });

  it('EC-: rounds mood and duration as the last line of defense', () => {
    const { p_entry, p_logs } = buildSaveEntryArgs(
      mkInput({
        moodScore: 3.6,
        logs: [{ ...mkInput().logs[0], duration_min: 29.4 }],
      })
    );
    expect(p_entry.mood_score).toBe(4);
    expect(p_logs[0].duration_min).toBe(29);
  });

  it('EC-: passes null mood through untouched', () => {
    expect(buildSaveEntryArgs(mkInput({ moodScore: null })).p_entry.mood_score).toBeNull();
  });

  it('EC-: threads expectedUserId to the RPC identity assertion — and omits it otherwise', () => {
    const machine = buildSaveEntryArgs(mkInput({ expectedUserId: 'user-1' }));
    expect(machine.p_entry.expected_user_id).toBe('user-1');
    const human = buildSaveEntryArgs(mkInput());
    expect('expected_user_id' in human.p_entry).toBe(false);
  });

  it('EC-: NEVER serializes audioUri into the RPC payload (client-side custody only)', () => {
    const { p_entry, p_logs } = buildSaveEntryArgs(
      mkInput({ audioUri: 'file:///doc/ob-take.m4a' })
    );
    expect(JSON.stringify({ p_entry, p_logs })).not.toContain('ob-take');
    expect('audioUri' in p_entry).toBe(false);
    expect('audio_uri' in p_entry).toBe(false);
  });
});
