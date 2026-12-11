import type { SubmissionFilters, SubmissionItem } from './types';
import { PAGE_SIZE } from './types';

/** Nome del permesso che apre la schermata (DR-464). */
export const SUBMISSIONS_PERMISSION = 'submissions.read';

export function buildListPath(filters: SubmissionFilters, page: number): string {
  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (filters.formId) query.set('formId', filters.formId);
  if (filters.fromDay) query.set('from', filters.fromDay);
  if (filters.toDay) query.set('to', filters.toDay);
  return `/submissions?${query.toString()}`;
}

export const originLabel = (origin: SubmissionItem['origin']): string =>
  origin === 'live' ? 'Dal sito' : 'Importata';

/** Codici fissi dell'API: mai il testo del server di posta. */
const ERROR_LABELS: Readonly<Record<string, string>> = {
  disabled: 'Invio spento',
  recipient_not_allowed: 'destinatario non ammesso',
  smtp_connection: 'connessione al server di posta',
  smtp_auth: 'accesso al server di posta',
  smtp_rejected: 'messaggio rifiutato dal server di posta',
  unknown: 'motivo non noto',
};

export function notificationLabel(item: SubmissionItem): string {
  if (item.notificationStatus === 'sent') return 'Inviata';
  if (item.notificationStatus === 'pending') return 'Non ancora tentata';
  const code = item.notificationError ?? 'unknown';
  if (code === 'disabled') return ERROR_LABELS['disabled'] ?? 'Invio spento';
  return `Non riuscita: ${ERROR_LABELS[code] ?? ERROR_LABELS['unknown']}`;
}

/** Un valore del contenuto come testo: stringhe, elenchi e sotto-campi di nome o indirizzo. */
export function valueText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(valueText).join(', ');
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>)
      .map(valueText)
      .filter((part) => part !== '')
      .join(' ');
  }
  return value === null || value === undefined ? '' : String(value);
}
