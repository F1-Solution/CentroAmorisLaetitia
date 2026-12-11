import { z } from 'zod';

/**
 * Avviso privacy di un modulo (DR-468): iscrizione, adesione o contatto.
 * Lo sceglie l'amministrazione per ogni modulo; l'import lo precompila.
 */
export const FORM_PRIVACY_NOTICES = ['enrollment', 'membership', 'contact'] as const;

export const formPrivacyNoticeSchema = z.enum(FORM_PRIVACY_NOTICES);

export type FormPrivacyNotice = z.infer<typeof formPrivacyNoticeSchema>;

/** Etichette italiane dell'area amministrativa. */
export const FORM_PRIVACY_NOTICE_LABELS: Readonly<Record<FormPrivacyNotice, string>> = {
  enrollment: 'Iscrizione',
  membership: 'Adesione',
  contact: 'Contatto',
};

export const adminFormSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  isActive: z.boolean(),
  privacyNotice: formPrivacyNoticeSchema,
});

export const adminFormListSchema = z.object({ items: z.array(adminFormSchema) });

export const updateAdminFormBody = z.object({ privacyNotice: formPrivacyNoticeSchema });

export type AdminForm = z.infer<typeof adminFormSchema>;
