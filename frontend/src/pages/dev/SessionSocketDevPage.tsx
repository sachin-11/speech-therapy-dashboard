import { useState } from 'react';
import { useSessionSocket } from '../../hooks/useSessionSocket';
import { LiveTranscriptPanel } from '../../components/session/LiveTranscriptPanel';
import { LiveNotesEditor } from '../../components/session/LiveNotesEditor';
import { api } from '../../lib/api';

// Throwaway harness for verifying useSessionSocket + LiveTranscriptPanel +
// LiveNotesEditor in isolation, before the real session UI (Step J) exists
// to host them. Not linked from app nav - reachable directly at
// /dev/session-socket.
export function SessionSocketDevPage() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [patientId, setPatientId] = useState('2d79bdaa-3bdc-4cae-946f-1d79e4fb93dd');
  const [showNotes, setShowNotes] = useState(true);
  const { status, finalSegments, interimText, error } = useSessionSocket(sessionId);

  const createAndConnect = async () => {
    const { data } = await api.post('/sessions', { patientId, notes: 'dev harness' });
    setSessionId(data.id);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-xl font-semibold text-slate-900">Session dev harness</h1>

      <div className="mt-4 flex gap-2">
        <input
          value={patientId}
          onChange={(e) => setPatientId(e.target.value)}
          className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={createAndConnect}
          disabled={!!sessionId}
          className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Create session + connect
        </button>
      </div>

      <p className="mt-4 text-sm text-slate-500" data-testid="session-id">
        session: {sessionId ?? '(none)'}
      </p>
      <p className="text-sm text-slate-500" data-testid="socket-status">
        status: <span className="font-medium text-slate-900">{status}</span>
      </p>
      {error && (
        <p className="text-sm text-red-600" data-testid="socket-error">
          error: {error}
        </p>
      )}

      <div className="mt-4 h-64">
        <LiveTranscriptPanel finalSegments={finalSegments} interimText={interimText} status={status} />
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={showNotes} onChange={(e) => setShowNotes(e.target.checked)} />
        Show notes editor (uncheck to test unmount-flush)
      </label>

      {sessionId && showNotes && (
        <div className="mt-2 h-40">
          <LiveNotesEditor sessionId={sessionId} />
        </div>
      )}
    </div>
  );
}
