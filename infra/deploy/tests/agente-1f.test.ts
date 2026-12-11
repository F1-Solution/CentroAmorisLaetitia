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
const askpassPath = path.join(dir, 'amoris-askpass.sh');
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
  '/usr/bin/ssh -i /root/.ssh/id -o BatchMode=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR';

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

/** Comando dell'agente con un ingresso standard (la password del sotto-account in `chiave installa`). */
const agenteIn = (command: string, input: string): Result => {
  const r = bash(`${SSH} -- agente@127.0.0.1 "$1"`, [command], input);
  outputs.push(r.stdout, r.stderr);
  return r;
};

const calls = (): string[] =>
  bash(`cat ${FINTO}/chiamate.log 2>/dev/null; true`)
    .stdout.split('\n')
    .filter((l) => l !== '');
const reset = (): void => {
  bash(
    `rm -f ${FINTO}/chiamate.log ${FINTO}/rc ${FINTO}/zfs ${FINTO}/home ${FINTO}/rete ${FINTO}/radice ${FINTO}/ssh-rc ${FINTO}/fw-rc ${FINTO}/keyscan-male ${FINTO}/keyscan-due ${FINTO}/rete-radice ${FINTO}/zfs-publickey ${FINTO}/pulizia-male ${FINTO}/zfs-elenco ${FINTO}/zfs-scrivibile ${FINTO}/mkdir-msg ${FINTO}/radice-negata ${FINTO}/zfs-casa ${FINTO}/pulizia-errore ${FINTO}/schema ${FINTO}/scadenze-male ${FINTO}/scadenze-assenti ${FINTO}/keyscan-altra ${FINTO}/env-extra-visto ${FINTO}/env-extra-perm ${FINTO}/stdin-visto; true`,
  );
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
for a; do
  case "$a" in /run/amoris-agente/*) cat "$a" > ${FINTO}/env-extra-visto; stat -c %a "$a" > ${FINTO}/env-extra-perm ;; esac
done
case "$*" in *"--entrypoint sh"*) cat > ${FINTO}/stdin-visto ;; esac
case "$*" in
  *" ps "*) echo "db running healthy"; echo "api running healthy" ;;
  *to_regclass*) cat ${FINTO}/schema 2>/dev/null || echo t ;;
  *auth-purge*)
    # Come bin/auth-purge.js: conteggi ed errori su stderr.
    echo "${NOISE}-stdout"
    if [ -e ${FINTO}/pulizia-errore ]; then cat ${FINTO}/pulizia-errore >&2; exit 1; fi
    if [ -e ${FINTO}/pulizia-male ]; then echo "Pulizia eseguita: ${SECRET}" >&2
    else echo "Pulizia eseguita: 1 sessioni e 2 righe di tentativi cancellate." >&2; fi
    if [ -e ${FINTO}/scadenze-male ]; then echo "Scadenze eseguite: ${SECRET}" >&2
    elif [ ! -e ${FINTO}/scadenze-assenti ]; then echo "Scadenze eseguite: 3 digest di compilazioni azzerati e 4 righe di registro cancellate." >&2; fi
    ;;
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
 * risponde come il server («not found»), o come una connessione caduta con il file rete. \`ls -1a /\` mostra
 * \`.zfs\` con il file zfs-elenco; \`mkdir\` in \`/.zfs\` riesce solo con il file zfs-scrivibile.
 */
const FAKE_SFTP = `#!/bin/sh
echo "sftp $*" >> ${FINTO}/chiamate.log
read -r cmd a b
if [ -n "$b" ]; then opt=$a; arg=$b; else opt=; arg=$a; fi
echo "sftp-batch $cmd \${opt:+$opt }$arg" >> ${FINTO}/chiamate.log
case "$cmd" in
  @mkdir)
    [ -e ${FINTO}/rete ] && { echo "Connection closed" >&2; exit 255; }
    [ -e ${FINTO}/zfs-publickey ] && { echo "Permission denied (publickey)." >&2; exit 255; }
    [ -e ${FINTO}/zfs-scrivibile ] && exit 0
    [ -e ${FINTO}/mkdir-msg ] && { cat ${FINTO}/mkdir-msg >&2; exit 1; }
    echo "remote mkdir \"$arg\": Permission denied" >&2; exit 1 ;;
esac
case "$arg" in
  .) [ -e ${FINTO}/home ] && { echo "Permission denied (publickey)." >&2; exit 255; }
     [ "$opt" = -1a ] && [ -e ${FINTO}/zfs-casa ] && echo .zfs
     echo repo; exit 0 ;;
  /) [ -e ${FINTO}/rete-radice ] && { echo "Connection closed" >&2; exit 255; }
     [ -e ${FINTO}/radice-negata ] && { echo 'remote readdir("/"): Permission denied' >&2; exit 1; }
     [ -e ${FINTO}/radice ] && { echo altro; echo repo; exit 0; }
     [ "$opt" = -1a ] && { echo /.; echo /..; [ -e ${FINTO}/zfs-elenco ] && echo /.zfs; echo /repo; exit 0; }
     echo repo; exit 0 ;;
  ..) echo repo; exit 0 ;;
  /.zfs*)
    [ -e ${FINTO}/zfs ] && exit 0
    [ -e ${FINTO}/rete ] && { echo "Connection closed" >&2; exit 255; }
    [ -e ${FINTO}/zfs-publickey ] && { echo "Permission denied (publickey)." >&2; exit 255; }
    echo "Can't ls: $arg not found" >&2; exit 1 ;;
esac
exit 1
`;
/** \`ssh\` finto per \`install-ssh-key\`: la password deve arrivare solo da SSH_ASKPASS, la chiave dall'ingresso. */
const FAKE_SSH = `#!/bin/sh
echo "ssh $*" >> ${FINTO}/chiamate.log
case "$*" in
  *install-ssh-key*)
    if [ "$("$SSH_ASKPASS")" = "$(cat ${FINTO}/pw-attesa)" ]; then echo askpass-ok >> ${FINTO}/chiamate.log; else echo askpass-ko >> ${FINTO}/chiamate.log; fi
    if [ "$(cat)" = "$(cat /etc/amoris/backup-chiavi/ssh_key.pub)" ]; then echo stdin-chiave-ok >> ${FINTO}/chiamate.log; fi
    exit $(cat ${FINTO}/ssh-rc 2>/dev/null || echo 0) ;;
esac
exit 1
`;
const FAKE_KEYSCAN = `#!/bin/sh
echo "ssh-keyscan $*" >> ${FINTO}/chiamate.log
[ -e ${FINTO}/keyscan-male ] && { echo "box ssh-rsa AAAA"; exit 0; }
[ -e ${FINTO}/keyscan-altra ] && { for a; do host=$a; done; printf '[%s]:23 %s\\n' "$host" "$(cut -d' ' -f1,2 ${FINTO}/altrachiave.pub)"; exit 0; }
[ -e ${FINTO}/keyscan-due ] && { for a; do host=$a; done; k=$(cut -d' ' -f1,2 ${FINTO}/hostkey.pub); printf '[%s]:23 %s\n[%s]:23 %s\n' "$host" "$k" "$host" "$k"; exit 0; }
for a; do host=$a; done
printf '[%s]:23 %s\\n' "$host" "$(cut -d' ' -f1,2 ${FINTO}/hostkey.pub)"
`;
/** \`sed\` che registra i propri argomenti: un segreto non deve mai comparirvi, perché /proc/PID/cmdline è leggibile da tutti. */
const SED_SPIA = `#!/bin/sh
echo "$*" >> ${FINTO}/sed-argomenti.log
exec /usr/bin/sed "$@"
`;
const FAKE_FIREWALL = `#!/bin/sh
echo "backup-out $*" >> ${FINTO}/chiamate.log
exit $(cat ${FINTO}/fw-rc 2>/dev/null || echo 0)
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
  // /run come sul server Ubuntu: noexec, quindi nessun programma può stare lì.
  const start = docker(['run', '-d', '--name', NAME, '--tmpfs', '/run:rw,noexec,nosuid', IMAGE]);
  expect(start.status, start.stderr).toBe(0);
  const pre = bash(`set -e
ssh-keygen -A >/dev/null
mkdir -p /root/.ssh && ssh-keygen -q -t ed25519 -N '' -f /root/.ssh/id
mkdir -p ${REL}/infra/deploy /opt/amoris/rilasci/staging /opt/amoris/segreti /run/lock /run/sshd
touch ${REL}/infra/deploy/compose.yml ${REL}/rilascio.env
ln -s ${HASH} /opt/amoris/rilasci/production/corrente
mkdir -p ${REL}/infra/deploy/firewall /etc/amoris
ssh-keygen -q -t ed25519 -N '' -f ${FINTO}/hostkey
ssh-keygen -q -t ed25519 -N '' -f ${FINTO}/altrachiave
chmod 700 /opt/amoris/segreti`);
  expect(pre.status, pre.stderr).toBe(0);
  put(SE, readFileSync(scriptPath, 'utf8'), '755');
  put('/opt/amoris/agente/amoris-askpass', readFileSync(askpassPath, 'utf8'), '755');
  put('/usr/local/bin/sed', SED_SPIA, '755');
  put('/opt/amoris/segreti/production.env', SECRETS, '600');
  put('/etc/sudoers.d/amoris-agente', readFileSync(sudoersPath, 'utf8'), '440');
  put('/usr/local/bin/docker', FAKE_DOCKER, '755');
  put('/usr/local/bin/systemctl', FAKE_SYSTEMCTL, '755');
  put('/usr/local/bin/journalctl', FAKE_JOURNALCTL, '755');
  put('/usr/local/bin/sftp', FAKE_SFTP, '755');
  put('/usr/local/bin/ssh', FAKE_SSH, '755');
  put('/usr/local/bin/ssh-keyscan', FAKE_KEYSCAN, '755');
  put(`${REL}/infra/deploy/firewall/backup-out.sh`, FAKE_FIREWALL, '755');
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
    'sottoaccount imposta root',
    'sottoaccount imposta u1-sub1-x',
    'sottoaccount cancella u1-sub1',
    'password-repository mostra',
    'chiavi stampa',
    'host-chiave rifai',
    'firewall installa produzione',
    'firewall spegni production',
    'pulizia esegui tutto',
    'ripristino produzione',
    'ripristino prova extra',
    'ripristino',
    'prova imposta root',
    'prova imposta u1-sub1 extra',
    'prova mostra',
    'prova cancella tutto',
    'riferimento development',
    'riferimento',
    'chiavi pubblica extra',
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
    expect(jsonLines(r)).toEqual([{ comando: 'versione', versione: 9 }]);
  });

  it('stato usa la cartella reale del rilascio, non «corrente», e stampa servizi e salute', () => {
    reset();
    const r = agente('stato production');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('api running healthy');
    expect(calls()).toEqual([
      `docker ${COMPOSE} ps -a --format {{.Service}} {{.State}} {{.Health}} {{.ExitCode}}`,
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
    bash('rm -f /etc/systemd/system/amoris-backup-out-production.service');
    const no = agente('timer installa');
    expect(no.status).toBe(78);
    expect(jsonLines(no)[0]).toMatchObject({ passo: 'firewall-mancante' });
    expect(calls()).toEqual([]);
    bash('touch /etc/systemd/system/amoris-backup-out-production.service');
    const r = agente('timer installa');
    expect(r.status, r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'timer installa', esito: 'ok', versione: 9 }]);
    const units = bash(
      'cd /etc/systemd/system && cat amoris-backup.service amoris-backup.timer amoris-backup-check.service amoris-backup-check.timer',
    );
    expect(units.stdout).toContain(`ExecStart=${SE} "backup"\n`);
    expect(units.stdout).toContain(`ExecStart=${SE} "check"\n`);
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
      'journalctl -u amoris-backup.service -u amoris-backup-check.service -u amoris-backup-out-* -u amoris-auth-purge-* -n 40 --no-pager -o cat',
    );
  });
});

describe('istantanee confine', () => {
  it('riesce se la propria cartella si legge, .zfs è nascosta e la scrittura è rifiutata', () => {
    reset();
    const r = agente('istantanee confine');
    expect(r.status, r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([
      {
        comando: 'istantanee confine',
        esito: 'ok',
        nascosta: true,
        scrittura: 'rifiutata',
        per_percorso: false,
      },
    ]);
    const c = calls();
    expect(c[0]).toContain('-P 23 -i /etc/amoris/backup-chiavi/ssh_key');
    expect(c[0]).toContain('StrictHostKeyChecking=yes');
    expect(c[0]).toContain('UserKnownHostsFile=/etc/amoris/backup-chiavi/known_hosts');
    expect(c[0]).toContain('sotto-prova@box.esempio.invalid');
    expect(c.filter((l) => l.startsWith('sftp-batch'))).toEqual([
      'sftp-batch @ls -1 .',
      'sftp-batch @ls -1 /',
      'sftp-batch @ls -1 ..',
      'sftp-batch @ls -1a /',
      'sftp-batch @ls -1a .',
      expect.stringMatching(/^sftp-batch @mkdir \/\.zfs\/snapshot\/prova-amoris-[0-9a-f]{8}$/),
      'sftp-batch @ls -1 /.zfs/snapshot',
    ]);
  });

  it('fallisce se la radice mostra cartelle fuori dal sotto-account', () => {
    reset();
    bash(`touch ${FINTO}/radice`);
    const r = agente('istantanee confine');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', fuori_cartella: '/' });
  });

  it('istantanee raggiungibili per percorso ma nascoste e non scrivibili: ok con per_percorso (DR-459)', () => {
    reset();
    bash(`touch ${FINTO}/zfs`);
    const r = agente('istantanee confine');
    expect(r.status, r.stdout).toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'ok', per_percorso: true });
    expect(calls().filter((l) => /rm|rmdir|rename/.test(l))).toEqual([]);
  });

  it('fallisce se .zfs compare nell’elenco della radice, senza tentare scritture', () => {
    reset();
    bash(`touch ${FINTO}/zfs-elenco`);
    const r = agente('istantanee confine');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', visibile: '/.zfs' });
    expect(calls().filter((l) => /mkdir|rm|rename/.test(l))).toEqual([]);
  });

  it('mkdir rifiutato con «Operation unsupported» o «not permitted» conta come rifiuto del server', () => {
    for (const msg of [
      'remote mkdir "/x": Operation unsupported',
      "Couldn't create directory: Operation not permitted",
    ]) {
      reset();
      bash(`cat > ${FINTO}/mkdir-msg`, [], msg);
      const r = agente('istantanee confine');
      expect(r.status, r.stdout).toBe(0);
      expect(jsonLines(r)[0]).toMatchObject({ esito: 'ok', scrittura: 'rifiutata' });
    }
  });

  it('radice che il server non lascia elencare: ok, come sulla Storage Box vera', () => {
    reset();
    bash(`touch ${FINTO}/radice-negata`);
    const r = agente('istantanee confine');
    expect(r.status, r.stdout).toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'ok', nascosta: true, scrittura: 'rifiutata' });
  });

  it('fallisce se .zfs compare nell’elenco della propria cartella', () => {
    reset();
    bash(`touch ${FINTO}/zfs-casa`);
    const r = agente('istantanee confine');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', visibile: '/.zfs' });
    expect(calls().filter((l) => /mkdir/.test(l))).toEqual([]);
  });

  it('una risposta non riconosciuta dà rete con la fase e il messaggio ripulito', () => {
    reset();
    bash(`cat > ${FINTO}/mkdir-msg`, [], 'Qualcosa di "strano" {x}');
    const r = agente('istantanee confine');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toEqual({
      comando: 'istantanee confine',
      esito: 'errore',
      codice: 1,
      passo: 'rete',
      fase: 'mkdir',
      messaggio: 'Qualcosa di strano x',
    });
  });

  it('fallisce se il server accetta la scrittura nelle istantanee, senza tentare di rimediare', () => {
    reset();
    bash(`touch ${FINTO}/zfs-scrivibile`);
    const r = agente('istantanee confine');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', scrivibile: '/.zfs/snapshot' });
    expect(calls().filter((l) => /rmdir|rm |rename/.test(l))).toEqual([]);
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

describe('versione 2: HO-059 e HO-061', () => {
  const env = (): string => bash('cat /opt/amoris/segreti/production.env').stdout;
  const EMPTY = [
    'AMORIS_ENV=production',
    `POSTGRES_PASSWORD=${SECRET}`,
    'RESTIC_PASSWORD=',
    'BACKUP_SFTP_HOST=',
    'BACKUP_SFTP_USER=',
    'BACKUP_SFTP_PATH=',
    '',
  ].join('\n');

  afterAll(() => {
    put('/opt/amoris/segreti/production.env', SECRETS, '600');
  });

  it('sottoaccount imposta completa le righe vuote, aggiunge le mancanti e conserva i permessi', () => {
    reset();
    put('/opt/amoris/segreti/production.env', EMPTY, '640');
    const r = agente('sottoaccount imposta u123456-sub1');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'sottoaccount imposta u123456-sub1', esito: 'ok' }]);
    const e = env();
    expect(e).toContain('BACKUP_SFTP_USER=u123456-sub1\n');
    expect(e).toContain('BACKUP_SFTP_HOST=u123456-sub1.your-storagebox.de\n');
    expect(e).toContain('BACKUP_SFTP_PATH=repo\n');
    expect(e).toContain('BACKUP_SSH_KEY_PATH=/etc/amoris/backup-chiavi/ssh_key\n');
    expect(e).toContain('BACKUP_KNOWN_HOSTS_PATH=/etc/amoris/backup-chiavi/known_hosts\n');
    expect(e.match(/^BACKUP_SFTP_USER=/gm)).toHaveLength(1);
    expect(bash('stat -c "%U %a" /opt/amoris/segreti/production.env').stdout.trim()).toBe(
      'root 640',
    );
  });

  it('password-repository crea scrive 64 cifre esadecimali senza stamparle, e non la sostituisce più', () => {
    reset();
    const r = agente('password-repository crea');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'ok', password: 'creata' });
    const pw = /^RESTIC_PASSWORD=([0-9a-f]{64})$/m.exec(env())?.[1] ?? '';
    expect(pw).toHaveLength(64);
    expect(r.stdout + r.stderr).not.toContain(pw);
    const again = agente('password-repository crea');
    expect(jsonLines(again)[0]).toMatchObject({ password: 'presente' });
    expect(env()).toContain(`RESTIC_PASSWORD=${pw}`);
    expect(bash('cat /opt/amoris/agente/registri/* 2>/dev/null').stdout).not.toContain(pw);
  });

  it('chiavi prepara crea la chiave per l’utente del contenitore e stampa solo l’impronta', () => {
    reset();
    const r = agente('chiavi prepara');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const j = jsonLines(r)[0] as Record<string, string>;
    expect(j).toMatchObject({ esito: 'ok', chiave: 'creata' });
    expect(j.impronta).toMatch(/^SHA256:/);
    expect(r.stdout).not.toContain('PRIVATE KEY');
    expect(
      bash(
        'stat -c "%u %a" /etc/amoris/backup-chiavi/ssh_key /etc/amoris/backup-chiavi/ssh_key.pub',
      ).stdout,
    ).toBe('10003 400\n10003 444\n');
    expect(jsonLines(agente('chiavi prepara'))[0]).toMatchObject({
      chiave: 'presente',
      impronta: j.impronta,
    });
  });

  it('host-chiave fissa scrive known_hosts nella forma con porta e non lo sovrascrive', () => {
    reset();
    const r = agente('host-chiave fissa');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'ok', known_hosts: 'creato' });
    const kh = bash('cat /etc/amoris/backup-chiavi/known_hosts').stdout;
    expect(kh).toMatch(/^\[u123456-sub1\.your-storagebox\.de\]:23 ssh-ed25519 \S+\n$/);
    expect(bash('stat -c "%u %a" /etc/amoris/backup-chiavi/known_hosts').stdout.trim()).toBe(
      '10003 444',
    );
    expect(calls()).toEqual(['ssh-keyscan -p 23 -t ed25519 -- u123456-sub1.your-storagebox.de']);
    reset();
    expect(jsonLines(agente('host-chiave fissa'))[0]).toMatchObject({ known_hosts: 'presente' });
    expect(calls()).toEqual([]);
  });

  it('host-chiave fissa rifiuta una risposta di ssh-keyscan inattesa', () => {
    reset();
    bash('mv /etc/amoris/backup-chiavi/known_hosts /srv/finto/kh.salvato');
    bash(`touch ${FINTO}/keyscan-male`);
    const r = agente('host-chiave fissa');
    bash('mv /srv/finto/kh.salvato /etc/amoris/backup-chiavi/known_hosts');
    expect(r.status).not.toBe(0);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'keyscan' });
    expect(bash('test -e /etc/amoris/backup-chiavi/known_hosts.nuovo').status).not.toBe(0);
  });

  it('chiave installa passa la password solo tramite SSH_ASKPASS e prova poi l’accesso con la chiave', () => {
    reset();
    const pw = `Pw-${randomBytes(12).toString('hex')}#%+=`;
    bash(`cat > ${FINTO}/pw-attesa`, [], pw);
    const r = agenteIn('chiave installa', `${pw}\r\n`);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'chiave installa', esito: 'ok' }]);
    const c = calls();
    expect(c).toContain('askpass-ok');
    expect(c).toContain('stdin-chiave-ok');
    expect(c.join('\n')).not.toContain(pw);
    const sshCall = c.find((l) => l.startsWith('ssh ')) ?? '';
    expect(sshCall).toContain('-o PubkeyAuthentication=no');
    expect(sshCall).toContain('-o StrictHostKeyChecking=yes');
    expect(c.filter((l) => l.startsWith('sftp-batch'))).toEqual(['sftp-batch @ls -1 .']);
    expect(bash('cat /opt/amoris/agente/registri/*').stdout).not.toContain(pw);
    expect(bash('ls /run/amoris-askpass.* 2>/dev/null | wc -l').stdout.trim()).toBe('0');
    expect(r.stdout + r.stderr).not.toContain(pw);
  });

  it('chiave installa si ferma se il server rifiuta la password, e senza password', () => {
    reset();
    bash(`echo 5 > ${FINTO}/ssh-rc`);
    const r = agenteIn('chiave installa', 'sbagliata\n');
    expect(r.status).toBe(5);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'install-ssh-key' });
    reset();
    expect(jsonLines(agenteIn('chiave installa', ''))[0]).toMatchObject({
      codice: 78,
      passo: 'password',
    });
  });

  it('init usa --no-deps', () => {
    reset();
    expect(agente('init').status).toBe(0);
    expect(calls()).toEqual([
      `docker ${COMPOSE} --profile backup run --rm -T --no-deps backup init`,
    ]);
  });

  it('firewall installa copia lo script come root, applica, verifica e attiva il rinnovo', () => {
    reset();
    const r = agente('firewall installa production');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(bash('stat -c "%U %a" /opt/amoris/rilascio/backup-out.sh').stdout.trim()).toBe(
      'root 755',
    );
    expect(calls()).toEqual([
      'backup-out --env production --env-file /opt/amoris/segreti/production.env',
      'backup-out --env production --env-file /opt/amoris/segreti/production.env --check',
      'systemctl daemon-reload',
      'systemctl enable --now amoris-backup-out-production.timer',
    ]);
    const u = bash(
      'cat /etc/systemd/system/amoris-backup-out-production.service /etc/systemd/system/amoris-backup-out-production.timer',
    ).stdout;
    expect(u).toContain(
      'ExecStart=/bin/sh /opt/amoris/rilascio/backup-out.sh --env production --env-file /opt/amoris/segreti/production.env',
    );
    expect(u).toContain('OnBootSec=2min');
    expect(u).toContain('OnUnitActiveSec=1d');
  });

  it('firewall verifica riporta il codice dello script; con 2 (Storage Box non risolta) è un errore', () => {
    reset();
    expect(jsonLines(agente('firewall verifica production'))[0]).toMatchObject({ esito: 'ok' });
    bash(`echo 2 > ${FINTO}/fw-rc`);
    const r = agente('firewall verifica production');
    expect(r.status).toBe(2);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'verifica' });
  });

  it('pulizia installa scrive due timer; pulizia esegui stampa solo le righe dei conteggi', () => {
    reset();
    expect(agente('pulizia installa').status).toBe(0);
    const u = bash(
      'cat /etc/systemd/system/amoris-auth-purge-production.service /etc/systemd/system/amoris-auth-purge-staging.timer',
    ).stdout;
    expect(u).toContain(`ExecStart=${SE} "pulizia esegui production"`);
    expect(u).toContain('OnCalendar=*-*-* 03:40:00');
    reset();
    const r = agente('pulizia esegui production');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout.trim().split('\n')).toEqual([
      'Pulizia eseguita: 1 sessioni e 2 righe di tentativi cancellate.',
      'Scadenze eseguite: 3 digest di compilazioni azzerati e 4 righe di registro cancellate.',
    ]);
    const c = calls();
    expect(c).toHaveLength(2);
    expect(c[0]).toContain(`docker ${COMPOSE} exec -T db sh -c psql -X -tA`);
    expect(c[0]).toContain("to_regclass('public.sessions') IS NOT NULL");
    expect(c[1]).toBe(`docker ${COMPOSE} run --rm --no-deps -T api node bin/auth-purge.js`);
  });

  it('pulizia esegui senza la tabella delle sessioni si salta con esito ok (D346)', () => {
    reset();
    bash(`echo f > ${FINTO}/schema`);
    const r = agente('pulizia esegui production');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([
      { comando: 'pulizia esegui production', esito: 'ok', saltata: 'schema assente' },
    ]);
    expect(calls().some((l) => l.includes('auth-purge'))).toBe(false);
  });

  it('pulizia esegui con una risposta inattesa sullo schema si ferma senza pulire', () => {
    reset();
    bash(`echo '${SECRET}' > ${FINTO}/schema`);
    const r = agente('pulizia esegui production');
    expect(r.status).toBe(1);
    expect(r.stdout).not.toContain(SECRET);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'schema' });
    expect(calls().some((l) => l.includes('auth-purge'))).toBe(false);
  });

  it('pulizia esegui fallita riporta solo il motivo, da un elenco fisso', () => {
    reset();
    bash(
      `cat > ${FINTO}/pulizia-errore`,
      [],
      'Pulizia non eseguita: permission denied for table "sessions" {x}',
    );
    const r = agente('pulizia esegui production');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toEqual({
      comando: 'pulizia esegui production',
      esito: 'errore',
      codice: 1,
      passo: 'pulizia',
      motivo: 'permesso',
    });
  });

  it('pulizia esegui fallita per l’immagine o per una query riporta il motivo, mai il testo', () => {
    reset();
    bash(`cat > ${FINTO}/pulizia-errore`, [], 'Error response from daemon: no such image');
    const r = agente('pulizia esegui production');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'pulizia', motivo: 'immagine' });
    reset();
    bash(`cat > ${FINTO}/pulizia-errore`, [], `Pulizia non eseguita: Key (email)=(${SECRET})`);
    const q = agente('pulizia esegui production');
    expect(q.status).toBe(1);
    expect(q.stdout).not.toContain(SECRET);
    expect(jsonLines(q)[0]).toMatchObject({ passo: 'pulizia', motivo: 'query' });
  });

  it('da root, l’unità della pulizia passa il comando come un solo argomento', () => {
    reset();
    const r = bash(`${SE} 'pulizia esegui production'`);
    expect(r.status, r.stdout + r.stderr).toBe(0);
  });
});

