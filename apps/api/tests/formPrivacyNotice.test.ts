import { readFileSync } from 'node:fs';
import path from 'node:path';
import { schema } from '@amoris/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formsByIds } from '../src/modules/public/service.js';
import { ADMIN_EMAIL, createHarness, signIn, type Harness } from './_support/harness.js';

/** 1F-W6 T7 (DR-468): tipo di avviso privacy del modulo, ricarica dei dati e modifica dall'area. Dati sintetici. */

let h: Harness;
let formId = '';

beforeAll(async () => {
  h = await createHarness('api_w6_privacy_notice');
  const [row] = await h.db
    .insert(schema.forms)
    .values({ slug: 'modulo-sintetico', title: 'Modulo sintetico', definition: { fields: [] } })
    .returning({ id: schema.forms.id });
  formId = row?.id ?? '';
}, 120_000);

afterAll(async () => {
  await h?.teardown();
});

describe('colonna e riempimento della migrazione 0015', () => {
  it('un modulo nuovo vale iscrizione', async () => {
    const [row] = await h.db
      .select({ notice: schema.forms.privacyNotice })
      .from(schema.forms)
      .where(eq(schema.forms.id, formId));
    expect(row?.notice).toBe('enrollment');
  });

  it('il riempimento assegna contatto, adesione e iscrizione secondo origine e titolo', async () => {
    const fresh = await h.db
      .insert(schema.forms)
      .values([
        { slug: 'divi-sintetico', title: 'Richiesta', definition: {}, legacyId: null },
        { slug: 'adesione-sintetica', title: 'Adesione socio', definition: {}, legacyId: 9001 },
        { slug: 'iscrizione-sintetica', title: 'Iscrizione corso', definition: {}, legacyId: 9002 },
        { slug: 'adesione-spazio', title: ' Adesione con spazio', definition: {}, legacyId: 9003 },
      ])
      .returning({ id: schema.forms.id, slug: schema.forms.slug });
    // Si ripristina il valore predefinito come prima della migrazione e se ne rieseguono gli UPDATE.
    await h.db.execute(sql`UPDATE forms SET privacy_notice = 'enrollment'`);
    const file = path.join(
      path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')),
      '..',
      '..',
      '..',
      'packages',
      'db',
      'drizzle',
      '0015_avviso_privacy_moduli.sql',
    );
    const updates = readFileSync(file, 'utf8')
      .split('--> statement-breakpoint')
      .map((part) => part.trim())
      .filter((part) => part.startsWith('UPDATE'));
    expect(updates).toHaveLength(2);
    for (const statement of updates) await h.db.execute(sql.raw(statement));
    const rows = await h.db
      .select({ slug: schema.forms.slug, notice: schema.forms.privacyNotice })
      .from(schema.forms);
    const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r.notice]));
    expect(fresh).toHaveLength(4);
    expect(bySlug['divi-sintetico']).toBe('contact');
    expect(bySlug['adesione-sintetica']).toBe('membership');
    expect(bySlug['iscrizione-sintetica']).toBe('enrollment');
    // Come l'importer, il titolo si legge senza spazi iniziali.
    expect(bySlug['adesione-spazio']).toBe('membership');
  });
});

describe('lettura pubblica', () => {
  it('il modulo porta il tipo di avviso', async () => {
    await h.db
      .update(schema.forms)
      .set({ privacyNotice: 'contact' })
      .where(eq(schema.forms.id, formId));
    const forms = await formsByIds(h.db, [formId]);
    expect(forms[formId]?.privacyNotice).toBe('contact');
  });
});

describe('area amministrativa', () => {
  const patch = (id: string, headers: Record<string, string>, payload: unknown) =>
    h.app.inject({ method: 'PATCH', url: `/forms/${id}`, headers, payload });

  it('401 senza sessione, 403 per la redazione', async () => {
    expect((await h.app.inject({ method: 'GET', url: '/forms' })).statusCode).toBe(401);
    const editor = await signIn(h, { area: 'redazione' });
    expect(
      (await h.app.inject({ method: 'GET', url: '/forms', headers: { cookie: editor.cookie } }))
        .statusCode,
    ).toBe(403);
    expect(
      (await patch(formId, editor.writeHeaders, { privacyNotice: 'contact' })).statusCode,
    ).toBe(403);
  });

  it('l’amministrazione elenca i moduli e cambia il tipo, con una riga nel registro', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    const list = await h.app.inject({
      method: 'GET',
      url: '/forms',
      headers: { cookie: admin.cookie },
    });
    expect(list.statusCode).toBe(200);
    const item = (list.json().items as { id: string; privacyNotice: string }[]).find(
      (f) => f.id === formId,
    );
    expect(item?.privacyNotice).toBe('contact');

    const changed = await patch(formId, admin.writeHeaders, { privacyNotice: 'membership' });
    expect(changed.statusCode).toBe(200);
    expect(changed.json().privacyNotice).toBe('membership');
    const [stored] = await h.db
      .select({ notice: schema.forms.privacyNotice })
      .from(schema.forms)
      .where(eq(schema.forms.id, formId));
    expect(stored?.notice).toBe('membership');

    const audit = await h.db
      .select({ action: schema.auditLog.action, entityId: schema.auditLog.entityId })
      .from(schema.auditLog)
      .where(eq(schema.auditLog.action, 'form.update'));
    expect(audit.map((a) => a.entityId)).toContain(formId);
  });

  it('valore non ammesso: 400; modulo inesistente: 404', async () => {
    const admin = await signIn(h, { email: ADMIN_EMAIL, area: 'impostazioni' });
    expect((await patch(formId, admin.writeHeaders, { privacyNotice: 'altro' })).statusCode).toBe(
      400,
    );
    const missing = '11111111-1111-4111-8111-111111111111';
    expect(
      (await patch(missing, admin.writeHeaders, { privacyNotice: 'contact' })).statusCode,
    ).toBe(404);
  });
});
