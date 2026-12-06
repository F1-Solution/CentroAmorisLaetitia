import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Script dei comandi dell'agente sul server (1F-W5, DR-456).
 *
 * Prova comportamentale: un contenitore Ubuntu con `sshd` e `sudo` veri, l'utente `agente` con la riga di
 * `authorized_keys` d'esempio, la regola di `sudoers.esempio` e programmi finti nel PATH (`docker`,
 * `systemctl`, `journalctl`, `sftp`) che registrano gli argomenti. Lo script vero sta dove starà sul server.
 *
 * **Nessun dato reale**: segreti e nomi sono sintetici, generati nella prova.
 */

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const dir = path.join(repoRoot, 'infra', 'deploy', 'agente');
const scriptPath = path.join(dir, 'amoris-agente.sh');
const keysPath = path.join(dir, 'authorized_keys.esempio');
const sudoersPath = path.join(dir, 'sudoers.esempio');
const dockerfilePath = path.join(repoRoot, 'infra', 'deploy', 'tests', 'agente-prova.Dockerfile');

const IMAGE = 'amoris-agente-prova:t8';
const NAME = `amoris-agente-prova-${process.pid}`;
const SE = '/opt/amoris/agente/amoris-agente';
const HASH = 'c0ffee'.repeat(6) + 'abcd';
const REL = `/opt/amoris/rilasci/production/${HASH}`;
const SECRET = `segreto-${randomBytes(8).toString('hex')}`;
const NOISE = `rumore-di-docker-${randomBytes(4).toString('hex')}`;
const FINTO = '/srv/finto';
const SSH =
  'ssh -i /root/.ssh/id -o BatchMode=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR';