describe('versione 2: difese della seconda revisione', () => {
  const env = (): string => bash('cat /opt/amoris/segreti/production.env').stdout;

  afterAll(() => {
    put('/opt/amoris/segreti/production.env', SECRETS, '600');
  });

  it('la password del repository non passa mai negli argomenti di sed', () => {
    reset();
    bash(`rm -f ${FINTO}/sed-argomenti.log`);
    put('/opt/amoris/segreti/production.env', 'AMORIS_ENV=production\nRESTIC_PASSWORD=\n', '640');
    expect(agente('password-repository crea').status).toBe(0);
    const pw = /^RESTIC_PASSWORD=([0-9a-f]{64})$/m.exec(env())?.[1] ?? '';
    expect(pw).toHaveLength(64);
    const args = bash(`cat ${FINTO}/sed-argomenti.log`).stdout;
    expect(args).toContain('-i -f -');
    expect(args).not.toContain(pw);
  });

  it('una riga nuova non si incolla all’ultima se il file non termina con un a capo', () => {
    reset();
    put('/opt/amoris/segreti/production.env', 'AMORIS_ENV=production\nBACKUP_SFTP_PATH=x', '640');
    expect(agente('password-repository crea').status).toBe(0);
    expect(env()).toMatch(/^BACKUP_SFTP_PATH=x\nRESTIC_PASSWORD=[0-9a-f]{64}\n$/m);
  });

  it('una password fatta di soli spazi conta come vuota', () => {
    reset();
    put('/opt/amoris/segreti/production.env', 'RESTIC_PASSWORD=   \n', '640');
    expect(jsonLines(agente('password-repository crea'))[0]).toMatchObject({ password: 'creata' });
  });

  it('sottoaccount imposta non cambia un sotto-account già impostato, ma si può ripetere uguale', () => {
    reset();
    put('/opt/amoris/segreti/production.env', 'BACKUP_SFTP_USER=u1-sub1\n', '640');
    expect(agente('sottoaccount imposta u1-sub1').status).toBe(0);
    const r = agente('sottoaccount imposta u999-sub1');
    expect(r.status).toBe(78);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'gia-impostato' });
    expect(env()).toContain('BACKUP_SFTP_USER=u1-sub1\n');
    expect(env()).not.toContain('u999');
  });

  it('host-chiave fissa rifiuta un known_hosts di un altro host e una risposta con due righe', () => {
    reset();
    put(
      '/opt/amoris/segreti/production.env',
      SECRETS.replace('box.esempio.invalid', 'u1-sub1.your-storagebox.de'),
      '600',
    );
    bash('cp /etc/amoris/backup-chiavi/known_hosts /srv/finto/kh.salvato');
    const other = agente('host-chiave fissa');
    expect(other.status).toBe(78);
    expect(jsonLines(other)[0]).toMatchObject({ passo: 'known_hosts-altro-host' });
    bash('rm /etc/amoris/backup-chiavi/known_hosts');
    bash(`touch ${FINTO}/keyscan-due`);
    const due = agente('host-chiave fissa');
    bash('mv /srv/finto/kh.salvato /etc/amoris/backup-chiavi/known_hosts');
    expect(due.status).not.toBe(0);
    expect(jsonLines(due)[0]).toMatchObject({ passo: 'keyscan' });
    expect(bash('test -e /etc/amoris/backup-chiavi/known_hosts.nuovo').status).not.toBe(0);
  });

  it('chiave installa con /run noexec, password con caratteri speciali e limite di 128 caratteri', () => {
    reset();
    put('/opt/amoris/segreti/production.env', SECRETS, '600');
    bash(
      'f=/etc/amoris/backup-chiavi/known_hosts; printf "[box.esempio.invalid]:23 %s\\n" "$(cut -d" " -f1,2 /srv/finto/hostkey.pub)" > /srv/finto/kh-box; cp $f /srv/finto/kh.salvato; cp /srv/finto/kh-box $f',
    );
    const pw = ` a'b"c$HOME\`id\`\\d ${randomBytes(6).toString('hex')} `;
    bash(`cat > ${FINTO}/pw-attesa`, [], pw);
    const r = agenteIn('chiave installa', `${pw}\n`);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(calls()).toContain('askpass-ok');
    expect(bash('findmnt -no OPTIONS /run').stdout).toContain('noexec');
    reset();
    const long = agenteIn('chiave installa', `${'x'.repeat(129)}\n`);
    bash('mv /srv/finto/kh.salvato /etc/amoris/backup-chiavi/known_hosts');
    expect(jsonLines(long)[0]).toMatchObject({ codice: 78, passo: 'password' });
    expect(calls()).toEqual([]);
  });

  it('istantanee confine: connessione caduta su / e chiave rifiutata sulle istantanee danno errore', () => {
    reset();
    put('/opt/amoris/segreti/production.env', SECRETS, '600');
    bash(`touch ${FINTO}/rete-radice`);
    expect(jsonLines(agente('istantanee confine'))[0]).toMatchObject({
      esito: 'errore',
      passo: 'rete',
    });
    reset();
    bash(`touch ${FINTO}/zfs-publickey`);
    expect(jsonLines(agente('istantanee confine'))[0]).toMatchObject({
      esito: 'errore',
      passo: 'rete',
    });
  });

  it('firewall installa: senza script 78; se l’applicazione fallisce, nessuna unità e nessun timer', () => {
    reset();
    const fw = `${REL}/infra/deploy/firewall/backup-out.sh`;
    bash(`mv ${fw} /srv/finto/fw.salvato`);
    expect(jsonLines(agente('firewall installa staging'))[0]).toMatchObject({ codice: 78 });
    bash(`mv /srv/finto/fw.salvato ${fw}`);
    reset();
    bash('rm -f /etc/systemd/system/amoris-backup-out-production.*');
    bash(`echo 1 > ${FINTO}/fw-rc`);
    const r = agente('firewall installa production');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'applica' });
    expect(
      bash(
        'ls /etc/systemd/system/amoris-backup-out-production.* 2>/dev/null | wc -l',
      ).stdout.trim(),
    ).toBe('0');
    expect(calls().filter((l) => l.startsWith('systemctl'))).toEqual([]);
  });

  it('pulizia esegui non stampa righe con un formato diverso dai conteggi', () => {
    reset();
    bash(`touch ${FINTO}/pulizia-male`);
    const r = agente('pulizia esegui production');
    expect(r.status).toBe(1);
    expect(r.stdout).not.toContain(SECRET);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'conteggi' });
  });
});

