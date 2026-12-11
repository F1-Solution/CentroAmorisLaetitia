import { MEDIA_ERROR_STATUS, mediaMessages } from '@amoris/contracts';
import { createDatabase, type Database } from '@amoris/db';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyLoggerOptions,
} from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  hasZodFastifySchemaValidationErrors,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AdminArea } from './auth/areas.js';
import { mediaLimitsOf, type Config } from './config.js';
import { configureImageEngine } from './lib/imageEngine.js';
import { addressPrefix, hashAddress } from './lib/crypto.js';
import { createObjectStore, type ObjectStore } from './lib/objectStore.js';
import { createMediaRuntime, type MediaRuntime } from './modules/media/runtime.js';
import { accountRoutes } from './modules/accounts/routes.js';
import { authRoutes } from './modules/auth/routes.js';
import { contentRoutes } from './modules/content/routes.js';
import {
  isMediaStoreRoute,
  isMediaUploadRoute,
  maxMediaBytes,
  mediaMultipartError,
} from './modules/media/multipartErrors.js';
import { isStoreTimeout, loggableError, storeErrorFields } from './modules/media/storeErrorLog.js';
import { serializeLogError } from './lib/errorLog.js';
import { mediaRoutes } from './modules/media/routes.js';
import { removeLeftoverScrubDirs } from './modules/media/scrub.js';
import { menuRoutes } from './modules/menu/routes.js';
import { formSubmissionRoutes } from './modules/formSubmissions/routes.js';
import {
  createNotifier,
  createSmtpSender,
  type MailSender,
  type Notifier,
} from './modules/formSubmissions/notification.js';
import { publicMediaRoutes, publicRoutes } from './modules/public/routes.js';
import { redirectRoutes } from './modules/redirects/routes.js';
import { roleRoutes } from './modules/roles/routes.js';
import { seoRoutes } from './modules/seo/routes.js';
import { formRoutes } from './modules/forms/routes.js';
import { settingsRoutes } from './modules/settings/routes.js';
import { termRoutes } from './modules/terms/routes.js';
import { auditRoutes } from './modules/audit/routes.js';
import { submissionRoutes } from './modules/submissions/routes.js';
import { registerAuditHook } from './plugins/audit.js';
import { registerAuth } from './plugins/auth.js';
import { registerCsrf } from './plugins/csrf.js';
import './plugins/routeConfig.js';
import { documentRoutes } from './modules/documents/routes.js';
import { sliderRoutes } from './modules/sliders/routes.js';
import { healthRoutes } from './routes/health.js';

declare module 'fastify' {
  interface FastifyInstance {
    db: Database;
    config: Config;
    objectStore: ObjectStore;
    mediaRuntime: MediaRuntime;
    notifier: Notifier;
  }
}

export type App = FastifyInstance & { withTypeProvider: unknown };

/**
 * Registra un modulo dichiarando l'area a cui appartiene (`design-system.md`
 * §7.2). L'area finisce nella configurazione di **ogni** rotta del modulo senza
 * che le rotte la ripetano: un modulo sta in una sola area, e scriverlo su ogni
 * rotta vorrebbe dire soltanto poterlo scrivere diverso una volta.
 *
 * `plugins/auth.ts` la legge e rifiuta le richieste che arrivano da un'altra
 * area, anche quando il permesso ci sarebbe (DR-067).
 */
async function registerArea(
  app: FastifyInstance,
  area: AdminArea,
  ...modules: readonly ((scoped: FastifyInstance) => Promise<void>)[]
): Promise<void> {
  await app.register(async (scoped) => {
    scoped.addHook('onRoute', (route) => {
      route.config = { ...route.config, area };
    });
    for (const module of modules) await scoped.register(module);
  });
}

export interface BuildOptions {
  /** Archivio a oggetti alternativo: i test non parlano con un bucket vero. */
  readonly objectStore?: ObjectStore;
  /** Destinazione alternativa dei log: le prove la catturano per cercarvi dati che non devono esserci. */
  readonly logStream?: NodeJS.WritableStream;
  /** Trasporto di posta alternativo: le prove non aprono connessioni SMTP. */
  readonly mailSender?: MailSender;
}

/**
 * Costruisce il servizio. Separato dall'avvio perché i test devono poterlo
 * creare senza aprire una porta.
 *
 * L'ordine in cui si registra non è indifferente:
 *  1. i cookie, altrimenti la sessione non si legge;
 *  2. il riconoscimento della sessione, che riempie `request.auth`;
 *  3. il controllo anti-CSRF, che ha bisogno del token di sessione del passo 2;
 *  4. l'hook del registro delle operazioni, che vuole sapere chi ha agito.
 */