interface Result {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

const outputs: string[] = [];

const docker = (args: readonly string[], input?: string, timeout = 120_000): Result => {
  const r = spawnSync('docker', args, { encoding: 'utf8', timeout, input });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
};

const bash = (script: string, args: readonly string[] = [], input?: string): Result =>
  docker(['exec', '-i', NAME, 'bash', '-c', script, 'bash', ...args], input);

/** Comando dell'agente via SSH, come dal PC; `null` = sessione senza comando. */
const agente = (command: string | null): Result => {
  const r =
    command === null
      ? bash(`${SSH} agente@127.0.0.1 </dev/null`)
      : bash(`${SSH} -- agente@127.0.0.1 "$1" </dev/null`, [command]);
  outputs.push(r.stdout, r.stderr);
  return r;
};

const calls = (): string[] =>
  bash(`cat ${FINTO}/chiamate.log 2>/dev/null; true`)
    .stdout.split('\n')
    .filter((l) => l !== '');
const reset = (): void => {
  bash(`rm -f ${FINTO}/chiamate.log ${FINTO}/rc ${FINTO}/zfs ${FINTO}/home ${FINTO}/rete; true`);
};
const jsonLines = (r: Result): Record<string, unknown>[] =>
  r.stdout
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .map((l) => JSON.parse(l) as Record<string, unknown>);

const COMPOSE = `compose -f ${REL}/infra/deploy/compose.yml --env-file /opt/amoris/segreti/production.env --env-file ${REL}/rilascio.env`;

/** `docker` finto: registra, stampa rumore su entrambi i canali e una riga JSON come il servizio vero. */
const FAKE_DOCKER = `#!/bin/sh
echo "docker $*" >> ${FINTO}/chiamate.log
case "$*" in
  *" ps "*) echo "db running healthy"; echo "api running healthy" ;;
  *" run "*)
    echo "${NOISE}-stdout"
    echo "${NOISE}-stderr" >&2
    printf '{"command":"%s","outcome":"ok"}\\n' "$(echo "$*" | awk '{print $NF}')"
    ;;
esac
exit $(cat ${FINTO}/rc 2>/dev/null || echo 0)
`;
const FAKE_SYSTEMCTL = `#!/bin/sh
echo "systemctl $*" >> ${FINTO}/chiamate.log
case "$1" in show) printf 'success\\n0\\n' ;; esac
exit 0
`;
const FAKE_JOURNALCTL = `#!/bin/sh
echo "journalctl $*" >> ${FINTO}/chiamate.log
echo '{"command":"backup","outcome":"ok"}'
`;
/**
 * \`sftp\` finto: \`ls .\` riesce salvo il file home; \`ls /.zfs…\` riesce solo con il file zfs, altrimenti
 * risponde come il server («not found»), o come una connessione caduta con il file rete.
 */
const FAKE_SFTP = `#!/bin/sh
echo "sftp $*" >> ${FINTO}/chiamate.log
read -r cmd arg
echo "sftp-batch $cmd $arg" >> ${FINTO}/chiamate.log
case "$arg" in
  .) [ -e ${FINTO}/home ] && { echo "Permission denied (publickey)." >&2; exit 255; }; exit 0 ;;
  /.zfs*)
    [ -e ${FINTO}/zfs ] && exit 0
    [ -e ${FINTO}/rete ] && { echo "Connection closed" >&2; exit 255; }
    echo "Can't ls: \\"$arg\\" not found" >&2; exit 1 ;;
esac
exit 1
`;

const SECRETS = [
  'AMORIS_ENV=production',
  `POSTGRES_PASSWORD=${SECRET}`,
  `RESTIC_PASSWORD=${SECRET}`,
  'BACKUP_SFTP_HOST=box.esempio.invalid',
  'BACKUP_SFTP_USER=sotto-prova',
  'BACKUP_SFTP_PORT=23',
  'BACKUP_SSH_KEY_PATH=/etc/amoris/backup-chiavi/ssh_key',
  'BACKUP_KNOWN_HOSTS_PATH=/etc/amoris/backup-chiavi/known_hosts',
  '',
].join('\n');

const put = (target: string, content: string, mode: string): void => {
  const r = bash(`cat > "$1" && chmod ${mode} "$1"`, [target], content);
  expect(r.status, r.stderr).toBe(0);
};

beforeAll(() => {
  const build = docker(
    ['build', '-q', '-t', IMAGE, '-'],
    readFileSync(dockerfilePath, 'utf8'),
    900_000,
  );
  expect(build.status, build.stderr).toBe(0);
  const start = docker(['run', '-d', '--name', NAME, IMAGE]);
  expect(start.status, start.stderr).toBe(0);
  const pre = bash(`set -e
ssh-keygen -A >/dev/null
mkdir -p /root/.ssh && ssh-keygen -q -t ed25519 -N '' -f /root/.ssh/id
mkdir -p ${REL}/infra/deploy /opt/amoris/rilasci/staging /opt/amoris/segreti /run/lock
touch ${REL}/infra/deploy/compose.yml ${REL}/rilascio.env
ln -s ${HASH} /opt/amoris/rilasci/production/corrente
chmod 700 /opt/amoris/segreti`);
  expect(pre.status, pre.stderr).toBe(0);
  put(SE, readFileSync(scriptPath, 'utf8'), '755');
  put('/opt/amoris/segreti/production.env', SECRETS, '600');
  put('/etc/sudoers.d/amoris-agente', readFileSync(sudoersPath, 'utf8'), '440');
  put('/usr/local/bin/docker', FAKE_DOCKER, '755');
  put('/usr/local/bin/systemctl', FAKE_SYSTEMCTL, '755');
  put('/usr/local/bin/journalctl', FAKE_JOURNALCTL, '755');
  put('/usr/local/bin/sftp', FAKE_SFTP, '755');
  const keyLine = readFileSync(keysPath, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('restrict'));
  expect(keyLine).toBeDefined();
  const pub = bash('cut -d" " -f1,2 /root/.ssh/id.pub').stdout.trim();
  put(
    '/etc/ssh/authorized_keys/agente',
    `${(keyLine as string).replace(/ssh-ed25519 \S+/, pub)}\n`,
    '644',
  );
  const sshd = docker(['exec', '-d', NAME, '/usr/sbin/sshd', '-D', '-e']);
  expect(sshd.status, sshd.stderr).toBe(0);
  for (let i = 0; i < 20; i += 1) {
    if (bash('head -c 4 < /dev/tcp/127.0.0.1/22').stdout === 'SSH-') break;
    bash('sleep 0.5');
  }
}, 1_200_000);

// Le prove usano spawnSync: una pausa breve lascia a vitest il tempo di consegnare i propri messaggi.
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 10));
});

