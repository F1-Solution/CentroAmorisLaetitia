import { SEO_SCHEMA_TYPES, formPrivacyNoticeSchema } from '@amoris/contracts';
import { z } from 'zod';

/** Un percorso del sito: assoluto, senza schema né dominio. */
const sitePath = z
  .string()
  .min(1)
  .max(1024)
  .regex(/^\/[^\s]*$/, 'un percorso comincia con «/» e non contiene spazi');

export const pathQuery = z.object({ path: sitePath });

export const keyParam = z.object({ key: z.string().min(1).max(100) });

export const slugParam = z.object({ slug: z.string().min(1).max(200) });

export const mediaSchema = z.object({
  id: z.string(),
  publicPath: z.string(),
  mimeType: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  title: z.string().nullable(),
  altText: z.string().nullable(),
  caption: z.string().nullable(),
  variants: z.array(
    z.object({ publicPath: z.string(), width: z.number().int(), height: z.number().int() }),
  ),
});

const seoSchema = z.object({
  title: z.string(),
  description: z.string().nullable(),
  canonicalPath: z.string(),
  robots: z.string(),
  ogTitle: z.string(),
  ogDescription: z.string().nullable(),
  ogType: z.string(),
  ogImagePath: z.string().nullable(),
  /** Tipo dei dati strutturati della pagina (DR-278). */
  schemaType: z.enum(SEO_SCHEMA_TYPES),
});

const termSchema = z.object({
  id: z.string(),
  taxonomy: z.string(),
  slug: z.string(),
  name: z.string(),
  path: z.string(),
});

const documentSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  mediaId: z.string(),
  updatedAt: z.string(),
  publishedAt: z.string().nullable(),
  modifiedAt: z.string().nullable(),
  byteSize: z.number().int().nonnegative(),
});

const sliderSchema = z.object({
  id: z.string(),
  key: z.string(),
  settings: z.unknown(),
  slides: z.array(
    z.object({
      position: z.number().int(),
      mediaId: z.string().nullable(),
      heading: z.string().nullable(),
      body: z.string().nullable(),
      linkUrl: z.string().nullable(),
      linkLabel: z.string().nullable(),
      settings: z.unknown(),
    }),
  ),
});

const formFieldSchema = z.object({
  id: z.string(),
  type: z.string(),
  label: z.string(),
  required: z.boolean(),
  order: z.number().int(),
  description: z.string().nullable(),
  options: z.record(z.string(), z.unknown()),
});

const formSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  confirmationMessage: z.string().nullable(),
  requiresPayment: z.boolean(),
  privacyNotice: formPrivacyNoticeSchema,
  fields: z.array(formFieldSchema),
  payment: z.object({ amount: z.number().nullable(), url: z.string().nullable() }).nullable(),
  submitText: z.string().nullable(),
  submitTextProcessing: z.string().nullable(),
});

const postListItemSchema = z.object({
  id: z.string(),
  path: z.string(),
  title: z.string(),
  excerpt: z.string().nullable(),
  summary: z.string().nullable(),
  summaryTruncated: z.boolean(),
  featuredMediaId: z.string().nullable(),
  publishedAt: z.string().nullable(),
});

export const contentResponse = z.object({
  content: z.object({
    id: z.string(),
    type: z.enum(['page', 'post']),
    path: z.string(),
    slug: z.string(),
    title: z.string(),
    showTitle: z.boolean(),
    pageLayout: z.enum(['right_sidebar', 'full_width', 'no_sidebar']),
    /** Ex `_et_pb_gutter_width`; `null` = valore del tema (DR-149). */
    gutterWidth: z.number().int().min(1).max(4).nullable(),
    excerpt: z.string().nullable(),
    blocks: z.unknown(),
    featuredMediaId: z.string().nullable(),
    publishedAt: z.string().nullable(),
    updatedAt: z.string(),
    /** Ultima modifica (DR-186): `post_modified_gmt` della sorgente o salvataggio dal CMS. */
    modifiedAt: z.string(),
  }),
  seo: seoSchema,
  terms: z.array(termSchema),
  /** Ogni media citato dai blocchi o in evidenza, se pubblico: chiave l'identificativo. */
  media: z.record(z.string(), mediaSchema),
  sliders: z.record(z.string(), sliderSchema),
  /** Solo i form attivi: un blocco che ne cita uno bozza o disattivato non lo trova qui. */
  forms: z.record(z.string(), formSchema),
  /** Chiave l'identificativo del blocco `post_list`, non quello dell'elenco. */
  postLists: z.record(z.string(), z.array(postListItemSchema)),
  /** Solo i documenti pubblici: un blocco che ne cita uno riservato non lo trova qui. */
  documents: z.record(z.string(), documentSchema),
});

