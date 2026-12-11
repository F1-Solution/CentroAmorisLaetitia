import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  submissionDetailSchema,
  submissionFormsSchema,
  submissionListQuery,
  submissionListSchema,
} from '@amoris/contracts';
import { writeAudit, type AuditEntry } from '../../auth/audit.js';
import { PERMISSIONS } from '../../auth/permissions.js';
import { hashAddress } from '../../lib/crypto.js';
import { errorResponses } from '../../lib/openapiErrors.js';
import { getSubmission, listFormOptions, listSubmissions } from './service.js';

export const SUBMISSION_ACTIONS = {
  list: 'submissions.list',
  read: 'submissions.read',
} as const;

/** Chi consulta e in quale veste, come fa l'hook delle modifiche. */
function actorOf(app: FastifyInstance, request: FastifyRequest): AuditEntry {
  const auth = request.auth;
  const role = auth?.rolesHeld.find((held) => held.roleId === auth.activeRoleId);
  return {
    action: '',
    actorUserId: auth?.user.userId ?? null,
    actorLabel: auth?.user.fullName ?? null,
    ipHash: hashAddress(request.ip, app.config.IP_HASH_SALT),
    sessionId: auth?.sessionId ?? null,
    actorRoleId: auth?.activeRoleId ?? null,
    actorRoleLabel: role?.label ?? null,
    actorArea: auth?.activeArea ?? null,
  };
}

/**
 * Modulo `submissions`, area Impostazioni, permesso `submissions.read` (DR-464): sola lettura.
 * Il GET non passa dall'hook del registro: ogni consultazione scrive la riga da sé, con soli identificativi,
 * e prima di rispondere, così che nessun contenuto esca senza traccia.
 */
export async function submissionRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const onRequest = app.requirePermission(PERMISSIONS.submissionsRead);
  // Dati personali: nessuna risposta del modulo resta in cache.
  app.addHook('onSend', async (_request, reply) => {
    void reply.header('Cache-Control', 'no-store');
  });

  typed.get(
    '/submissions',
    {
      onRequest,
      schema: {
        tags: ['compilazioni'],
        summary: 'Elenco delle compilazioni dei moduli, senza contenuto (sola lettura)',
        querystring: submissionListQuery,
        response: { 200: submissionListSchema, ...errorResponses(400, 401, 403) },
      },
    },
    async (request, reply) => {
      const list = await listSubmissions(app.db, request.query);
      await writeAudit(app.db, {
        ...actorOf(app, request),
        action: SUBMISSION_ACTIONS.list,
        entityType: 'form_submission',
        detail: {
          formIds: [...new Set(list.items.map((item) => item.formId))],
          submissionIds: list.items.map((item) => item.id),
        },
      });
      return reply.send(list);
    },
  );

  typed.get(
    '/submissions/forms',
    {
      onRequest,
      schema: {
        tags: ['compilazioni'],
        summary: 'Moduli fra cui filtrare le compilazioni',
        response: { 200: submissionFormsSchema, ...errorResponses(401, 403) },
      },
    },
    async (_request, reply) => reply.send({ items: await listFormOptions(app.db) }),
  );

  typed.get(
    '/submissions/:id',
    {
      onRequest,
      schema: {
        tags: ['compilazioni'],
        summary: 'Dettaglio di una compilazione, con il contenuto (sola lettura)',
        params: z.object({ id: z.uuid() }),
        response: { 200: submissionDetailSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => {
      const detail = await getSubmission(app.db, request.params.id);
      if (!detail) return reply.callNotFound();
      await writeAudit(app.db, {
        ...actorOf(app, request),
        action: SUBMISSION_ACTIONS.read,
        entityType: 'form_submission',
        entityId: detail.id,
        detail: { formId: detail.formId },
      });
      return reply.send(detail);
    },
  );
}