afterAll(() => {
  docker(['rm', '-f', '-v', NAME]);
  docker(['rmi', IMAGE]);
});

describe('file dell’agente', () => {
  it('lo script ha LF, parte con #!/bin/sh e non usa eval', () => {
    const text = readFileSync(scriptPath, 'utf8');
    expect(text.startsWith('#!/bin/sh\n')).toBe(true);
    expect(text).not.toContain('\r');
    expect(text).not.toMatch(/\beval\b/);
  });

  it('la regola di sudo è valida e concede solo lo script', () => {
    expect(bash('visudo -c -f /etc/sudoers.d/amoris-agente').status).toBe(0);
    const list = bash('sudo -l -U agente');
    expect(list.stdout).toContain(`NOPASSWD: ${SE}`);
    expect(list.stdout).not.toMatch(/\(ALL\s*:\s*ALL\)|NOPASSWD: ALL/);
    expect(bash(`su agente -s /bin/sh -c 'sudo -n /bin/true'`).status).not.toBe(0);
    expect(bash(`su agente -s /bin/sh -c 'sudo -n /bin/sh -c id'`).status).not.toBe(0);
  });
});

describe('comandi rifiutati', () => {
  const rejected = [
    null,
    'id',
    'cat /etc/shadow',
    'backup;id',
    'backup && id',
    'BACKUP',
    'stato produzione',
    'stato production extra',
    'esito /etc/shadow',
    'esito segreti',
    'timer rimuovi',
    'istantanee cancella',
    'backup extra',
    '-h',
    ' backup',
    'backup  check',
    `stato ${'a'.repeat(70)}`,
    'a b c d',
  ];
  it.each(rejected.map((c) => [String(c), c]))(
    '«%s» esce con 64 senza toccare nulla',
    (_label, cmd) => {
      reset();
      const r = agente(cmd);
      expect(r.status).toBe(64);
      expect(r.stderr).toContain('comando non consentito');
      expect(calls()).toEqual([]);
    },
  );

  it('da root rifiuta più di un argomento', () => {
    expect(bash(`${SE} backup check`).status).toBe(64);
    expect(bash(`${SE}`).status).toBe(64);
  });
});