describe('scadenze della versione 8 (DR-461, DR-465)', () => {
  it('senza la riga delle scadenze la pulizia fallisce al passo conteggi', () => {
    reset();
    bash(`touch ${FINTO}/scadenze-assenti`);
    const r = agente('pulizia esegui production');
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'conteggi' });
  });

  it('una riga delle scadenze con un formato diverso non si stampa', () => {
    reset();
    bash(`touch ${FINTO}/scadenze-male`);
    const r = agente('pulizia esegui production');
    expect(r.status).toBe(1);
    expect(r.stdout).not.toContain(SECRET);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'conteggi' });
  });
});

describe('versione 9: ripristini, repository di prova e riferimento (DR-472)', () => {
  const HEXPW = randomBytes(32).toString('hex');
  const PROVA_PW = randomBytes(32).toString('hex');
  const PROD_ENV = `${SECRETS.replace(`RESTIC_PASSWORD=${SECRET}`, `RESTIC_PASSWORD=${HEXPW}`)}BACKUP_SFTP_PATH=repo\n`;
  const HASH_STG = 'decade'.repeat(6) + 'abcd';
  const REL_STG = `/opt/amoris/rilasci/staging/${HASH_STG}`;
  const KEYS = '/etc/amoris/backup-chiavi';
  const PROVA_ENV = '/opt/amoris/segreti/prova.env';
  const SCRIPT_RIF = '#!/bin/sh\necho finto-riferimento\n';
  const SUB = 'u000000-sub9';
  const STAGING_CALL = new RegExp(
    `^docker compose -f ${REL_STG}/infra/deploy/compose\\.yml --env-file /opt/amoris/segreti/staging\\.env --env-file ${REL_STG}/rilascio\\.env --env-file /run/amoris-agente/staging\\.[A-Za-z0-9]{6} --profile backup run --rm -T (.*)$`,
  );
  const STAGING_KEYS = [
    'RESTIC_PASSWORD',
    'BACKUP_SFTP_HOST',
    'BACKUP_SFTP_PORT',
    'BACKUP_SFTP_USER',
    'BACKUP_SFTP_PATH',
    'BACKUP_SSH_KEY_PATH',
    'BACKUP_KNOWN_HOSTS_PATH',
  ];

  const pulisciProva = (): void => {
    bash(`rm -rf /etc/amoris/backup-prova ${PROVA_ENV}`);
  };
  const registri = (): string => bash('cat /opt/amoris/agente/registri/* 2>/dev/null').stdout;
  const tempVuota = (): string => bash('ls /run/amoris-agente 2>/dev/null | wc -l').stdout.trim();

  beforeAll(() => {
    const pre = bash(`set -e
mkdir -p ${KEYS} ${REL}/infra/deploy/agente ${REL_STG}/infra/deploy/agente
for f in known_hosts ssh_key.pub; do [ -e ${KEYS}/$f ] && cp -p ${KEYS}/$f ${FINTO}/v9-$f || true; done
printf '[box.esempio.invalid]:23 %s\\n' "$(cut -d' ' -f1,2 ${FINTO}/hostkey.pub)" > ${KEYS}/known_hosts
touch ${REL_STG}/infra/deploy/compose.yml ${REL_STG}/rilascio.env
ln -sfn ${HASH_STG} /opt/amoris/rilasci/staging/corrente`);
    expect(pre.status, pre.stderr).toBe(0);
    put('/opt/amoris/segreti/staging.env', 'AMORIS_ENV=staging\n', '600');
    put('/opt/amoris/segreti/production.env', PROD_ENV, '600');
    put(`${REL}/infra/deploy/agente/riferimento.sh`, SCRIPT_RIF, '644');
    put(`${REL_STG}/infra/deploy/agente/riferimento.sh`, SCRIPT_RIF, '644');
  });

  afterAll(() => {
    pulisciProva();
    bash(
      `rm -rf /opt/amoris/rilasci/staging/corrente /opt/amoris/rilasci/staging/${HASH_STG} /opt/amoris/segreti/staging.env ${REL}/infra/deploy/agente`,
    );
    bash(
      `for f in known_hosts ssh_key.pub; do if [ -e ${FINTO}/v9-$f ]; then mv -f ${FINTO}/v9-$f ${KEYS}/$f; else rm -f ${KEYS}/$f; fi; done`,
    );
    put('/opt/amoris/segreti/production.env', SECRETS, '600');
  });

  it('ripristino prova usa il terzo file d’ambiente e restore latest, e stampa solo la riga JSON', () => {
    reset();
    put(PROVA_ENV, 'BACKUP_SFTP_USER=x\n', '600');
    const r = agente('ripristino prova');
    pulisciProva();
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout.trim().split('\n')).toEqual(['{"command":"latest","outcome":"ok"}']);
    expect(r.stdout + r.stderr).not.toContain(NOISE);
    expect(calls()).toEqual([
      `docker ${COMPOSE} --env-file ${PROVA_ENV} --profile backup run --rm -T restore restore latest`,
    ]);
    expect(registri()).toContain(`${NOISE}-stdout`);
  });

  it('ripristino prova senza prova.env esce con 78 senza toccare docker', () => {
    reset();
    pulisciProva();
    const r = agente('ripristino prova');
    expect(r.status).toBe(78);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'prova-assente' });
    expect(calls()).toEqual([]);
  });

  it('il codice d’uscita del ripristino arriva al PC e il blocco comune lo ferma con 75', () => {
    reset();
    put(PROVA_ENV, 'BACKUP_SFTP_USER=x\n', '600');
    bash(`echo 12 > ${FINTO}/rc`);
    expect(agente('ripristino prova').status).toBe(12);
    reset();
    docker(['exec', '-d', NAME, 'flock', '/run/lock/amoris-agente-backup.lock', 'sleep', '5']);
    bash('sleep 1');
    const r = agente('ripristino prova');
    pulisciProva();
    expect(r.status).toBe(75);
    expect(calls()).toEqual([]);
    bash('sleep 5');
  }, 30_000);

  it('ripristino staging scrive un file temporaneo con le sole 7 chiavi, 0600, e lo cancella', () => {
    reset();
    const r = agente('ripristino staging');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const c = calls();
    expect(c).toHaveLength(1);
    expect(STAGING_CALL.exec(c[0] ?? '')?.[1]).toBe('restore restore latest');
    const visto = bash(`cat ${FINTO}/env-extra-visto`).stdout.trim().split('\n');
    expect(visto.map((l) => l.split('=')[0])).toEqual(STAGING_KEYS);
    expect(visto).toContain(`RESTIC_PASSWORD=${HEXPW}`);
    expect(visto).toContain('BACKUP_SFTP_HOST=box.esempio.invalid');
    expect(visto).toContain('BACKUP_SFTP_PORT=23');
    expect(visto).toContain('BACKUP_SFTP_USER=sotto-prova');
    expect(visto).toContain('BACKUP_SFTP_PATH=repo');
    expect(visto).toContain(`BACKUP_SSH_KEY_PATH=${KEYS}/ssh_key`);
    expect(visto).toContain(`BACKUP_KNOWN_HOSTS_PATH=${KEYS}/known_hosts`);
    expect(bash(`cat ${FINTO}/env-extra-perm`).stdout.trim()).toBe('600');
    expect(bash('stat -c %a /run/amoris-agente').stdout.trim()).toBe('700');
    expect(tempVuota()).toBe('0');
    // Nessun valore segreto negli argomenti di docker, nell'uscita o nel registro.
    expect(c.join('\n')).not.toContain(HEXPW);
    expect(r.stdout + r.stderr).not.toContain(HEXPW);
    expect(registri()).not.toContain(HEXPW);
    expect(outputs.join('\n')).not.toContain(HEXPW);
  });

  it('ripristino staging rifiuta password o percorso non validi e non lascia file', () => {
    for (const line of [
      'RESTIC_PASSWORD=abc',
      `RESTIC_PASSWORD=${HEXPW.toUpperCase()}`,
      `RESTIC_PASSWORD=${HEXPW}0`,
      'BACKUP_SFTP_PATH=../repo',
      'BACKUP_SFTP_PATH=a b',
      'BACKUP_SFTP_PATH=',
      'BACKUP_SFTP_USER=-oProxyCommand=id',
    ]) {
      reset();
      put('/opt/amoris/segreti/production.env', `${PROD_ENV}${line}\n`, '600');
      const r = agente('ripristino staging');
      expect(r.status, line).toBe(78);
      expect(calls(), line).toEqual([]);
      expect(tempVuota(), line).toBe('0');
    }
    put('/opt/amoris/segreti/production.env', PROD_ENV, '600');
  });

  it('prova imposta scrive known_hosts e prova.env con i permessi giusti e stampa solo l’impronta', () => {
    reset();
    pulisciProva();
    const r = agenteIn(`prova imposta ${SUB}`, `${PROVA_PW}\r\n`);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const j = jsonLines(r);
    expect(j).toEqual([
      { comando: `prova imposta ${SUB}`, esito: 'ok', impronta: expect.stringMatching(/^SHA256:/) },
    ]);
    const atteso = bash(`ssh-keygen -lf ${FINTO}/hostkey.pub | cut -d' ' -f2`).stdout.trim();
    expect(j[0]?.impronta).toBe(atteso);
    expect(calls()).toEqual([`ssh-keyscan -p 23 -t ed25519 -- ${SUB}.your-storagebox.de`]);
    expect(bash(`cat ${PROVA_ENV}`).stdout.trim().split('\n')).toEqual([
      `BACKUP_SFTP_USER=${SUB}`,
      `BACKUP_SFTP_HOST=${SUB}.your-storagebox.de`,
      'BACKUP_SFTP_PORT=23',
      'BACKUP_SFTP_PATH=repo',
      `RESTIC_PASSWORD=${PROVA_PW}`,
      `BACKUP_SSH_KEY_PATH=${KEYS}/ssh_key`,
      'BACKUP_KNOWN_HOSTS_PATH=/etc/amoris/backup-prova/known_hosts',
    ]);
    expect(bash(`stat -c "%U:%G %a" ${PROVA_ENV}`).stdout.trim()).toBe('root:root 600');
    expect(bash('stat -c "%U %a" /etc/amoris/backup-prova').stdout.trim()).toBe('root 755');
    expect(bash('stat -c "%u %a" /etc/amoris/backup-prova/known_hosts').stdout.trim()).toBe(
      '10003 444',
    );
    expect(bash('cat /etc/amoris/backup-prova/known_hosts').stdout).toMatch(
      new RegExp(`^\\[${SUB}\\.your-storagebox\\.de\\]:23 ssh-ed25519 \\S+\\n$`),
    );
    expect(tempVuota()).toBe('0');
    expect(calls().join('\n')).not.toContain(PROVA_PW);
    expect(r.stdout + r.stderr).not.toContain(PROVA_PW);
    expect(registri()).not.toContain(PROVA_PW);
    expect(outputs.join('\n')).not.toContain(PROVA_PW);
    // Con prova.env già presente non si cambia nulla: prima si toglie con «prova cancella».
    reset();
    const again = agenteIn(`prova imposta u000000-sub8`, `${PROVA_PW}\n`);
    expect(again.status).toBe(78);
    expect(jsonLines(again)[0]).toMatchObject({ passo: 'gia-impostato' });
    expect(calls()).toEqual([]);
    expect(bash(`grep -c ${SUB} ${PROVA_ENV}`).stdout.trim()).toBe('2');
  });

  it('prova cancella toglie prova.env e la cartella, e riesce anche se non c’erano', () => {
    reset();
    const r = agente('prova cancella');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(jsonLines(r)).toEqual([{ comando: 'prova cancella', esito: 'ok', cancellato: true }]);
    expect(bash(`test -e ${PROVA_ENV} || test -e /etc/amoris/backup-prova`).status).not.toBe(0);
    expect(jsonLines(agente('prova cancella'))).toEqual([
      { comando: 'prova cancella', esito: 'ok', cancellato: false },
    ]);
    expect(calls()).toEqual([]);
  });

  it('prova imposta rifiuta il sotto-account di produzione, senza toccare nulla', () => {
    reset();
    pulisciProva();
    put('/opt/amoris/segreti/production.env', PROD_ENV.replace('sotto-prova', SUB), '600');
    const r = agenteIn(`prova imposta ${SUB}`, `${PROVA_PW}\n`);
    put('/opt/amoris/segreti/production.env', PROD_ENV, '600');
    expect(r.status).toBe(78);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'stesso-sotto-account' });
    expect(calls()).toEqual([]);
    expect(bash(`test -e ${PROVA_ENV}`).status).not.toBe(0);
  });

  it.each([
    ['vuota', ''],
    ['corta', 'abc123\n'],
    ['maiuscole', `${PROVA_PW.toUpperCase()}\n`],
    ['65 cifre', `${PROVA_PW}0\n`],
    ['non esadecimale', `${'g'.repeat(64)}\n`],
  ])('prova imposta rifiuta una password %s con 78', (_label, input) => {
    reset();
    pulisciProva();
    const r = agenteIn(`prova imposta ${SUB}`, input);
    expect(r.status).toBe(78);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'password' });
    expect(calls()).toEqual([]);
    expect(bash(`test -e ${PROVA_ENV} || test -e /etc/amoris/backup-prova`).status).not.toBe(0);
  });

  it('prova imposta con un host dall’impronta diversa esce con 1 e non scrive nulla', () => {
    reset();
    pulisciProva();
    bash(`touch ${FINTO}/keyscan-altra`);
    const r = agenteIn(`prova imposta ${SUB}`, `${PROVA_PW}\n`);
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ esito: 'errore', passo: 'impronta-diversa' });
    expect(bash(`test -e ${PROVA_ENV} || test -e /etc/amoris/backup-prova`).status).not.toBe(0);
    expect(tempVuota()).toBe('0');
    expect(r.stdout + r.stderr).not.toContain(PROVA_PW);
  });

  it('prova imposta rifiuta una risposta di ssh-keyscan inattesa', () => {
    reset();
    pulisciProva();
    bash(`touch ${FINTO}/keyscan-male`);
    const r = agenteIn(`prova imposta ${SUB}`, `${PROVA_PW}\n`);
    expect(r.status).toBe(1);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'keyscan' });
    expect(bash(`test -e ${PROVA_ENV}`).status).not.toBe(0);
  });

  it('chiavi pubblica stampa la sola riga della chiave pubblica', () => {
    reset();
    const riga = `${bash(`cut -d' ' -f1,2 ${FINTO}/hostkey.pub`).stdout.trim()} amoris-backup`;
    put(`${KEYS}/ssh_key.pub`, `${riga}\n`, '444');
    const r = agente('chiavi pubblica');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toBe(`${riga}\n`);
    expect(calls()).toEqual([]);
  });

  it.each([
    ['due righe', 'ssh-ed25519 AAAA uno\nssh-ed25519 BBBB due\n'],
    ['un altro tipo', 'ssh-rsa AAAA amoris-backup\n'],
    ['caratteri strani', 'ssh-ed25519 AAAA $(id)\n'],
    ['vuota', ''],
  ])('chiavi pubblica con una chiave non valida (%s) esce con 78', (_label, content) => {
    reset();
    put(`${KEYS}/ssh_key.pub`, content, '444');
    const r = agente('chiavi pubblica');
    expect(r.status).toBe(78);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'chiave-pubblica' });
  });

  it('chiavi pubblica senza il file esce con 78', () => {
    reset();
    bash(`rm -f ${KEYS}/ssh_key.pub`);
    expect(agente('chiavi pubblica').status).toBe(78);
  });

  it('riferimento production esegue lo script del rilascio in uso dall’ingresso standard', () => {
    reset();
    const r = agente('riferimento production');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout.trim().split('\n')).toEqual(['{"command":"-s","outcome":"ok"}']);
    expect(calls()).toEqual([
      `docker ${COMPOSE} --profile backup run --rm -T --no-deps --entrypoint sh backup -s`,
    ]);
    expect(bash(`cat ${FINTO}/stdin-visto`).stdout).toBe(SCRIPT_RIF);
  });

  it('riferimento staging usa lo script dello staging e un file temporaneo con i soli percorsi, poi lo cancella', () => {
    reset();
    const r = agente('riferimento staging');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const c = calls();
    expect(c).toHaveLength(1);
    expect(STAGING_CALL.exec(c[0] ?? '')?.[1]).toBe('--no-deps --entrypoint sh backup -s');
    expect(bash(`cat ${FINTO}/stdin-visto`).stdout).toBe(SCRIPT_RIF);
    // Il confronto non usa il repository: nel file solo chiave e known_hosts, nessuna password.
    expect(bash(`cat ${FINTO}/env-extra-visto`).stdout.trim().split('\n')).toEqual([
      `BACKUP_SSH_KEY_PATH=${KEYS}/ssh_key`,
      `BACKUP_KNOWN_HOSTS_PATH=${KEYS}/known_hosts`,
    ]);
    expect(bash(`cat ${FINTO}/env-extra-perm`).stdout.trim()).toBe('600');
    expect(tempVuota()).toBe('0');
    expect(c.join('\n') + r.stdout + r.stderr).not.toContain(HEXPW);
  });

  it('riferimento senza lo script nel rilascio esce con 78', () => {
    reset();
    const script = `${REL}/infra/deploy/agente/riferimento.sh`;
    bash(`mv ${script} ${FINTO}/rif.salvato`);
    const r = agente('riferimento production');
    bash(`mv ${FINTO}/rif.salvato ${script}`);
    expect(r.status).toBe(78);
    expect(jsonLines(r)[0]).toMatchObject({ passo: 'script' });
    expect(calls()).toEqual([]);
  });
});

describe('riservatezza', () => {
  it('nessun segreto del file d’ambiente compare mai nelle uscite', () => {
    expect(outputs.join('\n')).not.toContain(SECRET);
  });
});
