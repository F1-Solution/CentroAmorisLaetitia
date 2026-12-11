'use client';

import { Alert, DataTable, PageHeader, SelectField } from '@amoris/ui';
import type { DataTableColumn } from '@amoris/ui';
import { FORM_PRIVACY_NOTICES, FORM_PRIVACY_NOTICE_LABELS } from '@amoris/contracts/forms';
import type { AdminForm, FormPrivacyNotice } from '@amoris/contracts/forms';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { AreaShell } from '../AreaShell';
import { auditErrorMessage } from '../audit/auditFormat';

const PERMISSION = 'site.settings.write';
const BREADCRUMBS = [{ label: 'Impostazioni', href: '/impostazioni' }, { label: 'Moduli' }];
const OPTIONS = FORM_PRIVACY_NOTICES.map((value) => ({
  value,
  label: FORM_PRIVACY_NOTICE_LABELS[value],
}));

/** «Moduli»: per ogni modulo si sceglie l'avviso privacy mostrato sotto i campi (DR-468). */
export function FormsScreen(): React.JSX.Element {
  const { user } = useSession();
  const allowed = user?.permissions.includes(PERMISSION) ?? false;
  const [forms, setForms] = useState<readonly AdminForm[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) return;
    api<{ items: AdminForm[] }>('/forms')
      .then((result) => setForms(result.items))
      .catch((caught: unknown) => setError(auditErrorMessage(caught)));
  }, [allowed]);

  async function change(form: AdminForm, privacyNotice: FormPrivacyNotice): Promise<void> {
    setError(null);
    setSaved(null);
    try {
      const updated = await api<AdminForm>(`/forms/${encodeURIComponent(form.id)}`, {
        method: 'PATCH',
        body: { privacyNotice },
      });
      setForms((current) => current?.map((row) => (row.id === updated.id ? updated : row)) ?? null);
      setSaved(`Salvato: ${form.title}.`);
    } catch (caught) {
      setError(auditErrorMessage(caught));
    }
  }

  const columns: DataTableColumn<AdminForm>[] = [
    { key: 'title', header: 'Modulo', render: (row) => row.title },
    {
      key: 'notice',
      header: 'Tipo di avviso',
      render: (row) => (
        <SelectField
          label={`Tipo di avviso privacy: ${row.title}`}
          value={row.privacyNotice}
          onChange={(event) => void change(row, event.target.value as FormPrivacyNotice)}
          options={OPTIONS}
        />
      ),
    },
  ];

  return (
    <AreaShell area="impostazioni" sectionId="moduli" breadcrumbs={BREADCRUMBS}>
      <PageHeader
        title="Moduli"
        summary="Il tipo di avviso privacy che ogni modulo mostra prima del pulsante di invio."
        loading={allowed && forms === null && error === null}
      />
      {!allowed ? (
        <Alert variant="error" title="Accesso non consentito">
          Non hai il permesso di modificare i moduli.
        </Alert>
      ) : (
        <>
          {error ? (
            <Alert variant="error" title="Non è stato possibile">
              {error}
            </Alert>
          ) : null}
          {saved ? (
            <Alert variant="success" title="Modifica registrata">
              {saved}
            </Alert>
          ) : null}
          {forms ? (
            <DataTable
              caption="Moduli del sito"
              columns={columns}
              rows={[...forms]}
              getRowId={(row) => row.id}
              emptyText="Nessun modulo."
            />
          ) : null}
        </>
      )}
    </AreaShell>
  );
}
