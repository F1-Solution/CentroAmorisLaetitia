import { schema, type Database } from '@amoris/db';
import type { SubmissionDetail, SubmissionList, SubmissionListItem } from '@amoris/contracts';
import { and, count, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';

/** Lettura delle compilazioni (1F-W6, DR-310): il chiamante scrive il registro delle consultazioni. */

export interface ListFilters {
  readonly formId?: string | undefined;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly page: number;
  readonly pageSize: number;
}

const { formSubmissions: s, forms: f } = schema;

/** Stato della notifica dalle due colonne: inviata, fallita con codice, oppure mai tentata. */
function statusOf(row: {
  notifiedAt: Date | null;
  notificationError: string | null;
}): Pick<SubmissionListItem, 'notificationStatus' | 'notificationError'> {
  if (row.notifiedAt) return { notificationStatus: 'sent', notificationError: null };
  if (row.notificationError)
    return { notificationStatus: 'failed', notificationError: row.notificationError };
  return { notificationStatus: 'pending', notificationError: null };
}

/** Estremi compresi, nel fuso di Roma. */
function conditions(filters: ListFilters): SQL[] {
  const where: SQL[] = [];
  if (filters.formId) where.push(eq(s.formId, filters.formId));
  if (filters.from) {
    where.push(
      gte(s.submittedAt, sql`(${filters.from}::date)::timestamp AT TIME ZONE 'Europe/Rome'`),
    );
  }
  if (filters.to) {
    where.push(
      lt(s.submittedAt, sql`((${filters.to}::date) + 1)::timestamp AT TIME ZONE 'Europe/Rome'`),
    );
  }
  return where;
}

export async function listSubmissions(db: Database, filters: ListFilters): Promise<SubmissionList> {
  const where = and(...conditions(filters));
  const [totalRow] = await db.select({ total: count() }).from(s).where(where);
  const rows = await db
    .select({
      id: s.id,
      formId: s.formId,
      formTitle: f.title,
      submittedAt: s.submittedAt,
      origin: s.origin,
      notifiedAt: s.notifiedAt,
      notificationError: s.notificationError,
    })
    .from(s)
    .innerJoin(f, eq(f.id, s.formId))
    .where(where)
    .orderBy(desc(s.submittedAt), desc(s.id))
    .limit(filters.pageSize)
    .offset((filters.page - 1) * filters.pageSize);
  return {
    items: rows.map((row) => ({
      id: row.id,
      formId: row.formId,
      formTitle: row.formTitle,
      submittedAt: row.submittedAt.toISOString(),
      origin: row.origin,
      ...statusOf(row),
    })),
    total: totalRow?.total ?? 0,
    page: filters.page,
    pageSize: filters.pageSize,
  };
}

export async function getSubmission(db: Database, id: string): Promise<SubmissionDetail | null> {
  const [row] = await db
    .select({
      id: s.id,
      formId: s.formId,
      formTitle: f.title,
      submittedAt: s.submittedAt,
      origin: s.origin,
      payload: s.payload,
      notifiedAt: s.notifiedAt,
      notificationError: s.notificationError,
    })
    .from(s)
    .innerJoin(f, eq(f.id, s.formId))
    .where(eq(s.id, id));
  if (!row) return null;
  return {
    id: row.id,
    formId: row.formId,
    formTitle: row.formTitle,
    submittedAt: row.submittedAt.toISOString(),
    origin: row.origin,
    payload: (row.payload ?? {}) as Record<string, unknown>,
    ...statusOf(row),
  };
}

export async function listFormOptions(db: Database): Promise<{ id: string; title: string }[]> {
  return db.select({ id: f.id, title: f.title }).from(f).orderBy(f.title);
}
