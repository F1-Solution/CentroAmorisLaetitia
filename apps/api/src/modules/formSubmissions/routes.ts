import { paymentUrl } from './payment.js';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { schema } from '@amoris/db';
import { errorResponses } from '../../lib/openapiErrors.js';
import { anonymousLimit } from '../../lib/anonymousLimit.js';
import { hashAddress } from '../../lib/crypto.js';
import {
  evaluateSubmissionAttempts,
  numericOption,
  parseDefinitionFields,
  paymentFieldVisible,
  schemaForForm,
} from './service.js';

const submissionBody = z.object({
  /** Una coppia per campo della definizione: l'identificativo è quello della definizione. */
  values: z
    .record(
      z.string(),
      // Testo, scelte multiple, o sotto-campi di nome, email confermata e indirizzo (DR-133).
      z.union([z.string(), z.array(z.string()), z.record(z.string(), z.string().max(5000))]),
    )
    .default({}),
  /** Campo esca: un invio automatico lo compila, una persona non lo vede (ADR-010 §4.4). */
  honeypot: z.string().max(500).optional().default(''),
  /** Istante di caricamento del form, in millisecondi: la marca temporale minima. */
  startedAt: z.number().int().nullable().optional().default(null),
});

const submissionResponse = z.object({
  ok: z.literal(true),
  confirmationMessage: z.string(),
  payment: z.object({
    required: z.boolean(),
    amount: z.number().nullable(),
    url: z.string().nullable(),
  }),
});

/**
 * `POST /forms/{slug}/submissions` (ADR-010 §4.3): un solo endpoint, convalida
 * generata dalla definizione, scrittura **prima** della notifica, che parte
 * fuori dalla risposta e solo con `MAIL_ENABLED=true` (DR-463).
 */
export async function formSubmissionRoutes(app: FastifyInstance): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    '/forms/:slug/submissions',
    {
      // Nessuna sessione da proteggere: è una rotta anonima, come l'accesso.
      config: {
        csrf: false as const,
        // Rifiuti anonimi senza righe di registro né scritture a database (R6).
        auditRefusals: false as const,
        rateLimit: anonymousLimit(app.config.HTTP_ANON_WRITES_PER_MINUTE),
      },
      schema: {
        tags: ['pubblico'],
        summary:
          'Invia una compilazione di un form pubblico, salvata e poi notificata con un avviso minimo (DR-463)',
        params: z.object({ slug: z.string().min(1).max(200) }),
        body: submissionBody,
        response: { 200: submissionResponse, ...errorResponses(400, 404, 429) },
      },
    },
    async (request, reply) => {
      const [form] = await app.db
        .select({
          id: schema.forms.id,
          title: schema.forms.title,
          definition: schema.forms.definition,
          confirmationMessage: schema.forms.confirmationMessage,
          requiresPayment: schema.forms.requiresPayment,
        })
        .from(schema.forms)
        .where(and(eq(schema.forms.slug, request.params.slug), eq(schema.forms.isActive, true)))
        .limit(1);
      if (!form) return reply.callNotFound();

      // Campo esca compilato: risposta generica, nessuna scrittura (ADR-010 §4.4).
      if (request.body.honeypot.trim() !== '') {
        return reply.code(400).send({
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Controlla i dati e riprova.',
            requestId: request.id,
          },
        });
      }
      const minMs = app.config.FORM_SUBMIT_MIN_SECONDS * 1000;
      if (request.body.startedAt === null || Date.now() - request.body.startedAt < minMs) {
        return reply.code(400).send({
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Controlla i dati e riprova.',
            requestId: request.id,
          },
        });
      }

      const ipHash = hashAddress(request.ip, app.config.IP_HASH_SALT);
      const blocked = await evaluateSubmissionAttempts(app.db, app.config, form.id, ipHash);
      if (blocked) {
        return reply.code(429).send({
          error: {
            code: 'TOO_MANY_REQUESTS',
            message: 'Troppi tentativi: riprova più tardi.',
            requestId: request.id,
          },
        });
      }

      const fields = parseDefinitionFields(form.definition);
      const parsed = schemaForForm(fields, request.body.values).safeParse(request.body.values);
      if (!parsed.success) {
        return reply.code(400).send({
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Controlla i dati e riprova.',
            requestId: request.id,
            details: parsed.error.issues.map((issue) => ({
              path: issue.path.join('.'),
              message: issue.message,
            })),
          },
        });
      }

      const [saved] = await app.db
        .insert(schema.formSubmissions)
        .values({
          formId: form.id,
          submittedAt: new Date(),
          origin: 'live',
          payload: parsed.data,
          ipHash,
          userAgent:
            typeof request.headers['user-agent'] === 'string'
              ? request.headers['user-agent'].slice(0, 500)
              : null,
        })
        .returning({ id: schema.formSubmissions.id });
      // La notifica parte dopo il salvataggio e fuori dalla risposta: un suo guasto non tocca il visitatore.
      if (saved) app.notifier.enqueue(saved.id);

      const paymentField = fields.find((field) => field.type === 'payment-single');
      const amount = paymentField
        ? (numericOption(paymentField.options, 'amount') ??
          numericOption(paymentField.options, 'price'))
        : null;
      // Il pagamento vale solo se il suo campo è visibile con le scelte fatte (es. non con il bonifico).
      const paymentRequired =
        form.requiresPayment && paymentFieldVisible(fields, request.body.values);

      return reply.send({
        ok: true,
        confirmationMessage: form.confirmationMessage ?? 'Richiesta inviata.',
        payment: {
          required: paymentRequired,
          amount: paymentRequired ? amount : null,
          // Solo dopo l'invio, come nella sorgente: il conto non compare nella pagina.
          url: paymentRequired ? paymentUrl(form.definition, amount, form.title) : null,
        },
      });
    },
  );
}