/** L'anteprima aggiunge l'indirizzo a cui il sito serve (o servirà) il contenuto: «/» per la pagina iniziale. */
export const previewResponse = contentResponse.extend({ publicPath: z.string() });

type MenuNode = {
  id: string;
  label: string;
  href: string;
  target: string | null;
  cssClasses: string | null;
  children: MenuNode[];
};

const menuNode: z.ZodType<MenuNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    label: z.string(),
    href: z.string(),
    target: z.string().nullable(),
    cssClasses: z.string().nullable(),
    children: z.array(menuNode),
  }),
);

export const menuResponse = z.object({ key: z.string(), items: z.array(menuNode) });

export const settingsResponse = z.record(z.string(), z.unknown());

export const redirectResponse = z.object({
  targetPath: z.string(),
  statusCode: z.number().int(),
});

export const postsQuery = z.object({
  /** Identificativi di tassonomia separati da virgola. */
  termIds: z
    .string()
    .max(2000)
    .optional()
    .transform((value) => (value ? value.split(',').filter(Boolean) : []))
    .pipe(z.array(z.string().uuid()).max(20)),
  // Tetto basso: una pagina lontanissima costringe il database a scorrere e scartare
  // centinaia di migliaia di righe, a una richiesta anonima.
  page: z.coerce.number().int().min(1).max(200).default(1),
  perPage: z.coerce.number().int().min(1).max(50).default(10),
  /** Quanti articoli saltare oltre alla pagina, per il blocco `post_list` (DR-116). */
  offset: z.coerce.number().int().min(0).max(1000).default(0),
  order: z.enum(['date_desc', 'date_asc', 'title_asc']).default('date_desc'),
});

export const postsResponse = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      path: z.string(),
      title: z.string(),
      excerpt: z.string().nullable(),
      summary: z.string().nullable(),
      /** L'inizio del testo, per chi lo tronca a modo suo (l'archivio del tema: 270 caratteri). */
      textStart: z.string(),
      featuredMediaId: z.string().nullable(),
      publishedAt: z.string().nullable(),
    }),
  ),
  media: z.record(z.string(), mediaSchema),
  meta: z.object({
    total: z.number().int(),
    page: z.number().int(),
    perPage: z.number().int(),
  }),
});

/** Un risultato della ricerca: come un articolo, più il tipo di contenuto (DR-248). */
export const searchResponse = z.object({
  items: z.array(
    postsResponse.shape.items.element.extend({ type: z.enum(['page', 'post', 'document']) }),
  ),
  media: postsResponse.shape.media,
  meta: postsResponse.shape.meta,
});

/** Ricerca del sito pubblico (DR-144): la frase come la scrive il visitatore, `s` di WordPress. */
export const searchQuery = z.object({
  s: z.string().max(200).default(''),
  page: z.coerce.number().int().min(1).max(200).default(1),
  /** La sorgente: `et_divi.divi_searchnum_posts = 5`. */
  perPage: z.coerce.number().int().min(1).max(50).default(5),
});

export const termResponse = z.object({
  term: termSchema.extend({ description: z.string().nullable() }),
  /** La descrizione è quella SEO della categoria, o la sua descrizione (#taxonomy_description, DR-280). */
  seo: z.object({ title: z.string(), description: z.string().nullable(), robots: z.string() }),
});

export const documentResponse = z.object({
  document: documentSchema,
  media: z.record(z.string(), mediaSchema),
  /** Le categorie dei download del documento, per le briciole (DR-181). */
  terms: z.array(termSchema),
});

export const documentsQuery = z.object({ termId: z.string().uuid() });

/** I documenti pubblici di una categoria dei download, i più recenti prima (DR-181). */
export const documentsResponse = z.object({
  items: z.array(documentSchema),
  media: z.record(z.string(), mediaSchema),
});

export const sitemapResponse = z.object({
  entries: z.array(z.object({ path: z.string(), kind: z.string(), updatedAt: z.string() })),
});
