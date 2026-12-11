import { schema } from '@amoris/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { purgeExpiredData } from '../src/maintenance/purgeRetention.js';
import { createHarness, type Harness } from './_support/harness.js';

/** 1F-W6 T6 (DR-461, DR-465): digest a 7 giorni, registro a 6 mesi, compilazioni mai cancellate. Date e righe sintetiche. */

let h: Harness;
let formId = '';
const DAY = 86_400_000;
const NOW = new Date('2026-12-11T12:00:00.000Z');
const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * DAY);

beforeAll(async () => {
  h = await createHarness('api_w6_retention');
  const [form] = await h.db
    .insert(schema.forms)
    .values({ slug: 'm', title: 'M', definition: {} })
    .returning({ id: schema.forms.id });
  formId = form?.id ?? '';
}, 120_000);

afterAll(async () => {
  await h?.teardown();
});

const submission = (submittedAt: Date, marker: string) => ({
  formId,
  submittedAt,
  origin: 'live' as const,
  payload: { marker },
  ipHash: Buffer.from('digest-sintetico'),
  userAgent: 'agente-sintetico',
});

describe('purgeExpiredData', () => {
  it('azzera ip_hash e user_agent a 7 giorni dall’invio (6, 7, 8 giorni) e non cancella compilazioni', async () => {
    await h.db
      .insert(schema.formSubmissions)
      .values([
        submission(daysAgo(6), 'sei'),
        submission(daysAgo(7), 'sette'),
        submission(daysAgo(8), 'otto'),
        submission(daysAgo(400), 'vecchia'),
      ]);
    const result = await purgeExpiredData(h.db, NOW);
    expect(result.digests).toBe(3);
    const rows = await h.db.select().from(schema.formSubmissions);
    expect(rows).toHaveLength(4);
    const cleared = Object.fromEntries(
      rows.map((r) => [
        (r.payload as { marker: string }).marker,
        r.ipHash === null && r.userAgent === null,
      ]),
    );
    expect(cleared).toEqual({ sei: false, sette: true, otto: true, vecchia: true });
    // Una seconda esecuzione non ha più nulla da azzerare.
    expect((await purgeExpiredData(h.db, NOW)).digests).toBe(0);
  });

  it('cancella le righe del registro a 6 mesi dall’evento (un giorno prima, il giorno, un giorno dopo)', async () => {
    const at = (iso: string) => new Date(iso);
    await h.db.insert(schema.auditLog).values([
      { action: 'a.prima', occurredAt: at('2026-06-12T12:00:00Z') },
      { action: 'a.giorno', occurredAt: at('2026-06-11T12:00:00Z') },
      { action: 'a.dopo', occurredAt: at('2026-06-10T12:00:00Z') },
      { action: 'a.recente', occurredAt: daysAgo(1) },
    ]);
    const result = await purgeExpiredData(h.db, NOW);
    expect(result.auditRows).toBe(2);
    const left = (await h.db.select({ a: schema.auditLog.action }).from(schema.auditLog)).map(
      (r) => r.a,
    );
    expect(left.sort()).toEqual(['a.prima', 'a.recente']);
  });

  it('il 31 agosto la soglia è il 28 febbraio, senza trabocco a marzo', async () => {
    await h.db.delete(schema.auditLog);
    await h.db.insert(schema.auditLog).values([
      { action: 'b.marzo', occurredAt: new Date('2027-03-01T12:00:00Z') },
      { action: 'b.febbraio', occurredAt: new Date('2027-02-27T12:00:00Z') },
    ]);
    const result = await purgeExpiredData(h.db, new Date('2027-08-31T12:00:00Z'));
    expect(result.auditRows).toBe(1);
    const left = (await h.db.select({ a: schema.auditLog.action }).from(schema.auditLog)).map(
      (r) => r.a,
    );
    expect(left).toEqual(['b.marzo']);
  });
});
