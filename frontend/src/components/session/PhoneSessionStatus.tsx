import { Loader2, Phone, PhoneOff } from 'lucide-react';
import type { SessionPhase } from '../../hooks/useSessionSocket';
import { Button } from '../ui/Button';

interface PhoneSessionStatusProps {
  sessionPhase: SessionPhase;
  endSession: () => void;
}

const COPY: Record<SessionPhase, { title: string; detail: string }> = {
  waiting: { title: 'Calling…', detail: 'Waiting for the patient to pick up.' },
  live: { title: 'Call connected', detail: 'Listening — the transcript updates as they speak.' },
  ended: { title: 'Call ended', detail: 'This session is complete.' },
};

export function PhoneSessionStatus({ sessionPhase, endSession }: PhoneSessionStatusProps) {
  const { title, detail } = COPY[sessionPhase];

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
      <span
        className={
          'mx-auto flex size-12 items-center justify-center rounded-full ' +
          (sessionPhase === 'live' ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-500')
        }
      >
        {sessionPhase === 'waiting' ? (
          <Loader2 className="size-5 animate-spin" />
        ) : sessionPhase === 'live' ? (
          <Phone className="size-5" />
        ) : (
          <PhoneOff className="size-5" />
        )}
      </span>
      <h2 className="mt-3 text-base font-semibold text-slate-900" data-testid="recording-phase" data-phase={sessionPhase}>
        {title}
      </h2>
      <p className="mt-1 text-sm text-slate-500">{detail}</p>

      {sessionPhase !== 'ended' && (
        <Button variant="secondary" className="mx-auto mt-4 w-auto bg-red-600 text-white hover:bg-red-700" onClick={endSession}>
          End session
        </Button>
      )}
    </div>
  );
}
