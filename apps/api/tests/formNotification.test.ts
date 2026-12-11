import { schema } from '@amoris/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import {
  NOTIFICATION_BODY,
  NOTIFICATION_SUBJECT,
  classifyMailError,
  sendNotification,
  type MailMessage,
  type MailSender,
} from '../src/modules/formSubmissions/notification.js';
import { createHarness, testConfig, type Harness } from './_support/harness.js';

/** 1F-W6 T5 (DR-463, parere MI-06 A.6): notifica minima dopo il salvataggio. Trasporto finto, nessuna rete. */

const MAIL = {
  MAIL_ENABLED: 'true',
  SMTP_HOST: 'smtp.esempio.invalid',
  SMTP_PORT: '465',
  SMTP_USER: 'utente-sintetico',
  SMTP_PASSWORD: 'password-sintetica-della-posta',
  MAIL_FROM: 'sito@esempio.invalid',
  MAIL_TO: 'centro@esempio.invalid',
  MAIL_ALLOWED_RECIPIENTS: 'centro@esempio.invalid, altra@esempio.invalid',
};
const PERSONAL_VALUE = 'Mario-Sintetico-Riservato';

class FakeSender implements MailSender {
  readonly sent: MailMessage[] = [];
  failure: unknown = null;
  async sendMail(message: MailMessage): Promise<unknown> {
    if (this.failure) throw this.failure;
    this.sent.push(message);
    return {};
  }
}

const past = () => Date.now() - 10_000;

async function setup(overrides: Record<string, string>, sender: MailSender) {
  const h = await createHarness('api_w6_mail', overrides, { mailSender: sender });
  const [form] = await h.db
    .insert(schema.forms)
    .values({
      slug: 'contatto-sintetico',
      title: 'Titolo Riservato Del Modulo',
      definition: {
        fields: [{ id: 'nome', type: 'text', label: 'Nome', required: true, options: {} }],
      },
    })
    .returning({ id: schema.forms.id });
  return { h, formId: form?.id ?? '' };
}

const submit = (h: Harness) =>
  h.app.inject({
    method: 'POST',
    url: '/forms/contatto-sintetico/submissions',
    payload: { values: { nome: PERSONAL_VALUE }, honeypot: '', startedAt: past() },
  });

const stored = async (h: Harness, formId: string) => {
  await h.app.notifier.idle();
  const [row] = await h.db
    .select()
    .from(schema.formSubmissions)
    .where(eq(schema.formSubmissions.formId, formId));
  return row;
};

describe('invio acceso', () => {
  const sender = new FakeSender();
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => {
    ctx = await setup(MAIL, sender);
  }, 120_000);
  afterAll(async () => {
    await ctx?.h.teardown();
  });

  it('spedisce una email con oggetto e corpo fissi, senza campi né titolo del modulo', async () => {
    const response = await submit(ctx.h);
    expect(response.statusCode).toBe(200);
    const row = await stored(ctx.h, ctx.formId);
    expect(row?.notifiedAt).not.toBeNull();
    expect(row?.notificationError).toBeNull();
    expect(sender.sent).toHaveLength(1);
    const message = sender.sent[0];
    expect(message).toEqual({
      from: 'sito@esempio.invalid',
      to: 'centro@esempio.invalid',
      subject: NOTIFICATION_SUBJECT,
      text: NOTIFICATION_BODY,
    });
    expect(NOTIFICATION_SUBJECT).toBe('Nuova compilazione ricevuta');
    expect(NOTIFICATION_BODY).toBe(
      'È disponibile una nuova richiesta. Accedi all’area riservata per consultarla.',
    );
    const everything = JSON.stringify(message);
    expect(everything).not.toContain(PERSONAL_VALUE);
    expect(everything).not.toContain('Titolo Riservato');
  });

  it('un errore del server SMTP non perde la compilazione né dà 500; resta solo un codice', async () => {
    sender.failure = Object.assign(new Error('535 credenziali SEGRETO-DEL-SERVER'), {
      code: 'EAUTH',
    });
    await ctx.h.db.delete(schema.formSubmissions);
    const response = await submit(ctx.h);
    sender.failure = null;
    expect(response.statusCode).toBe(200);
    const row = await stored(ctx.h, ctx.formId);
    expect(row?.payload).toEqual({ nome: PERSONAL_VALUE });
    expect(row?.notifiedAt).toBeNull();
    expect(row?.notificationError).toBe('smtp_auth');
    expect(JSON.stringify(row)).not.toContain('SEGRETO-DEL-SERVER');
  });

  it('un guasto sincrono del trasporto è contenuto allo stesso modo', async () => {
    sender.failure = 'non un errore';
    await ctx.h.db.delete(schema.formSubmissions);
    const response = await submit(ctx.h);
    sender.failure = null;
    expect(response.statusCode).toBe(200);
    expect((await stored(ctx.h, ctx.formId))?.notificationError).toBe('unknown');
  });
});

