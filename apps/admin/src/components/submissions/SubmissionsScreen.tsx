'use client';

import {
  Alert,
  Button,
  DataTable,
  PageHeader,
  Pagination,
  SelectField,
  TextField,
} from '@amoris/ui';
import type { DataTableColumn } from '@amoris/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { AreaShell } from '../AreaShell';
import { auditErrorMessage, dateTime } from '../audit/auditFormat';
import {
  SUBMISSIONS_PERMISSION,
  buildListPath,
  notificationLabel,
  originLabel,
  valueText,
} from './submissionFormat';
import { NO_FILTERS, PAGE_SIZE } from './types';
import type { SubmissionDetail, SubmissionFilters, SubmissionItem, SubmissionList } from './types';
import './Submissions.css';

interface FormOption {
  readonly id: string;
  readonly title: string;
}

const BREADCRUMBS = [{ label: 'Impostazioni', href: '/impostazioni' }, { label: 'Compilazioni' }];

function DetailPanel({
  detail,
  onClose,
}: {
  readonly detail: SubmissionDetail;
  readonly onClose: () => void;
}): React.JSX.Element {
  return (
    <section className="amoris-submissions__detail" aria-label="Dettaglio della compilazione">
      <h2>{detail.formTitle}</h2>
      <p>
        {dateTime(detail.submittedAt)} · {originLabel(detail.origin)} · {notificationLabel(detail)}
      </p>
      <dl className="amoris-submissions__fields">
        {Object.entries(detail.payload).map(([key, value]) => (
          <div key={key} style={{ display: 'contents' }}>
            <dt>{key}</dt>
            <dd>{valueText(value)}</dd>
          </div>
        ))}
      </dl>
      <Button variant="secondary" onClick={onClose}>
        Chiudi il dettaglio
      </Button>
    </section>
  );
}

/**
 * «Compilazioni»: elenco e dettaglio in sola lettura (DR-310). Ogni consultazione resta nel registro
 * lato API; qui l'elenco non porta contenuto e il dettaglio si apre solo su richiesta.
 */
export function SubmissionsScreen(): React.JSX.Element {
  const { user } = useSession();
  const allowed = user?.permissions.includes(SUBMISSIONS_PERMISSION) ?? false;
  const [forms, setForms] = useState<readonly FormOption[]>([]);
  const [draft, setDraft] = useState<SubmissionFilters>(NO_FILTERS);
  const [applied, setApplied] = useState<SubmissionFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [list, setList] = useState<SubmissionList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<SubmissionDetail | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    if (!allowed) return;
    api<{ items: FormOption[] }>('/submissions/forms')
      .then((result) => setForms(result.items))
      .catch(() => setForms([]));
  }, [allowed]);

  const load = useCallback(async (filters: SubmissionFilters, nextPage: number) => {
    const mine = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await api<SubmissionList>(buildListPath(filters, nextPage));
      if (mine === requestId.current) setList(result);
    } catch (caught) {
      if (mine !== requestId.current) return;
      setList(null);
      setError(auditErrorMessage(caught));
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (allowed) void load(applied, page);
  }, [allowed, applied, page, load]);

  async function openDetail(id: string): Promise<void> {
    setError(null);
    try {
      setDetail(await api<SubmissionDetail>(`/submissions/${encodeURIComponent(id)}`));
    } catch (caught) {
      setError(auditErrorMessage(caught));
    }
  }

  const columns: DataTableColumn<SubmissionItem>[] = [
    { key: 'form', header: 'Modulo', render: (row) => row.formTitle },
    { key: 'when', header: 'Data e ora', render: (row) => dateTime(row.submittedAt) },
    { key: 'origin', header: 'Origine', render: (row) => originLabel(row.origin) },
    { key: 'notification', header: 'Notifica', render: (row) => notificationLabel(row) },
    {
      key: 'open',
      header: 'Dettaglio',
      render: (row) => (
        <Button variant="tertiary" onClick={() => void openDetail(row.id)}>
          Apri
        </Button>
      ),
    },
  ];

  return (
    <AreaShell area="impostazioni" sectionId="compilazioni" breadcrumbs={BREADCRUMBS}>
      <PageHeader
        title="Compilazioni"
        summary="Le compilazioni dei moduli del sito, in sola lettura. Ogni consultazione resta nel registro delle operazioni."
        loading={allowed && loading}
      />
      {!allowed ? (
        <Alert variant="error" title="Accesso non consentito">
          Non hai il permesso di leggere le compilazioni.
        </Alert>
      ) : (
        <>
          <form
            className="amoris-submissions__filters"
            aria-label="Filtri delle compilazioni"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setApplied(draft);
            }}
          >
            <SelectField
              label="Modulo"
              value={draft.formId}
              onChange={(event) => setDraft({ ...draft, formId: event.target.value })}
              options={[
                { value: '', label: 'Tutti i moduli' },
                ...forms.map((form) => ({ value: form.id, label: form.title })),
              ]}
            />
            <TextField
              label="Dal giorno"
              type="date"
              value={draft.fromDay}
              onChange={(event) => setDraft({ ...draft, fromDay: event.target.value })}
            />
            <TextField
              label="Al giorno"
              type="date"
              value={draft.toDay}
              onChange={(event) => setDraft({ ...draft, toDay: event.target.value })}
            />
            <div className="amoris-submissions__filter-actions">
              <Button type="submit">Applica i filtri</Button>
              <Button
                variant="tertiary"
                onClick={() => {
                  setDraft(NO_FILTERS);
                  setPage(1);
                  setApplied(NO_FILTERS);
                }}
              >
                Azzera i filtri
              </Button>
            </div>
          </form>

          {error ? (
            <div className="amoris-submissions__error">
              <Alert variant="error" title="Non è stato possibile">
                {error}
              </Alert>
            </div>
          ) : null}

          {list ? (
            <>
              <DataTable
                caption="Compilazioni dei moduli, dalla più recente"
                columns={columns}
                rows={[...list.items]}
                getRowId={(row) => row.id}
                loading={loading}
                emptyText="Nessuna compilazione corrisponde ai filtri."
              />
              <Pagination
                page={page}
                totalItems={list.total}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                pageSizeOptions={[PAGE_SIZE]}
              />
            </>
          ) : null}

          {detail ? <DetailPanel detail={detail} onClose={() => setDetail(null)} /> : null}
        </>
      )}
    </AreaShell>
  );
}