describe('comandi consentiti', () => {
  it('versione', () => {
    const r = agente('versione');
    expect(r.status, r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'versione', versione: 1 }]);
  });

  it('stato usa la cartella reale del rilascio, non «corrente», e stampa servizi e salute', () => {
    reset();
    const r = agente('stato production');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('api running healthy');
    expect(calls()).toEqual([
      `docker ${COMPOSE} ps -a --format {{.Service}} {{.State}} {{.Health}}`,
    ]);
  });

  it('backup lancia il servizio di produzione e stampa solo la riga JSON', () => {
    reset();
    const r = agente('backup');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim().split('\n')).toEqual(['{"command":"backup","outcome":"ok"}']);
    expect(r.stdout + r.stderr).not.toContain(NOISE);
    expect(calls()).toEqual([`docker ${COMPOSE} --profile backup run --rm -T backup backup`]);
    const log = bash(
      'f=$(ls -t /opt/amoris/agente/registri/*-backup.log | head -1); stat -c %a "$f"; cat "$f"',
    );
    expect(log.stdout).toMatch(/^600\n/);
    expect(log.stdout).toContain(`${NOISE}-stdout`);
    expect(log.stdout).toContain(`${NOISE}-stderr`);
    expect(bash('stat -c %a /opt/amoris/agente/registri').stdout.trim()).toBe('700');
  });

  it('il codice d’uscita del servizio arriva al PC', () => {
    reset();
    bash(`echo 12 > ${FINTO}/rc`);
    expect(agente('backup').status).toBe(12);
  });

  it('check usa --no-deps', () => {
    reset();
    const r = agente('check');
    expect(r.status, r.stderr).toBe(0);
    expect(calls()).toEqual([
      `docker ${COMPOSE} --profile backup run --rm -T --no-deps backup check`,
    ]);
  });

  it('esito legge solo il file di stato del comando', () => {
    reset();
    const r = agente('esito backup');
    expect(r.status, r.stderr).toBe(0);
    expect(calls()).toEqual([
      `docker ${COMPOSE} --profile backup run --rm -T --no-deps --entrypoint cat backup /backup/state/last-backup.json`,
    ]);
  });

  it('timer installa scrive le due unità e le attiva', () => {
    reset();
    const r = agente('timer installa');
    expect(r.status, r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'timer installa', esito: 'ok', versione: 1 }]);
    const units = bash(
      'cd /etc/systemd/system && cat amoris-backup.service amoris-backup.timer amoris-backup-check.service amoris-backup-check.timer',
    );
    expect(units.stdout).toContain(`ExecStart=${SE} backup\n`);
    expect(units.stdout).toContain(`ExecStart=${SE} check\n`);
    expect(units.stdout).toContain('OnCalendar=*-*-* 02:00:00');
    expect(units.stdout).toContain('OnCalendar=Mon *-*-* 03:00:00');
    expect(units.stdout).toContain('Requires=docker.service amoris-backup-out-production.service');
    expect(units.stdout).toContain('Persistent=true');
    // Le unità .service non si attivano da sole: solo i timer hanno [Install].
    const svc = bash('cat /etc/systemd/system/amoris-backup.service').stdout;
    expect(svc).not.toContain('[Install]');
    // Ripetere il comando non cambia nulla.
    const again = bash('cd /etc/systemd/system && md5sum amoris-backup*');
    expect(agente('timer installa').status).toBe(0);
    expect(bash('cd /etc/systemd/system && md5sum amoris-backup*').stdout).toBe(again.stdout);
    expect(calls().slice(0, 2)).toEqual([
      'systemctl daemon-reload',
      'systemctl enable --now amoris-backup.timer amoris-backup-check.timer',
    ]);
  });

  it('timer stato e journal leggono solo le unità del backup', () => {
    reset();
    expect(agente('timer stato').status).toBe(0);
    expect(agente('journal').status).toBe(0);
    const c = calls();
    expect(c[0]).toBe('systemctl list-timers --all --no-pager amoris-*');
    expect(c.at(-1)).toBe(
      'journalctl -u amoris-backup.service -u amoris-backup-check.service -n 40 --no-pager -o cat',
    );
  });
});

describe('istantanee confine', () => {
  it('riesce se la propria cartella si legge e le istantanee no', () => {
    reset();
    const r = agente('istantanee confine');
    expect(r.status, r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'istantanee confine', esito: 'ok', visibili: false }]);
    const c = calls();
    expect(c[0]).toContain('-P 23 -i /etc/amoris/backup-chiavi/ssh_key');
    expect(c[0]).toContain('StrictHostKeyChecking=yes');
    expect(c[0]).toContain('UserKnownHostsFile=/etc/amoris/backup-chiavi/known_hosts');
    expect(c[0]).toContain('sotto-prova@box.esempio.invalid');
    expect(c.filter((l) => l.startsWith('sftp-batch'))).toEqual([
      'sftp-batch ls .',
      'sftp-batch ls /.zfs/snapshot',
      'sftp-batch ls /.zfs',
    ]);
  });

  it('fallisce senza tentare cancellazioni se le istantanee sono visibili', () => {
    reset();
    bash(`touch ${FINTO}/zfs`);
    const r = agente('istantanee confine');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', visibile: '/.zfs/snapshot' });
    expect(calls().filter((l) => /rm|rmdir/.test(l))).toEqual([]);
  });

  it('fallisce se la propria cartella non si legge: la prova non direbbe nulla', () => {
    reset();
    bash(`touch ${FINTO}/home`);
    const r = agente('istantanee confine');
    expect(r.status).not.toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', passo: 'accesso' });
  });
});

