import { schema } from '@amoris/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../src/auth/permissions.js';
import {
  ADMIN_EMAIL,
  BOTH_EMAIL,
  createHarness,
  signIn,
  type Harness,
} from './_support/harness.js';

/** 1F-W6 T2-T3 (DR-310, DR-464): lettura riservata delle compilazioni e consultazioni a registro. Dati sintetici. */

let h: Harness;
let formA = '';
let formB = '';
let submissionA = '';
const SECRET_VALUE = 'valore-sintetico-riservato';

const day = (iso: string): Date => new Date(`${iso}T10:00:00Z`);

beforeAll(async () => {
  h = await createHarness('api_w6_submissions');
  const forms = await h.db
    .insert(schema.forms)
    .values([
      { slug: 'modulo-a', title: 'Modulo A', definition: {} },
      { slug: 'modulo-b', title: 'Modulo B', definition: {} },
    ])
    .returning({ id: schema.forms.id, slug: schema.forms.slug });
  formA = forms.find((f) => f.slug === 'modulo-a')?.id ?? '';
  formB = forms.find((f) => f.slug === 'modulo-b')?.id ?? '';
  const rows = await h.db
    .insert(schema.formSubmissions)
    .values([
      {
        formId: formA,
        submittedAt: day('2026-12-01'),
        origin: 'live',
        payload: { nome: SECRET_VALUE },
        notifiedAt: day('2026-12-01'),
      },
      {
        formId: formA,
        submittedAt: day('2026-12-05'),
        origin: 'live',
        payload: { nome: 'altro' },
        notificationError: 'smtp_connection',
      },
      { formId: formB, submittedAt: day('2026-12-10'), origin: 'migration', payload: { x: 'y' } },
    ])
    .returning({ id: schema.formSubmissions.id, submittedAt: schema.formSubmissions.submittedAt });
  submissionA = rows.find((r) => r.submittedAt.toISOString().startsWith('2026-12-01'))?.id ?? '';
}, 120_000);

afterAll(async () => {
  await h?.teardown();
});

const get = (url: string, cookie?: string) =>
  h.app.inject({ method: 'GET', url, ...(cookie ? { headers: { cookie } } : {}) });

describe('permesso submissions.read', () => {
  it('esiste ed è assegnato al solo ruolo amministrazione (migrazione 0014)', async () => {
    const rows = await h.db
      .select({ role: schema.roles.key })
      .from(schema.rolePermissions)
      .innerJoin(schema.roles, eq(schema.roles.id, schema.rolePermissions.roleId))
      .where(eq(schema.rolePermissions.permissionKey, PERMISSIONS.submissionsRead));
    expect(rows.map((r) => r.role)).toEqual(['amministrazione']);
  });

  it.each([
    '/submissions',
    '/submissions/forms',
    `/submissions/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`,
  ])('%s: 401 senza sessione', async (url) => {
    expect((await get(url)).statusCode).toBe(401);
  });

  it('403 per la redazione, 200 per l’amministrazione', async () => {
    const editor = await signIn(h, { area: 'redazione' });
    for (const url of ['/submissions', '/submissions/forms', `/submissions/${submissionA}`]) {
      expect((await get(url, editor.cookie)).statusCode).toBe(403);
    }
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    for (const url of ['/submissions', '/submissions/forms', `/submissions/${submissionA}`]) {
      expect((await get(url, admin.cookie)).statusCode).toBe(200);
    }
  });

  it('403 anche con entrambi i ruoli se la veste attiva è la redazione', async () => {
    const both = await signIn(h, { email: BOTH_EMAIL, area: 'redazione' });
    expect((await get('/submissions', both.cookie)).statusCode).toBe(403);
  });

  it('senza permesso il 403 precede il 404: un id inesistente non rivela nulla', async () => {
    const editor = await signIn(h, { area: 'redazione' });
    const missing = '/submissions/11111111-1111-4111-8111-111111111111';
    expect((await get(missing, editor.cookie)).statusCode).toBe(403);
  });
});

