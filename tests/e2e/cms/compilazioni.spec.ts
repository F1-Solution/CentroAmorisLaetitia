import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { ADMIN_URL, API_URL, DATABASE_E2E, urlPerDatabase } from '../support/ambiente';
import { entra, intestazioniApi } from '../support/sessione';

/**
 * Compilazioni dei moduli (1F-W6, DR-310, DR-464): l'amministrazione le legge in sola lettura e ogni
 * consultazione finisce nel registro; la redazione non le vede. Modulo e compilazione sono inventati.
 */

const MODULO = `Modulo sintetico ${Date.now()}`;
const VALORE = 'Valore sintetico della compilazione';

async function preparaCompilazione(): Promise<void> {
  const sql = postgres(urlPerDatabase(DATABASE_E2E), { max: 1 });
  try {
    const [modulo] = await sql<{ id: string }[]>`
      insert into forms (slug, title, definition)
      values (${`modulo-sintetico-${Date.now()}`}, ${MODULO}, '{}'::jsonb)
      returning id`;
    await sql`
      insert into form_submissions (form_id, submitted_at, origin, payload)
      values (${modulo?.id ?? ''}, now(), 'live', ${sql.json({ nome: VALORE })})`;
  } finally {
    await sql.end();
  }
}

test.describe('compilazioni dei moduli', () => {
  test.beforeAll(preparaCompilazione);

  test('l’amministrazione le legge, apre il dettaglio e lascia la traccia nel registro', async ({
    page,
  }) => {
    await entra(page, 'Impostazioni');
    await page.goto(`${ADMIN_URL}/admin/impostazioni/compilazioni`);
    await expect(page.getByRole('heading', { name: 'Compilazioni', level: 1 })).toBeVisible();

    const riga = page.getByRole('row').filter({ has: page.getByRole('cell', { name: MODULO }) });
    await expect(riga).toHaveCount(1);
    await expect(riga.getByText('Dal sito')).toBeVisible();
    await expect(page.getByText(VALORE)).toHaveCount(0);

    await riga.getByRole('button', { name: 'Apri' }).click();
    await expect(page.getByText(VALORE)).toBeVisible();
    await expect(page.getByRole('button', { name: /Elimina|Modifica|Salva/ })).toHaveCount(0);

    await page.goto(`${ADMIN_URL}/admin/impostazioni/registro`);
    await page.getByRole('button', { name: 'Tutte le operazioni' }).click();
    await expect(
      page.getByRole('cell', { name: 'Ha aperto una compilazione' }).first(),
    ).toBeVisible();
    await expect(page.getByText(VALORE)).toHaveCount(0);
  });

  test('la redazione non vede la voce né raggiunge l’API', async ({ page }) => {
    await entra(page, 'Redazione');
    await expect(page.getByRole('link', { name: 'Compilazioni' })).toHaveCount(0);
    const risposta = await page.request.get(`${API_URL}/submissions`, {
      headers: await intestazioniApi(page),
    });
    expect(risposta.status()).toBe(403);
  });
});