describe('difese aggiunte dalla revisione di sicurezza', () => {
  it('un secondo comando del backup mentre il primo gira esce con 75 senza toccare docker', () => {
    reset();
    docker(['exec', '-d', NAME, 'flock', '/run/lock/amoris-agente-backup.lock', 'sleep', '8']);
    bash('sleep 1');
    const r = agente('backup');
    expect(r.status).toBe(75);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', passo: 'occupato' });
    expect(calls()).toEqual([]);
    bash('sleep 8');
  }, 30_000);

  it('istantanee confine con una connessione caduta dà errore, non «ok»', () => {
    reset();
    bash(`touch ${FINTO}/rete`);
    const r = agente('istantanee confine');
    expect(r.status).not.toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', passo: 'rete' });
  });

  it.each([
    ['utente che sembra un’opzione', 'BACKUP_SFTP_USER=-oProxyCommand=id'],
    ['host con spazio', 'BACKUP_SFTP_HOST=box esempio'],
    ['porta non numerica', 'BACKUP_SFTP_PORT=23x'],
    ['chiave fuori da /etc/amoris', 'BACKUP_SSH_KEY_PATH=/tmp/chiave'],
    ['known_hosts con ..', 'BACKUP_KNOWN_HOSTS_PATH=/etc/amoris/../shadow'],
  ])('valore ostile nei segreti (%s): 78 e nessuna chiamata a sftp', (_label, line) => {
    reset();
    put('/opt/amoris/segreti/production.env', `${SECRETS}${line}\n`, '600');
    const r = agente('istantanee confine');
    put('/opt/amoris/segreti/production.env', SECRETS, '600');
    expect(r.status).toBe(78);
    expect(calls()).toEqual([]);
  });

  it('da agente, sudo diretto sullo script con argomenti non validi dà 64', () => {
    reset();
    expect(bash(`su agente -s /bin/sh -c "sudo -n ${SE} 'versione extra'"`).status).toBe(64);
    expect(bash(`su agente -s /bin/sh -c "sudo -n ${SE} -h"`).status).toBe(64);
    expect(bash(`su agente -s /bin/sh -c "sudo -n ${SE} versione extra"`).status).toBe(64);
    expect(calls()).toEqual([]);
  });

  it('stato con «corrente» mancante o fuori da rilasci/ esce con 78', () => {
    reset();
    expect(jsonLines(agente('stato staging'))[0]).toMatchObject({ codice: 78, passo: 'rilascio' });
    bash('ln -s /tmp /opt/amoris/rilasci/staging/corrente');
    const r = agente('stato staging');
    bash('rm /opt/amoris/rilasci/staging/corrente');
    expect(r.status).toBe(78);
    expect(calls()).toEqual([]);
  });

  it('inoltri di porte e sessioni con terminale sono rifiutati', () => {
    reset();
    const w = bash(`${SSH} -W 127.0.0.1:22 agente@127.0.0.1 </dev/null`);
    expect(w.stdout).not.toContain('SSH-');
    const t = bash(`${SSH} -tt -- agente@127.0.0.1 versione </dev/null`);
    expect(t.stdout + t.stderr).not.toMatch(/\$ |# /);
    expect(calls()).toEqual([]);
  });
});

describe('riservatezza', () => {
  it('nessun segreto del file d’ambiente compare mai nelle uscite', () => {
    expect(outputs.join('\n')).not.toContain(SECRET);
  });
});
