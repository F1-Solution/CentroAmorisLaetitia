import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Form } from '../../src/render/Form.js';
import { testBlockId } from '../helpers.js';
import type { FormData } from '../../src/render/data-maps.js';

/** 1F-W6 T7 (DR-466, DR-468, DR-469, DR-470): avvisi privacy nel modulo e prima di PayPal. */

const uuid = '11111111-1111-4111-8111-111111111111';

const ENROLLMENT =
  'Il Centro usa i dati richiesti per gestire la tua iscrizione al corso. I campi obbligatori servono per dare seguito alla domanda.';
const MEMBERSHIP =
  'Il Centro usa i dati richiesti per gestire la tua domanda di adesione. I campi obbligatori servono per dare seguito alla domanda.';
const CONTACT = 'Il Centro usa i dati che inserisci per rispondere al tuo messaggio.';

const baseForm: FormData = {
  id: uuid,
  slug: 'modulo-sintetico',
  title: 'Modulo',
  confirmationMessage: null,
  requiresPayment: false,
  privacyNotice: 'enrollment',
  fields: [
    {
      id: 'f1',
      type: 'text',
      label: 'Nome',
      required: true,
      order: 0,
      description: null,
      options: {},
    },
  ],
  payment: null,
};

const block = (origin: 'divi' | 'wpforms') => ({
  type: 'form' as const,
  id: testBlockId(),
  props: { formId: uuid, origin, showTitle: false, showDescription: false, classes: [] },
  children: [],
});

describe('Avviso privacy nel modulo', () => {
  const cases = [
    ['enrollment', ENROLLMENT],
    ['membership', MEMBERSHIP],
    ['contact', CONTACT],
  ] as const;

  for (const origin of ['wpforms', 'divi'] as const) {
    for (const [notice, text] of cases) {
      it(`${origin}: tipo ${notice} mostra il testo fisso e il rimando all’informativa`, () => {
        const { container } = render(
          <Form block={block(origin)} form={{ ...baseForm, privacyNotice: notice }} />,
        );
        const paragraph = container.querySelector('.blk-form-privacy');
        expect(paragraph?.textContent).toBe(`${text} Leggi l’informativa privacy.`);
        const link = paragraph?.querySelector('a');
        expect(link?.getAttribute('href')).toBe('/informativa-privacy/');
        expect(link?.textContent).toBe('Leggi l’informativa privacy');
      });
    }

    it(`${origin}: l’avviso sta prima del pulsante e non c’è casella di consenso`, () => {
      const { container } = render(<Form block={block(origin)} form={baseForm} />);
      const paragraph = container.querySelector('.blk-form-privacy');
      const button = container.querySelector('button[type="submit"]');
      expect(paragraph).not.toBeNull();
      expect(
        paragraph!.compareDocumentPosition(button!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    });
  }

  it('il contatto non cita informazioni riservate né canali dedicati (DR-469)', () => {
    const { container } = render(
      <Form block={block('divi')} form={{ ...baseForm, privacyNotice: 'contact' }} />,
    );
    expect(container.querySelector('.blk-form-privacy')?.textContent).not.toMatch(
      /riservat|canale/i,
    );
  });
});

describe('Avviso PayPal nella conferma (DR-470)', () => {
  const PAYPAL =
    'Prosegui su PayPal per pagare. PayPal tratta i dati del pagamento secondo la propria informativa. Il Centro usa le informazioni della transazione a cui ha accesso per gestire il versamento.';

  async function submitWith(
    payment: { required: boolean; amount: number | null; url: string | null },
    paying = true,
  ) {
    const originalFetch = global.fetch;
    global.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, confirmationMessage: 'Ricevuto!', payment }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    try {
      const view = render(
        <Form
          block={block('wpforms')}
          form={{
            ...baseForm,
            requiresPayment: paying,
            payment: paying ? { amount: 10, url: null } : null,
          }}
        />,
      );
      expect(view.container.textContent).not.toContain('Prosegui su PayPal');
      fireEvent.change(view.getByLabelText(/^Nome/), { target: { value: 'Mario' } });
      fireEvent.click(view.getByText('Invia'));
      await view.findByText('Ricevuto!');
      return view;
    } finally {
      global.fetch = originalFetch;
    }
  }

  it('con il link di pagamento, l’avviso sta subito sopra «Vai al pagamento»', async () => {
    const { container } = await submitWith({
      required: true,
      amount: 10,
      url: 'https://www.paypal.com/pay/sintetico',
    });
    const notice = container.querySelector('.blk-form-paypal');
    expect(notice?.textContent).toBe(PAYPAL);
    const link = container.querySelector('a[href="https://www.paypal.com/pay/sintetico"]');
    expect(link?.textContent).toBe('Vai al pagamento');
    expect(notice!.nextElementSibling).toBe(link!.closest('.blk-form-payment'));
  });

  it('senza link di pagamento l’avviso non compare', async () => {
    const { container } = await submitWith({ required: true, amount: 10, url: null });
    expect(container.querySelector('.blk-form-paypal')).toBeNull();
  });

  it('senza pagamento richiesto l’avviso non compare', async () => {
    const { container } = await submitWith({ required: false, amount: null, url: null }, false);
    expect(container.querySelector('.blk-form-paypal')).toBeNull();
  });
});
