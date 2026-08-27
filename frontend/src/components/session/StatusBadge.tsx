import { clsx } from 'clsx';
import type { SessionStatus } from '../../types/session';

const LABELS: Record<SessionStatus, string> = {
  SCHEDULED: 'Scheduled',
  IN_PROGRESS: 'In progress',
  ENDED: 'Ended',
};

const STYLES: Record<SessionStatus, string> = {
  SCHEDULED: 'bg-slate-100 text-slate-600',
  IN_PROGRESS: 'bg-amber-100 text-amber-700',
  ENDED: 'bg-teal-50 text-teal-700',
};

export function StatusBadge({ status }: { status: SessionStatus }) {
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', STYLES[status])}>
      {LABELS[status]}
    </span>
  );
}
