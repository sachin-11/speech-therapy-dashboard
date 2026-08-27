import { useRef, useState } from 'react';
import { useLiveWaveform } from '../../hooks/useLiveWaveform';

// Throwaway harness for verifying useLiveWaveform in isolation, before the
// real session UI (Step J) exists to host it. Not linked from app nav -
// reachable directly at /dev/waveform.
export function WaveformDevPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  useLiveWaveform({ stream, canvasRef });

  const start = async () => {
    setError(null);
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      setStream(mic);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const stop = () => {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-xl font-semibold text-slate-900">useLiveWaveform dev harness</h1>
      <p className="mt-1 text-sm text-slate-500" data-testid="mic-status">
        {stream ? 'mic: live' : 'mic: stopped'}
      </p>

      <canvas ref={canvasRef} className="mt-4 h-40 w-full rounded-lg border border-slate-200 bg-white" />

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={start}
          disabled={!!stream}
          className="rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Start mic
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={!stream}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50"
        >
          Stop mic
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