describe('elenco e dettaglio', () => {
  it('elenco senza contenuto, con modulo, data, origine e stato della notifica', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    const response = await get('/submissions', admin.cookie);
    const body = response.json();
    expect(body.total).toBe(3);
    expect(body.items.map((i: { submittedAt: string }) => i.submittedAt.slice(0, 10))).toEqual([
      '2026-12-10',
      '2026-12-05',
      '2026-12-01',
    ]);
    expect(response.body).not.toContain(SECRET_VALUE);
    expect(response.body).not.toContain('payload');
    const byStatus = body.items.map((i: { notificationStatus: string }) => i.notificationStatus);
    expect(byStatus).toEqual(['pending', 'failed', 'sent']);
    expect(body.items[1].notificationError).toBe('smtp_connection');
    expect(body.items[0].origin).toBe('migration');
    expect(body.items[0].formTitle).toBe('Modulo B');
  });

  it('filtri per modulo e per date, paginazione', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    const byForm = (await get(`/submissions?formId=${formA}`, admin.cookie)).json();
    expect(byForm.total).toBe(2);
    const byDate = (await get('/submissions?from=2026-12-02&to=2026-12-09', admin.cookie)).json();
    expect(byDate.items).toHaveLength(1);
    const paged = (await get('/submissions?pageSize=2&page=2', admin.cookie)).json();
    expect(paged.items).toHaveLength(1);
    expect(paged.total).toBe(3);
    expect((await get('/submissions?from=non-una-data', admin.cookie)).statusCode).toBe(400);
  });

  it('dettaglio con il contenuto; 404 se non esiste', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    const detail = (await get(`/submissions/${submissionA}`, admin.cookie)).json();
    expect(detail.payload).toEqual({ nome: SECRET_VALUE });
    expect(detail.notificationStatus).toBe('sent');
    const missing = await get('/submissions/11111111-1111-4111-8111-111111111111', admin.cookie);
    expect(missing.statusCode).toBe(404);
  });

  it('elenco dei moduli per il filtro', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    const body = (await get('/submissions/forms', admin.cookie)).json();
    expect(body.items.map((i: { title: string }) => i.title)).toEqual(['Modulo A', 'Modulo B']);
  });
});

describe('consultazioni nel registro (W6-4)', () => {
  it('elenco e dettaglio scrivono una riga con soli identificativi, mai il contenuto', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    await h.db.delete(schema.auditLog).where(eq(schema.auditLog.action, 'submissions.list'));
    await h.db.delete(schema.auditLog).where(eq(schema.auditLog.action, 'submissions.read'));
    await get('/submissions?formId=' + formA, admin.cookie);
    await get(`/submissions/${submissionA}`, admin.cookie);
    const rows = await h.db.select().from(schema.auditLog);
    const list = rows.find((r) => r.action === 'submissions.list');
    const read = rows.find((r) => r.action === 'submissions.read');
    expect(list?.outcome).toBe('success');
    expect(list?.actorLabel).toBe('Amministrazione Sintetica');
    expect(JSON.stringify(list?.detail)).toContain(formA);
    expect(read?.entityType).toBe('form_submission');
    expect(read?.entityId).toBe(submissionA);
    expect(JSON.stringify(read?.detail)).toContain(formA);
    const all = JSON.stringify(
      rows.filter((r) => r.action.startsWith('submissions.')).map((r) => r.detail),
    );
    expect(all).not.toContain(SECRET_VALUE);
    expect(all).not.toContain('altro');
  });

  it('un rifiuto 403 non scrive righe di consultazione', async () => {
    const editor = await signIn(h, { area: 'redazione' });
    const before = (await h.db.select().from(schema.auditLog)).length;
    await get(`/submissions/${submissionA}`, editor.cookie);
    const after = (await h.db.select().from(schema.auditLog)).length;
    expect(after).toBe(before);
  });
});