/**
 * Percorso del campo che non va, letto dall'errore che la libreria di
 * validazione allega. Il tipo di quel campo non è dichiarato, quindi si
 * verifica invece di darlo per buono: un percorso mancante vale quanto un
 * percorso vuoto, e non deve far fallire la risposta d'errore.
 */
function pathOfZodIssue(issue: unknown): string {
  if (typeof issue !== 'object' || issue === null) return '';
  const path = (issue as { path?: unknown }).path;
  return Array.isArray(path) ? path.join('.') : '';
}

/** Pino accetta qualunque valore; il tipo di Fastify pretende messaggio e traccia, che un errore di query non deve avere. */
type LogErrSerializer = NonNullable<NonNullable<FastifyLoggerOptions['serializers']>['err']>;

type LogReqSerializer = NonNullable<NonNullable<FastifyLoggerOptions['serializers']>['req']>;
type LogResSerializer = NonNullable<NonNullable<FastifyLoggerOptions['serializers']>['res']>;

export async function buildApp(config: Config, options: BuildOptions = {}) {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      // Nei log non entrano intestazioni di autenticazione né cookie.
      redact: ['req.headers.authorization', 'req.headers.cookie'],
      // Un errore di query entra ridotto a nome, codice e vincolo: mai query, parametri o valori.
      // DR-390: della richiesta solo metodo, percorso senza query e digest con sale dell'IP; della risposta l'esito.
      serializers: {
        err: serializeLogError as LogErrSerializer,
        req: ((request: { method?: string; url?: string; ip?: string }) => ({
          method: request.method,
          path: (request.url ?? '').split(/[?#]/)[0],
          ipHash: hashAddress(request.ip, config.IP_HASH_SALT)?.toString('hex'),
        })) as LogReqSerializer,
        res: ((reply: { statusCode?: number }) => ({
          statusCode: reply.statusCode,
        })) as LogResSerializer,
      },
      // Senza il nome della macchina: nel log restano solo i dati di DR-390.
      base: { pid: process.pid },
      ...(options.logStream ? { stream: options.logStream } : {}),
    },
    // Il proxy davanti è Caddy (ADR-003): ci si fida di `X-Forwarded-For` solo da lui, mai di default.
    trustProxy: config.TRUSTED_PROXY.length > 0 ? config.TRUSTED_PROXY : false,
  }).withTypeProvider<ZodTypeProvider>();

  // Zod come unica fonte di verità: validazione, tipi e OpenAPI (ADR-001 §3).
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const { db, close } = createDatabase({ url: config.DATABASE_URL });
  app.decorate('db', db);
  app.decorate('config', config);
  app.decorate('objectStore', options.objectStore ?? createObjectStore(config));
  configureImageEngine(config);
  app.decorate('mediaRuntime', createMediaRuntime(config));
  // Le copie dei file lasciate da una pulizia interrotta si cancellano all'avvio (L2).
  await removeLeftoverScrubDirs(app.log);
  const notifier = createNotifier({
    db,
    config,
    sender: options.mailSender ?? (config.MAIL_ENABLED ? createSmtpSender(config) : undefined),
    log: app.log,
  });
  app.decorate('notifier', notifier);
  app.addHook('onClose', async () => {
    // Un invio ancora in corso si lascia finire, ma senza tenere ferma la chiusura oltre 10 secondi.
    await Promise.race([
      notifier.idle(),
      new Promise((resolve) => setTimeout(resolve, 10_000).unref()),
    ]);
    await close();
  });

  /**
   * I metodi si dichiarano, e non è una formalità: la libreria, senza `methods`,
   * ne ammette **tre** — `GET`, `HEAD`, `POST` — e il browser rifiuta ogni
   * scrittura che non sia una creazione **prima di inviarla**. Fino al
   * 2026-09-23 era così, e dall'interfaccia ogni salvataggio falliva con
   * «non è stato possibile contattare il servizio», che era letteralmente vero.
   *
   * Le prove del servizio non potevano accorgersene: chiamano l'applicazione in
   * processo, dove il CORS non entra in gioco. Ora c'è una prova che interroga
   * il preflight, che è l'unico modo di vederlo senza un browser.
   */
  await app.register(cors, {
    origin: config.CORS_ORIGINS.length > 0 ? config.CORS_ORIGINS : false,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(cookie);
  await app.register(multipart, {
    limits: { fileSize: maxMediaBytes(mediaLimitsOf(config)), files: 1 },
  });
  /**
   * ADR-007 §3.1 controllo 8, prima metà: un tetto complessivo per indirizzo.
   * Il conteggio per account e il ritardo progressivo stanno nel modulo `auth`,
   * perché hanno bisogno di sapere **chi** sta tentando.
   */
  await app.register(rateLimit, {
    global: false,
    max: 300,
    timeWindow: '1 minute',
    // Per prefisso /64 per IPv6, come il digest a registro (R8).
    keyGenerator: (request) => addressPrefix(request.ip),
  });

  registerAuth(app);
  registerCsrf(app);
  registerAuditHook(app);

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'API del Centro per la Famiglia Amoris Laetitia',
        description:
          'Specifica generata dagli schemi Zod delle rotte: non è scritta a mano e non può divergere dal codice.',
        version: '0.2.0',
      },
      servers: [{ url: '/api', description: 'dietro il reverse proxy' }],
      tags: [
        { name: 'stato', description: 'Stato del servizio e delle sue dipendenze' },
        { name: 'autenticazione', description: 'Accesso, sessioni, password' },
        { name: 'contenuti', description: 'Pagine e articoli' },
        { name: 'tassonomie', description: 'Categorie e tag' },
        { name: 'media', description: 'Archivio dei file' },
        { name: 'menu', description: 'Voci di navigazione' },
        { name: 'seo', description: 'Template globali e sovrascritture' },
        { name: 'redirect', description: 'Reindirizzamenti, che sono dati' },
        { name: 'ruoli', description: 'Elenco dei ruoli, di sola lettura' },
        { name: 'impostazioni', description: 'Impostazioni globali del sito' },
        { name: 'account', description: 'Persone e permessi' },
        { name: 'registro', description: 'Registro delle operazioni, di sola lettura' },
        { name: 'compilazioni', description: 'Compilazioni dei moduli, di sola lettura' },
        { name: 'moduli', description: 'Avviso privacy di ogni modulo' },
        { name: 'pubblico', description: 'Lettura senza accesso, per il sito pubblico' },
      ],
    },
    transform: jsonSchemaTransform,
  });

  app.get('/openapi.json', { schema: { hide: true } }, async () => app.swagger());

  app.setErrorHandler((caught: FastifyError, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(caught)) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'La richiesta non è valida.',
          details: caught.validation.map((issue) => ({
            path: issue.instancePath || pathOfZodIssue(issue.params.issue),
            message: issue.message ?? 'valore non valido',
          })),
          requestId: request.id,
        },
      });
    }

    const media = mediaMultipartError(
      caught,
      config,
      isMediaUploadRoute(request.method, request.routeOptions.url),
    );
    if (media) {
      return reply.code(media.status).send({
        error: { code: media.code, message: media.message, requestId: request.id },
      });
    }

    // L'archivio che non risponde in tempo sulle rotte dei media è un rifiuto 503 spiegato (W6-6).
    if (isMediaStoreRoute(request.method, request.routeOptions.url) && isStoreTimeout(caught)) {
      request.log.error({ err: storeErrorFields(caught) }, 'archivio dei file senza risposta');
      return reply.code(MEDIA_ERROR_STATUS.MEDIA_STORE_TIMEOUT).send({
        error: {
          code: 'MEDIA_STORE_TIMEOUT',
          message: mediaMessages.storeTimeout(),
          requestId: request.id,
        },
      });
    }

    const status = caught.statusCode ?? 500;
    // Un rifiuto dei media (per esempio 503 «occupato») ha un messaggio fatto per chi lo legge.
    const refusal = typeof caught.code === 'string' && caught.code in MEDIA_ERROR_STATUS;
    if (status >= 500 && !refusal) {
      request.log.error({ err: loggableError(caught) }, 'richiesta fallita');
    }

    return reply.code(status).send({
      error: {
        code: caught.code ?? 'INTERNAL_ERROR',
        // Sopra il 500 il messaggio non esce: potrebbe contenere dettagli interni.
        message: status >= 500 && !refusal ? 'Errore interno del servizio.' : caught.message,
        requestId: request.id,
      },
    });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Risorsa non trovata.',
        requestId: request.id,
      },
    }),
  );

  await app.register(healthRoutes);
  // `auth` non ha area: l'accesso e la scelta della veste vengono prima che una
  // veste esista, e nessuna delle due si raggiunge da dentro un'area.
  await app.register(authRoutes);

  // Un modulo per dominio, come impone ADR-001 §3 punto 1; raggruppati per area
  // secondo `design-system.md` §7.2.
  await registerArea(
    app,
    'redazione',
    contentRoutes,
    termRoutes,
    mediaRoutes,
    documentRoutes,
    sliderRoutes,
    menuRoutes,
    seoRoutes,
    redirectRoutes,
    roleRoutes,
  );
  await registerArea(
    app,
    'impostazioni',
    settingsRoutes,
    accountRoutes,
    auditRoutes,
    submissionRoutes,
    formRoutes,
  );

  // Lettura pubblica (DR-104): fuori da ogni area, senza permessi, sola lettura.
  await app.register(publicRoutes, { prefix: '/public' });
  await app.register(publicMediaRoutes);
  await app.register(formSubmissionRoutes);

  return app;
}
