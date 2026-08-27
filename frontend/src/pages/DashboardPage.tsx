import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, AudioLines, History, Loader2, LogOut, Play, Plus, Users } from 'lucide-react';
import { useAuthStore } from '../store/auth.store';
import { Button } from '../components/ui/Button';
import { AddPatientForm } from '../components/patients/AddPatientForm';
import { api } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import type { Patient } from '../types/patient';

export function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [startingSessionFor, setStartingSessionFor] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get<Patient[]>('/patients');
        if (!cancelled) setPatients(data);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err, 'Could not load patients'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePatientAdded = (patient: Patient) => {
    setPatients((prev) => [...prev, patient].sort((a, b) => a.name.localeCompare(b.name)));
    setShowAddForm(false);
  };

  const handleStartSession = async (patientId: string) => {
    setError(null);
    setStartingSessionFor(patientId);
    try {
      const { data } = await api.post<{ id: string }>('/sessions', { patientId });
      navigate(`/sessions/${data.id}/live`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not start session'));
      setStartingSessionFor(null);
    }
  };

  return (
    <div className="min-h-svh bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <AudioLines className="size-4" />
            </span>
            <span className="font-semibold text-slate-900">SpeechPath</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white">
              {user?.name
                ?.split(' ')
                .map((part) => part[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()}
            </div>
            <Button variant="secondary" className="w-auto" onClick={() => logout()}>
              <LogOut className="size-4" />
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Welcome back, {user?.name?.split(' ')[0]}</h1>
            <p className="mt-1 text-sm text-slate-500">Your patients</p>
          </div>
          {!showAddForm && (
            <Button className="w-auto" onClick={() => setShowAddForm(true)}>
              <Plus className="size-4" />
              Add patient
            </Button>
          )}
        </div>

        {showAddForm && <AddPatientForm onAdded={handlePatientAdded} onCancel={() => setShowAddForm(false)} />}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="size-4 animate-spin" />
            Loading patients…
          </div>
        ) : patients.length === 0 ? (
          <div className="mt-8 flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-300 py-12 text-center">
            <Users className="size-6 text-slate-300" />
            <p className="text-sm text-slate-500">No patients yet — add one to start a session.</p>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {patients.map((patient) => (
              <li
                key={patient.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{patient.name}</p>
                  {patient.dateOfBirth && (
                    <p className="text-xs text-slate-500">DOB: {new Date(patient.dateOfBirth).toLocaleDateString()}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/patients/${patient.id}`}>
                    <Button variant="secondary" className="w-auto">
                      <History className="size-4" />
                      History
                    </Button>
                  </Link>
                  <Button
                    variant="secondary"
                    className="w-auto"
                    loading={startingSessionFor === patient.id}
                    disabled={!!startingSessionFor}
                    onClick={() => handleStartSession(patient.id)}
                  >
                    <Play className="size-4" />
                    Start Session
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
