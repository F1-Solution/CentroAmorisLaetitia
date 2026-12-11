import { schema, type Database } from '@amoris/db';
import { and, isNotNull, lte, or, sql } from 'drizzle-orm';

/** Digest di indirizzo e browser delle compilazioni: 7 giorni dall'invio (DR-461, parere MI-06 3a). */
export const DIGEST_RETENTION_DAYS = 7;
/** Righe del registro: 6 mesi dall'evento (DR-465, parere MI-06 3c). */
export const AUDIT_RETENTION_MONTHS = 6;

export interface RetentionResult {
  readonly digests: number;
  readonly auditRows: number;
}

/**
 * Scadenze delle compilazioni e del registro: le compilazioni non si cancellano mai (DR-461),
 * solo i loro digest; il registro perde le righe oltre i 6 mesi. Restituisce soli conteggi.
 */
export async function purgeExpiredData(
  db: Database,
  now: Date = new Date(),
): Promise<RetentionResult> {
  const digestCutoff = new Date(now.getTime() - DIGEST_RETENTION_DAYS * 86_400_000);
  // Mesi di calendario calcolati dal database: niente trabocco dei giorni come con setUTCMonth.
  const auditCutoff = sql`${now.toISOString()}::timestamptz - make_interval(months => ${AUDIT_RETENTION_MONTHS})`;

  const cleared = await db
    .update(schema.formSubmissions)
    .set({ ipHash: null, userAgent: null })
    .where(
      and(
        lte(schema.formSubmissions.submittedAt, digestCutoff),
        or(isNotNull(schema.formSubmissions.ipHash), isNotNull(schema.formSubmissions.userAgent)),
      ),
    );
  const audit = await db
    .delete(schema.auditLog)
    .where(lte(schema.auditLog.occurredAt, auditCutoff));
  // Solo il conteggio delle righe toccate: nessun elenco di id caricato in memoria.
  return { digests: cleared.count, auditRows: audit.count };
}
