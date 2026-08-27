import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Mic } from 'lucide-react';
import type { FinalTranscriptSegment, SocketStatus } from '../../hooks/useSessionSocket';

interface LiveTranscriptPanelProps {
  finalSegments: FinalTranscriptSegment[];
  interimText: string;
  status?: SocketStatus;
}

// Pure/presentational: takes transcript state as props rather than calling
// useSessionSocket itself. The socket connection is owned once by whatever
// page composes this alongside SessionControls (Step J) - those need the
// SAME connection (to call sendAudioChunk/endSession on it), so each
// component opening its own would mean two sockets both joining the room,
// doubling every broadcast event for no reason.
export function LiveTranscriptPanel({ finalSegments, interimText, status }: LiveTranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  // Scroll to the newest line whenever content changes - but only if the
  // reader hasn't scrolled up to re-read something. Forcing scroll
  // unconditionally on every update (the naive version of "auto-scroll")
  // yanks the view out from under anyone reading back through the
  // transcript mid-session, which is exactly when they're most likely to
  // be scrolled up.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !autoScroll) return;
    el.scrollTop = el.scrollHeight;
  }, [finalSegments, interimText, autoScroll]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScroll(distanceFromBottom < 32);
  };

  const jumpToLatest = () => {
    setAutoScroll(true);
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const isEmpty = finalSegments.length === 0 && !interimText;

  return (
    <div data-testid="transcript" className="relative flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2.5">
        <h2 className="text-sm font-semibold text-slate-900">Live Transcript</h2>
        {status === 'connected' && (
          <span className="flex items-center gap-1.5 text-xs text-teal-700">
            <Mic className="size-3.5" />
            Listening
          </span>
        )}
        {status === 'reconnecting' && <span className="text-xs text-amber-600">Reconnecting…</span>}
      </div>

      <div ref={scrollRef} onScroll={handleScroll} className="relative flex-1 space-y-2 overflow-y-auto p-4">
        {isEmpty && <p className="text-sm italic text-slate-400">Waiting for speech…</p>}

        {finalSegments.map((segment, index) => (
          <p key={`${segment.receivedAt}-${index}`} className="text-sm leading-relaxed text-slate-900">
            {segment.text}
          </p>
        ))}

        {interimText && <p className="text-sm italic leading-relaxed text-slate-400">{interimText}</p>}
      </div>

      {!autoScroll && (
        <button
          type="button"
          onClick={jumpToLatest}
          className="absolute bottom-4 right-4 flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-lg hover:bg-slate-800"
        >
          <ArrowDown className="size-3.5" />
          Jump to latest
        </button>
      )}
    </div>
  );
}
