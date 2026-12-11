import { schema } from '@amoris/db';
import { adminFormListSchema, adminFormSchema, updateAdminFormBody } from '@amoris/contracts';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { PERMISSIONS } from '../../auth/permissions.js';
import { errorResponses } from '../../lib/openapiErrors.js';

/** Modulo `forms` dell'area Impostazioni: l'avviso privacy di ogni modulo (DR-468). */

const columns = {
  id: schema.forms.id,
  slug: schema.forms.slug,
  title: schema.forms.title,
  isActive: schema.forms.isActive,
  privacyNotice: schema.forms.privacyNotice,
};

export async function formRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const onRequest = app.requirePermission(PERMISSIONS.siteSettingsWrite);

  typed.get(
    '/forms',
    {
      onRequest,
      schema: {
        tags: ['moduli'],
        summary: 'Elenca i moduli con il tipo di avviso privacy',
        response: { 200: adminFormListSchema, ...errorResponses(401, 403) },
      },
    },
    async (_request, reply) =>
      reply.send({
        items: await app.db.select(columns).from(schema.forms).orderBy(asc(schema.forms.title)),
      }),
  );

  typed.patch(
    '/forms/:id',
    {
      onRequest,
      config: { audit: { action: 'form.update', entityType: 'form' } },
      schema: {
        tags: ['moduli'],
        summary: 'Cambia il tipo di avviso privacy di un modulo',
        params: z.object({ id: z.uuid() }),
        body: updateAdminFormBody,
        response: { 200: adminFormSchema, ...errorResponses(400, 401, 403, 404) },
      },
    },
    async (request, reply) => {
      const [row] = await app.db
        .update(schema.forms)
        .set({ privacyNotice: request.body.privacyNotice, updatedAt: new Date() })
        .where(eq(schema.forms.id, request.params.id))
        .returning(columns);
      if (!row) return reply.callNotFound();
      return reply.send(row);
    },
  );
}
