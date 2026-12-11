import { z } from 'zod';

/**
 * Schemi della lettura delle compilazioni dei moduli (1F-W6, DR-310, DR-464): sola lettura.
 * L'elenco non porta mai il contenuto; il dettaglio sì, ed ogni consultazione resta nel registro.
 */

export const SUBMISSION_ORIGINS = ['migration', 'live'] as const;

/** Esito della notifica email: inviata, fallita (con codice) o non ancora tentata. */
export const NOTIFICATION_STATUSES = ['sent', 'failed', 'pending'] as const;

/** Elenco chiuso dei motivi di un invio fallito: mai il testo del server di posta. */
export const NOTIFICATION_ERROR_CODES = [
  'disabled',
  'recipient_not_allowed',
  'smtp_connection',
  'smtp_auth',
  'smtp_rejected',
  'unknown',
] as const;

export const submissionListItemSchema = z.object({
  id: z.string(),
  formId: z.string(),
  formTitle: z.string(),
  submittedAt: z.string(),
  origin: z.enum(SUBMISSION_ORIGINS),
  notificationStatus: z.enum(NOTIFICATION_STATUSES),
  notificationError: z.string().nullable(),
});

export const submissionListQuery = z.object({
  formId: z.uuid().optional(),
  /** Date `AAAA-MM-GG`, estremi compresi, nel fuso di Roma. */
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const submissionListSchema = z.object({
  items: z.array(submissionListItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});

export const submissionDetailSchema = submissionListItemSchema.extend({
  payload: z.record(z.string(), z.unknown()),
});

/** Moduli fra cui filtrare l'elenco. */
export const submissionFormOptionSchema = z.object({ id: z.string(), title: z.string() });
export const submissionFormsSchema = z.object({ items: z.array(submissionFormOptionSchema) });

export type SubmissionListItem = z.infer<typeof submissionListItemSchema>;
export type SubmissionList = z.infer<typeof submissionListSchema>;
export type SubmissionDetail = z.infer<typeof submissionDetailSchema>;
export type SubmissionFormOption = z.infer<typeof submissionFormOptionSchema>;