describe('invio spento (predefinito)', () => {
  const sender = new FakeSender();
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => {
    ctx = await setup({}, sender);
  }, 120_000);
  afterAll(async () => {
    await ctx?.h.teardown();
  });

  it('non invia nulla e registra il codice «disabled»', async () => {
    expect((await submit(ctx.h)).statusCode).toBe(200);
    const row = await stored(ctx.h, ctx.formId);
    expect(sender.sent).toHaveLength(0);
    expect(row?.notificationError).toBe('disabled');
    expect(row?.notifiedAt).toBeNull();
  });
});

describe('destinatario non ammesso e classificazione', () => {
  it('sendNotification rifiuta un destinatario fuori dall’elenco, anche se la configurazione lo lasciasse passare', async () => {
    const sender = new FakeSender();
    const ctx = await setup({}, sender);
    try {
      const [row] = await ctx.h.db
        .insert(schema.formSubmissions)
        .values({ formId: ctx.formId, submittedAt: new Date(), origin: 'live', payload: {} })
        .returning({ id: schema.formSubmissions.id });
      const config = {
        ...testConfig('postgres://x/x'),
        MAIL_ENABLED: true,
        MAIL_TO: 'estraneo@esempio.invalid',
        MAIL_FROM: 'sito@esempio.invalid',
        MAIL_ALLOWED_RECIPIENTS: ['centro@esempio.invalid'],
      };
      await sendNotification({ db: ctx.h.db, config, sender, log: ctx.h.app.log }, row?.id ?? '');
      expect(sender.sent).toHaveLength(0);
      const [after] = await ctx.h.db.select().from(schema.formSubmissions);
      expect(after?.notificationError).toBe('recipient_not_allowed');
    } finally {
      await ctx.h.teardown();
    }
  }, 120_000);

  it('codici fissi dagli errori di nodemailer', () => {
    const code = (c: string, extra: object = {}) =>
      classifyMailError(Object.assign(new Error('x'), { code: c, ...extra }));
    expect(code('ECONNECTION')).toBe('smtp_connection');
    expect(code('ETIMEDOUT')).toBe('smtp_connection');
    expect(code('ESOCKET')).toBe('smtp_connection');
    expect(code('ETLS')).toBe('smtp_connection');
    expect(code('EAUTH')).toBe('smtp_auth');
    expect(code('EENVELOPE')).toBe('smtp_rejected');
    expect(code('EMESSAGE', { responseCode: 550 })).toBe('smtp_rejected');
    expect(code('ALTRO')).toBe('unknown');
    expect(classifyMailError(null)).toBe('unknown');
  });
});

describe('configurazione della posta', () => {
  const base = {
    DATABASE_URL: 'postgres://finto:finto@localhost:5432/finto',
    IP_HASH_SALT: 'sale-sintetico-per-i-test-abbastanza-lungo',
    CSRF_SECRET: 'segreto-sintetico-per-i-test-abbastanza-lungo',
    TOTP_ENCRYPTION_KEY: 'cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd',
  };

  it('spenta per default, anche con le variabili vuote', () => {
    const config = loadConfig({ ...base, MAIL_ENABLED: '', SMTP_HOST: '', MAIL_TO: '' });
    expect(config.MAIL_ENABLED).toBe(false);
    expect(config.MAIL_ALLOWED_RECIPIENTS).toEqual([]);
  });

  it('accesa chiede tutte le variabili e dice quali mancano', () => {
    expect(() => loadConfig({ ...base, MAIL_ENABLED: 'true' })).toThrow(/SMTP_HOST/);
    expect(() => loadConfig({ ...base, MAIL_ENABLED: 'true' })).toThrow(/MAIL_ALLOWED_RECIPIENTS/);
  });

  it('rifiuta all’avvio un MAIL_TO fuori dall’elenco dei destinatari ammessi', () => {
    expect(() => loadConfig({ ...base, ...MAIL, MAIL_TO: 'estraneo@esempio.invalid' })).toThrow(
      /MAIL_TO/,
    );
  });

  it('accetta una configurazione completa e non stampa la password negli errori', () => {
    const config = loadConfig({ ...base, ...MAIL });
    expect(config.MAIL_ENABLED).toBe(true);
    expect(config.MAIL_ALLOWED_RECIPIENTS).toEqual([
      'centro@esempio.invalid',
      'altra@esempio.invalid',
    ]);
    try {
      loadConfig({ ...base, ...MAIL, MAIL_TO: 'estraneo@esempio.invalid' });
    } catch (error) {
      expect(String(error)).not.toContain(MAIL.SMTP_PASSWORD);
    }
  });
});
