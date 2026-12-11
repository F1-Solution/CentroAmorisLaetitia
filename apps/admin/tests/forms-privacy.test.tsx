import { DensityProvider } from '@amoris/ui';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ApiModule from '../src/lib/api';
import type * as SessionModule from '../src/lib/session';

/** 1F-W6 T7 (DR-468): schermata «Moduli», tipo di avviso privacy. Moduli inventati. */

const apiMock = vi.fn();
let permissions: string[] = ['site.settings.write'];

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

const { default: ModuliPage } = await import('../src/app/impostazioni/moduli/page');

const form = (over: Record<string, unknown>) => ({
  id: 'f1',
  slug: 'modulo-uno',
  title: 'Modulo uno',
  isActive: true,
  privacyNotice: 'enrollment',
  ...over,
});

function renderPage() {
  return render(
    <DensityProvider>
      <ModuliPage />
    </DensityProvider>,
  );
}

describe('schermata Moduli', () => {
  beforeEach(() => {
    permissions = ['site.settings.write'];
    apiMock.mockReset();
    apiMock.mockImplementation((path: string, options?: { method?: string; body?: unknown }) => {
      if (path === '/forms') {
        return Promise.resolve({
          items: [form({}), form({ id: 'f2', title: 'Modulo due', privacyNotice: 'contact' })],
        });
      }
      if (options?.method === 'PATCH') {
        return Promise.resolve(
          form({ privacyNotice: (options.body as { privacyNotice: string }).privacyNotice }),
        );
      }
      return Promise.resolve({});
    });
  });

  it('elenca i moduli con il tipo di avviso e le etichette italiane', async () => {
    renderPage();
    const first = await screen.findByLabelText('Tipo di avviso privacy: Modulo uno');
    expect(first).toHaveValue('enrollment');
    expect(screen.getByLabelText('Tipo di avviso privacy: Modulo due')).toHaveValue('contact');
    for (const label of ['Iscrizione', 'Adesione', 'Contatto']) {
      expect(screen.getAllByRole('option', { name: label }).length).toBeGreaterThan(0);
    }
  });

  it('cambiare il tipo salva con PATCH sul modulo', async () => {
    const user = userEvent.setup();
    renderPage();
    const select = await screen.findByLabelText('Tipo di avviso privacy: Modulo uno');
    await user.selectOptions(select, 'membership');
    await waitFor(() =>
      expect(apiMock).toHaveBeenCalledWith('/forms/f1', {
        method: 'PATCH',
        body: { privacyNotice: 'membership' },
      }),
    );
    expect(await screen.findByText(/Salvato/)).toBeInTheDocument();
  });

  it('senza il permesso non chiama l’API e lo dice', async () => {
    permissions = ['audit.read'];
    renderPage();
    expect(await screen.findByText(/non hai il permesso/i)).toBeInTheDocument();
    expect(apiMock).not.toHaveBeenCalled();
  });
});
