/** Forma delle risposte di `GET /submissions`, che rispecchia packages/contracts/src/submissions.ts. */
export interface SubmissionItem {
  readonly id: string;
  readonly formId: string;
  readonly formTitle: string;
  readonly submittedAt: string;
  readonly origin: 'live' | 'migration';
  readonly notificationStatus: 'sent' | 'failed' | 'pending';
  readonly notificationError: string | null;
}

export interface SubmissionList {
  readonly items: readonly SubmissionItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface SubmissionDetail extends SubmissionItem {
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface SubmissionFilters {
  readonly formId: string;
  readonly fromDay: string;
  readonly toDay: string;
}

export const NO_FILTERS: SubmissionFilters = { formId: '', fromDay: '', toDay: '' };
export const PAGE_SIZE = 25;
