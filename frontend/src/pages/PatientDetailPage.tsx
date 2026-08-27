import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, FileText, Loader2, Phone, Play } from 'lucide-react';
import { api } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/session/StatusBadge';
import type { Patient } from '../types/patient';
import type { SpeechSession } from '../types/session';

export function PatientDetailPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [sessions, setSessions] = useState<SpeechSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingSession, setStartingSession] = useState(false);
  const [callingPatient, setCallingPatient] = useState(false);

  useEffect(() => {
    if (!patientId) return;
    let cancelled = false;
    (async () => {
      try {
        const [patientRes, sessionsRes] = await Promise.all([
          api.get<Patient>(`/patients/${patientId}`),
          api.get<SpeechSession[]>('/sessions', { params: { patientId } }),
        ]);
        if (!cancelled) {
          setPatient(patientRes.data);
          setSessions(sessionsRes.data);
        }
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, 'Could not load patient'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  const handleNewSession = async () => {
    if (!patientId) return;
    setStartingSession(true);
    setError(null);
    try {
      const { data } = await api.post<{ id: string }>('/sessions', { patientId });
      navigate(`/sessions/${data.id}/live`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not start session'));
      setStartingSession(false);
    }
  };

  const handleCallPatient = async () => {
    if (!patientId) return;
    setCallingPatient(true);
    setError(null);
    try {
      const { data: session } = await api.post<{ id: string }>('/sessions', { patientId });
      await api.post(`/sessions/${session.id}/call`);
      navigate(`/sessions/${session.id}/live?mode=phone`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not place the call'));
      setCallingPatient(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Loading…
      </div>
    );
  }

  return (
    <div className="min-h-svh bg-slate-50 px-6 py-8">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="flex w-fit items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="size-4" />
          Back to patients
        </Link>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </div>
        )}

        {patient && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">{patient.name}</h1>
              <p className="mt-1 text-sm text-slate-500">
                {patient.dateOfBirth && <>DOB: {new Date(patient.dateOfBirth).toLocaleDateString()}</>}
                {patient.dateOfBirth && patient.phone && ' · '}
                {patient.phone}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {patient.phone && (
                <Button variant="secondary" className="w-auto" loading={callingPatient} onClick={handleCallPatient}>
                  <Phone className="size-4" />
                  Call patient
                </Button>
              )}
              <Button className="w-auto" loading={startingSession} onClick={handleNewSession}>
                <Play className="size-4" />
                New session
              </Button>
            </div>
          </div>
        )}

        <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-slate-400">Session history</h2>

        {sessions.length === 0 ? (
          <div className="mt-3 flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-300 py-12 text-center">
            <FileText className="size-6 text-slate-300" />
            <p className="text-sm text-slate-500">No sessions yet.</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link
                  to={`/sessions/${session.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 hover:border-teal-300"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {new Date(session.date).toLocaleDateString(undefined, {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {session.transcript?.trim() || session.notes?.trim() || 'No notes or transcript'}
                    </p>
                  </div>
                  <StatusBadge status={session.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
