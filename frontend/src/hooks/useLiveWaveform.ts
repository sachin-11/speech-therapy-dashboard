import { useEffect, useRef, type RefObject } from 'react';

interface UseLiveWaveformOptions {
  /** Mic (or any audio) stream to visualize. Pass null while there's nothing to draw. */
  stream: MediaStream | null;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  color?: string;
  lineWidth?: number;
}

/**
 * Draws a live oscilloscope-style waveform for `stream` onto `canvasRef`.
 *
 * The waveform is painted directly on the canvas from inside a
 * requestAnimationFrame loop - it never touches React state. Audio amplitude
 * changes ~60 times a second; running that through setState would re-render
 * the component (and everything under it) 60x/sec for pixels that live
 * entirely on a canvas React isn't tracking anyway. rAF + direct canvas
 * drawing is the standard way to keep a UI-framework-driven page in sync
 * with a media-timeline-driven animation without fighting the framework.
 */
export function useLiveWaveform({ stream, canvasRef, color = '#0f766e', lineWidth = 2 }: UseLiveWaveformOptions) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!stream || !canvas) return;

    const canvasCtx = canvas.getContext('2d');
    if (!canvasCtx) return;

    // Match the canvas's backing resolution to its displayed size (accounting
    // for device pixel ratio) so the line is crisp on high-DPI screens
    // instead of stretched from a default 300x150 canvas buffer.
    const dpr = window.devicePixelRatio || 1;
    const { width: cssWidth, height: cssHeight } = canvas.getBoundingClientRect();
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
    canvasCtx.scale(dpr, dpr);

    const audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);

    audioContextRef.current = audioContext;
    analyserRef.current = analyser;

    // Sized to fftSize, not fftSize/2 - see getByteTimeDomainData note below.
    const data = new Uint8Array(analyser.fftSize);
    let rafId: number;

    const draw = () => {
      rafId = requestAnimationFrame(draw);

      // getByteTimeDomainData (NOT getByteFrequencyData) is what makes this
      // a *waveform*: it samples the raw signal's amplitude at each point in
      // time - literally the shape of the sound wave, centered on 128 (0-255
      // unsigned byte) with silence sitting flat at the midline. That's the
      // classic oscilloscope trace this hook draws.
      //
      // getByteFrequencyData runs an FFT and returns energy PER FREQUENCY
      // BIN for the current frame - that's the data behind a bar-style
      // equalizer/spectrum view (which frequencies are present, not what the
      // wave looks like over time). Different question, different visual;
      // wrong choice here even though it's the more commonly-copy-pasted
      // "audio visualizer" snippet online.
      analyser.getByteTimeDomainData(data);

      canvasCtx.clearRect(0, 0, cssWidth, cssHeight);
      canvasCtx.lineWidth = lineWidth;
      canvasCtx.strokeStyle = color;
      canvasCtx.beginPath();

      const sliceWidth = cssWidth / data.length;
      let x = 0;
      for (let i = 0; i < data.length; i++) {
        const y = (data[i] / 255) * cssHeight;
        if (i === 0) canvasCtx.moveTo(x, y);
        else canvasCtx.lineTo(x, y);
        x += sliceWidth;
      }
      canvasCtx.stroke();
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      source.disconnect();
      analyser.disconnect();
      void audioContext.close();
      audioContextRef.current = null;
      analyserRef.current = null;
    };
  }, [stream, canvasRef, color, lineWidth]);

  // Exposed so a later feature (sending mic audio to the backend) can tap
  // raw PCM off this SAME AudioContext/AnalyserNode instead of opening a
  // second one - one mic stream, one audio graph, two consumers.
  return { audioContextRef, analyserRef };
}
