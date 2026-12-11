import { schema, type Database } from '@amoris/db';
import type { NOTIFICATION_ERROR_CODES } from '@amoris/contracts';
import { eq } from 'drizzle-orm';
import nodemailer from 'nodemailer';
import type { Config } from '../../config.js';

/**
 * Notifica email dopo il salvataggio di una compilazione (ADR-010 §4.3, DR-463): oggetto e corpo fissi
 * del parere MI-06 A.6, senza campi né nomi, a una sola casella configurata e ammessa.
 */

export const NOTIFICATION_SUBJECT = 'Nuova compilazione ricevuta';
export const NOTIFICATION_BODY =
  'È disponibile una nuova richiesta. Accedi all’area riservata per consultarla.';

export type NotificationErrorCode = (typeof NOTIFICATION_ERROR_CODES)[number];

export interface MailMessage {
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

/** Quello che serve del trasporto: i test ne passano uno finto, nessuna rete. */
export interface MailSender {
  sendMail(message: MailMessage): Promise<unknown>;
}

interface Logger {
  warn(object: Record<string, unknown>, message: string): void;
}

export interface NotifyDeps {
  readonly db: Database;
  readonly config: Config;
  readonly sender: MailSender | undefined;
  readonly log: Logger;
}

const CONNECTION_CODES = new Set([
  'ECONNECTION',
  'ETIMEDOUT',
  'ESOCKET',
  'ETLS',
  'EDNS',
  'ECONNREFUSED',
]);

/** Dall'errore del trasporto a un codice dell'elenco fisso: il testo del server non entra mai. */
export function classifyMailError(error: unknown): NotificationErrorCode {
  if (typeof error !== 'object' || error === null) return 'unknown';
  const { code, responseCode } = error as { code?: unknown; responseCode?: unknown };
  if (typeof code === 'string') {
    if (CONNECTION_CODES.has(code)) return 'smtp_connection';
    if (code === 'EAUTH') return 'smtp_auth';
    if (code === 'EENVELOPE') return 'smtp_rejected';
  }
  if (typeof responseCode === 'number' && responseCode >= 500) return 'smtp_rejected';
  return 'unknown';
}

/** Trasporto SMTP con TLS obbligatorio: implicito sulla 465, altrimenti STARTTLS richiesto. */
export function createSmtpSender(config: Config): MailSender {
  return nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_PORT === 465,
    requireTLS: true,
    auth: { user: config.SMTP_USER ?? '', pass: config.SMTP_PASSWORD ?? '' },
    tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

async function recordOutcome(
  db: Database,
  id: string,
  outcome: { notifiedAt: Date } | { notificationError: NotificationErrorCode },
): Promise<void> {
  await db.update(schema.formSubmissions).set(outcome).where(eq(schema.formSubmissions.id, id));
}

/** Decide, invia e registra l'esito. Non lancia mai: un guasto qui non deve toccare la compilazione. */
export async function sendNotification(deps: NotifyDeps, submissionId: string): Promise<void> {
  const { db, config, sender, log } = deps;
  try {
    const to = config.MAIL_TO;
    const from = config.MAIL_FROM;
    if (!config.MAIL_ENABLED || !sender || !to || !from) {
      return await recordOutcome(db, submissionId, { notificationError: 'disabled' });
    }
    if (!config.MAIL_ALLOWED_RECIPIENTS.includes(to.toLowerCase())) {
      return await recordOutcome(db, submissionId, { notificationError: 'recipient_not_allowed' });
    }
    try {
      await sender.sendMail({ from, to, subject: NOTIFICATION_SUBJECT, text: NOTIFICATION_BODY });
    } catch (error) {
      const code = classifyMailError(error);
      log.warn({ code }, 'notifica della compilazione non inviata');
      return await recordOutcome(db, submissionId, { notificationError: code });
    }
    await recordOutcome(db, submissionId, { notifiedAt: new Date() });
  } catch {
    log.warn({ code: 'record_failed' }, 'esito della notifica non registrato');
  }
}

/** Invii fuori dalla risposta al visitatore; `idle` serve alle prove e allo spegnimento ordinato. */
export interface Notifier {
  enqueue(submissionId: string): void;
  idle(): Promise<void>;
}

export function createNotifier(deps: NotifyDeps): Notifier {
  const pending = new Set<Promise<void>>();
  return {
    enqueue(submissionId) {
      const job = sendNotification(deps, submissionId).finally(() => pending.delete(job));
      pending.add(job);
    },
    async idle() {
      while (pending.size > 0) await Promise.all([...pending]);
    },
  };
}
