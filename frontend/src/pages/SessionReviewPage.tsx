import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/session/StatusBadge';
import type { SpeechSession } from '../types/session';

export function SessionReviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [session, setSession] = useState<SpeechSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get<SpeechSession>(`/sessions/${sessionId}`);
        if (!cancelled) setSession(data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, 'Could not load session'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Loading…
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-2 text-center">
        <AlertCircle className="size-6 text-red-500" />
        <p className="text-sm text-red-600">{error ?? 'Session not found'}</p>
        <Link to="/" className="text-sm text-teal-700 underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-svh bg-slate-50 px-6 py-8">
      <div className="mx-auto max-w-3xl">
        <Link to={`/patients/${session.patientId}`} className="flex w-fit items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="size-4" />
          Back to patient
        </Link>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">
              {new Date(session.date).toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {session.startedAt && `Started ${new Date(session.startedAt).toLocaleTimeString()}`}
              {session.endedAt && ` · Ended ${new Date(session.endedAt).toLocaleTimeString()}`}
            </p>
          </div>
          <StatusBadge status={session.status} />
        </div>

        {session.status !== 'ENDED' && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <span>This session is still {session.status === 'IN_PROGRESS' ? 'in progress' : 'scheduled'}.</span>
            <Link to={`/sessions/${session.id}/live`}>
              <Button className="w-auto" variant="secondary">
                Open live session
              </Button>
            </Link>
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">Transcript</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {session.transcript?.trim() || <span className="italic text-slate-400">No transcript recorded.</span>}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-900">Notes</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {session.notes?.trim() || <span className="italic text-slate-400">No notes.</span>}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
