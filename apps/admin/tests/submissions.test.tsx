import { DensityProvider } from '@amoris/ui';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ApiModule from '../src/lib/api';
import type * as SessionModule from '../src/lib/session';

/** 1F-W6 T4 (DR-310, DR-464): schermata «Compilazioni», sola lettura. Moduli, persone e valori inventati. */

const apiMock = vi.fn();
let permissions: string[] = ['submissions.read'];

vi.mock('../src/lib/api', async () => {
  const actual = await vi.importActual<typeof ApiModule>('../src/lib/api');
  return { ...actual, api: (path: string, options?: unknown) => apiMock(path, options) };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock('../src/lib/session', async () => {
  const actual = await vi.importActual<typeof SessionModule>('../src/lib/session');
  return {
    ...actual,
    useSession: () => ({
      user: {
        userId: 'u1',
        email: 'direzione@esempio.invalid',
        fullName: 'Direzione di prova',
        mustChangePassword: false,
        permissions,
        activeRoleId: 'r1',
        activeArea: 'impostazioni',
        rolesHeld: [
          {
            roleId: 'r1',
            key: 'amministrazione',
            label: 'Amministrazione',
            areas: ['impostazioni'],
          },
        ],
      },
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
      chooseVestment: vi.fn(),
      refresh: vi.fn(),
    }),
  };
});

const { ApiError } = await import('../src/lib/api');
const { default: CompilazioniPage } = await import('../src/app/impostazioni/compilazioni/page');

const item = (over: Record<string, unknown>) => ({
  id: 's1',
  formId: 'f1',
  formTitle: 'Modulo inventato',
  submittedAt: '2026-12-01T10:00:00.000Z',
  origin: 'live',
  notificationStatus: 'sent',
  notificationError: null,
  ...over,
});

const lista = (items: unknown[], total = items.length) => ({ items, total, page: 1, pageSize: 25 });

function renderPage() {
  return render(
    <DensityProvider>
      <CompilazioniPage />
    </DensityProvider>,
  );
}

const calls = (prefix: string): string[] =>
  apiMock.mock.calls.map((call) => call[0] as string).filter((path) => path.startsWith(prefix));

describe('schermata Compilazioni', () => {
  beforeEach(() => {
    permissions = ['submissions.read'];
    apiMock.mockReset();
    apiMock.mockImplementation((path: string) => {
      if (path === '/submissions/forms') {
        return Promise.resolve({ items: [{ id: 'f1', title: 'Modulo inventato' }] });
      }
      if (path.startsWith('/submissions?')) {
        return Promise.resolve(
          lista([
            item({}),
            item({
              id: 's2',
              origin: 'migration',
              notificationStatus: 'failed',
              notificationError: 'smtp_connection',
            }),
            item({ id: 's3', notificationStatus: 'failed', notificationError: 'disabled' }),
            item({ id: 's4', notificationStatus: 'pending' }),
          ]),
        );
      }
      if (path === '/submissions/s1') {
        return Promise.resolve({
          ...item({}),
          payload: {
            nome: 'Valore Inventato',
            scelte: ['uno', 'due'],
            indirizzo: { via: 'Via Finta' },
          },
        });
      }
      return Promise.resolve({});
    });
  });

  it('elenco: modulo, data, origine e stato della notifica, senza contenuto', async () => {
    renderPage();
    const riga = (await screen.findAllByText('Modulo inventato', { selector: 'td' }))[0]?.closest(
      'tr',
    ) as HTMLElement;
    expect(within(riga).getByText('Inviata')).toBeInTheDocument();
    expect(within(riga).getByText('Dal sito')).toBeInTheDocument();
    expect(screen.getByText('Importata')).toBeInTheDocument();
    expect(screen.getByText(/Non riuscita.*connessione/)).toBeInTheDocument();
    expect(screen.getByText('Invio spento')).toBeInTheDocument();
    expect(screen.getByText('Non ancora tentata')).toBeInTheDocument();
    expect(screen.queryByText('Valore Inventato')).not.toBeInTheDocument();
    expect(calls('/submissions/s')).toEqual([]);
  });

  it('dettaglio: si apre su richiesta e mostra il contenuto in sola lettura', async () => {
    const user = userEvent.setup();
    renderPage();
    const riga = (await screen.findAllByText('Modulo inventato', { selector: 'td' }))[0]?.closest(
      'tr',
    ) as HTMLElement;
    await user.click(within(riga).getByRole('button', { name: /Apri/ }));
    expect(await screen.findByText('Valore Inventato')).toBeInTheDocument();
    expect(screen.getByText('uno, due')).toBeInTheDocument();
    expect(screen.getByText(/Via Finta/)).toBeInTheDocument();
    expect(calls('/submissions/s1')).toHaveLength(1);
    // Nessun controllo di modifica o cancellazione.
    expect(
      screen.queryByRole('button', { name: /Elimina|Modifica|Salva/ }),
    ).not.toBeInTheDocument();
  });

  it('filtri per modulo e date si mandano all’API con la pagina da 1', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByText('Modulo inventato', { selector: 'td' });
    await user.selectOptions(screen.getByLabelText('Modulo'), 'f1');
    await user.type(screen.getByLabelText('Dal giorno'), '2026-12-01');
    await user.type(screen.getByLabelText('Al giorno'), '2026-12-09');
    await user.click(screen.getByRole('button', { name: 'Applica i filtri' }));
    await waitFor(() => {
      const last = calls('/submissions?').at(-1) ?? '';
      expect(last).toContain('formId=f1');
      expect(last).toContain('from=2026-12-01');
      expect(last).toContain('to=2026-12-09');
      expect(last).toContain('page=1');
    });
  });

  it('senza il permesso non chiama l’API e lo dice', async () => {
    permissions = ['audit.read'];
    renderPage();
    expect(await screen.findByText(/non hai il permesso/i)).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalled();
  });

  it('un errore dell’API si mostra senza far cadere la pagina', async () => {
    apiMock.mockImplementation((path: string) =>
      path === '/submissions/forms'
        ? Promise.resolve({ items: [] })
        : Promise.reject(new ApiError(403, 'FORBIDDEN', 'Non hai i permessi necessari.')),
    );
    renderPage();
    expect(await screen.findByText('Non hai i permessi necessari.')).toBeInTheDocument();
  });
});
