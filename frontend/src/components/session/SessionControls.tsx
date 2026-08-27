import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Mic, Pause, Play, Square } from 'lucide-react';
import { useLiveWaveform } from '../../hooks/useLiveWaveform';
import { downsampleAndEncode, int16ToBase64 } from '../../lib/audio';
import { Button } from '../ui/Button';

// Must match backend TranscriptionService's BROWSER_AUDIO_FORMAT.
const TARGET_SAMPLE_RATE = 16000;

type RecordingPhase = 'idle' | 'recording' | 'paused' | 'ended';

interface SessionControlsProps {
  sendAudioChunk: (chunk: string, seq?: number) => void;
  endSession: () => void;
}

export function SessionControls({ sendAudioChunk, endSession }: SessionControlsProps) {
  const [phase, setPhase] = useState<RecordingPhase>('idle');
  const [micError, setMicError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Waveform visualization (Step F) - its own AudioContext, purely for
  // drawing. Separate from the capture pipeline below rather than sharing
  // one context: useLiveWaveform builds its AudioContext lazily inside a
  // useEffect keyed on `stream`, so reaching into it from here would mean
  // depending on hook-internal timing/ordering across two separate hooks.
  // Two lightweight contexts consuming the same MediaStream (one doing
  // FFT-for-drawing, one doing PCM-for-sending) is simpler and safe -
  // MediaStream supports multiple independent consumers fine.
  useLiveWaveform({ stream, canvasRef });

  // Capture pipeline: mic -> raw PCM -> resampled to 16kHz -> base64 -> WS.
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const seqRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);

  const startCapture = (mic: MediaStream) => {
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(mic);

    // ScriptProcessorNode is deprecated in favor of AudioWorkletNode (which
    // runs off the main thread), but it's simple - one callback handed a
    // Float32Array of raw samples - and still fully supported everywhere.
    // 4096 samples/callback @ a typical 48kHz device rate is ~85ms/chunk.
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = (event) => {
      const float32 = event.inputBuffer.getChannelData(0);
      const pcm16 = downsampleAndEncode(float32, ctx.sampleRate, TARGET_SAMPLE_RATE);
      sendAudioChunk(int16ToBase64(pcm16), seqRef.current++);
    };

    source.connect(processor);
    // ScriptProcessorNode only fires onaudioprocess while connected into
    // the graph up to the destination - route through a silent gain node
    // so the mic isn't also echoed back out of the speakers.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    processor.connect(mute);
    mute.connect(ctx.destination);

    captureCtxRef.current = ctx;
    processorRef.current = processor;
  };

  const stopCapture = () => {
    processorRef.current?.disconnect();
    processorRef.current = null;
    void captureCtxRef.current?.close();
    captureCtxRef.current = null;
  };

  const handleStart = async () => {
    setMicError(null);
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = mic;
      setStream(mic);
      startCapture(mic);
      setPhase('recording');
    } catch (err) {
      setMicError((err as Error).message);
    }
  };

  const handlePause = () => {
    void captureCtxRef.current?.suspend();
    setPhase('paused');
  };

  const handleResume = () => {
    void captureCtxRef.current?.resume();
    setPhase('recording');
  };

  const handleEnd = () => {
    stopCapture();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
    endSession();
    setPhase('ended');
  };

  // Cleanup on unmount - this matters even though handleEnd exists,
  // because handleEnd only runs if the therapist clicks "End". If they
  // instead navigate away or close the tab mid-recording, this effect's
  // cleanup is the only thing that still runs:
  //
  //  - stream.getTracks().forEach(t => t.stop()) releases the actual mic
  //    hardware. Skip it and the browser's recording indicator (the red
  //    dot/icon) stays on and the device stays locked to this tab even
  //    though the page showing it is gone - the user has to notice and
  //    close the tab themselves to get their mic back.
  //  - AudioContext.close() releases a real OS-level audio thread/device
  //    handle, not just JS heap memory - garbage collection alone never
  //    reclaims it. Browsers cap how many AudioContexts can be open at
  //    once (Chrome: a few hundred); leave one open per unmounted session
  //    page and repeat use of the app eventually hits that ceiling and
  //    `new AudioContext()` starts throwing for everyone, not just the
  //    leaked ones.
  useEffect(() => {
    return () => {
      stopCapture();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <canvas ref={canvasRef} className="h-20 w-full rounded-md border border-slate-100 bg-slate-50" />

      <div className="mt-3 flex items-center gap-2">
        {phase === 'idle' && (
          <Button onClick={handleStart} className="w-auto">
            <Mic className="size-4" />
            Start
          </Button>
        )}

        {phase === 'recording' && (
          <>
            <Button variant="secondary" onClick={handlePause} className="w-auto">
              <Pause className="size-4" />
              Pause
            </Button>
            <Button onClick={handleEnd} className="w-auto bg-red-600 hover:bg-red-700">
              <Square className="size-4" />
              End
            </Button>
          </>
        )}

        {phase === 'paused' && (
          <>
            <Button onClick={handleResume} className="w-auto">
              <Play className="size-4" />
              Resume
            </Button>
            <Button onClick={handleEnd} className="w-auto bg-red-600 hover:bg-red-700">
              <Square className="size-4" />
              End
            </Button>
          </>
        )}

        {phase === 'ended' && <span className="text-sm text-slate-500">Session ended</span>}

        <span className="ml-auto text-xs font-medium uppercase tracking-wide text-slate-400" data-testid="recording-phase">
          {phase}
        </span>
      </div>

      {micError && (
        <div className="mt-3 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="size-4 shrink-0" />
          {micError}
        </div>
      )}
    </div>
  );
}
