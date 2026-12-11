/**
 * Pulizia periodica: sessioni e tentativi oltre 30 giorni (R25), digest delle compilazioni a 7 giorni
 * e righe del registro a 6 mesi (DR-461, DR-465). Stampa solo conteggi.
 *
 *     pnpm --filter @amoris/api auth:purge
 */
import { createDatabase } from '@amoris/db';
import { loadConfig } from '../src/config.js';
import { purgeAuthData } from '../src/maintenance/purgeAuthData.js';
import { purgeExpiredData } from '../src/maintenance/purgeRetention.js';

const config = loadConfig(process.env as Record<string, string | undefined>);
const { db, close } = createDatabase({ url: config.DATABASE_URL, maxConnections: 1 });

try {
  const { sessions, attempts } = await purgeAuthData(db);
  console.error(
    `Pulizia eseguita: ${sessions} sessioni e ${attempts} righe di tentativi cancellate.`,
  );
  const { digests, auditRows } = await purgeExpiredData(db);
  console.error(
    `Scadenze eseguite: ${digests} digest di compilazioni azzerati e ${auditRows} righe di registro cancellate.`,
  );
} catch (error) {
  console.error(
    'Pulizia non eseguita:',
    error instanceof Error ? error.message : 'errore inatteso',
  );
  process.exitCode = 1;
} finally {
  await close();
}
