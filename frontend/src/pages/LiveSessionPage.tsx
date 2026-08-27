import { useParams, useSearchParams } from 'react-router-dom';
import { useSessionSocket } from '../hooks/useSessionSocket';
import { SessionControls } from '../components/session/SessionControls';
import { PhoneSessionStatus } from '../components/session/PhoneSessionStatus';
import { LiveTranscriptPanel } from '../components/session/LiveTranscriptPanel';
import { LiveNotesEditor } from '../components/session/LiveNotesEditor';

// The composition root: useSessionSocket is called ONCE here and its state
// is passed down as props. SessionControls and LiveTranscriptPanel both
// need it (to send audio / to render what arrives) - if each called the
// hook itself, that's two separate sockets both joining the same room.
export function LiveSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams] = useSearchParams();
  const isPhoneSession = searchParams.get('mode') === 'phone';

  // A phone session's audio comes from Twilio, not this browser's mic -
  // this tab is only watching, so it joins passively (session:join) rather
  // than triggering session:start itself. See useSessionSocket for why that
  // distinction matters for when the session actually goes live.
  const { status, sessionPhase, finalSegments, interimText, sendAudioChunk, endSession } = useSessionSocket(sessionId ?? null, {
    role: isPhoneSession ? 'passive' : 'active',
  });

  if (!sessionId) return null;

  return (
    <div className="min-h-svh bg-slate-50 px-6 py-8">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          {isPhoneSession ? (
            <PhoneSessionStatus sessionPhase={sessionPhase} endSession={endSession} />
          ) : (
            <SessionControls sendAudioChunk={sendAudioChunk} endSession={endSession} />
          )}
          <div className="h-72">
            <LiveNotesEditor sessionId={sessionId} />
          </div>
        </div>

        <div className="h-[26rem] lg:h-auto">
          <LiveTranscriptPanel finalSegments={finalSegments} interimText={interimText} status={status} />
        </div>
      </div>
    </div>
  );
}
