import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../store/auth.store';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:3000';

export type SocketStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'error';

export interface FinalTranscriptSegment {
  text: string;
  receivedAt: number;
}

interface TranscriptPayload {
  text: string;
  isFinal: boolean;
}

/** The session's own lifecycle, distinct from the socket connection's status above. */
export type SessionPhase = 'waiting' | 'live' | 'ended';

interface UseSessionSocketResult {
  status: SocketStatus;
  /** 'waiting' until session:started arrives - e.g. before a Twilio call is picked up. */
  sessionPhase: SessionPhase;
  /** Finalized transcript lines, in order. */
  finalSegments: FinalTranscriptSegment[];
  /** The current in-progress (not-yet-final) line, or '' if none. Replace, don't append. */
  interimText: string;
  error: string | null;
  sendAudioChunk: (chunk: string, seq?: number) => void;
  endSession: () => void;
}

interface UseSessionSocketOptions {
  /**
   * 'active' (default) emits session:start on connect - the browser IS the
   * audio source (mic capture), so connecting also starts the session.
   * 'passive' emits session:join instead - used for a phone-call session,
   * where the browser is only watching; emitting session:start there would
   * mark the session live the instant the page loads, before the patient
   * has even picked up the phone.
   */
  role?: 'active' | 'passive';
}

/**
 * Owns the single Socket.io connection for a live session: joins it,
 * accumulates transcript output, and reconnects with exponential backoff if
 * the connection drops.
 */
export function useSessionSocket(sessionId: string | null, options: UseSessionSocketOptions = {}): UseSessionSocketResult {
  const { role = 'active' } = options;
  const [status, setStatus] = useState<SocketStatus>('idle');
  const [sessionPhase, setSessionPhase] = useState<SessionPhase>('waiting');
  const [finalSegments, setFinalSegments] = useState<FinalTranscriptSegment[]>([]);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setStatus('idle');
      return;
    }

    setStatus('connecting');
    setSessionPhase('waiting');
    setError(null);
    setFinalSegments([]);
    setInterimText('');

    const socket = io(`${SOCKET_URL}/sessions`, {
      // A function, not a plain object: socket.io calls this fresh on the
      // initial connect AND on every reconnection attempt. Access tokens
      // expire in 15 minutes (see backend JWT config) - a session that
      // outlives that and then drops its connection needs the reconnect to
      // carry a CURRENT token, not the stale one it originally connected
      // with, or every reconnect after the 15-minute mark would fail auth.
      auth: (cb) => cb({ token: useAuthStore.getState().accessToken }),
      reconnection: true,
      reconnectionAttempts: Infinity,
      // Backoff: 1s, 2s, 4s, 8s, ... capped at 30s, each jittered by up to
      // 50% (randomizationFactor) so a server restart doesn't get hit by
      // every disconnected client retrying in lockstep at the same instant.
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      randomizationFactor: 0.5,
    });
    socketRef.current = socket;

    // Fires on the initial connect AND after every successful reconnect -
    // re-emitting session:start each time is what actually rejoins the
    // Socket.io room server-side (a new underlying connection means the old
    // room membership is gone). SessionsService.start() on the backend is
    // idempotent for exactly this: a session already IN_PROGRESS just
    // returns as-is instead of erroring on the repeat call.
    socket.on('connect', () => {
      setStatus('connected');
      setError(null);
      socket.emit(role === 'active' ? 'session:start' : 'session:join', { sessionId });
    });

    socket.io.on('reconnect_attempt', () => setStatus('reconnecting'));

    socket.on('disconnect', (reason) => {
      // 'io server disconnect' means the SERVER kicked us (e.g. auth
      // rejected the token) - socket.io won't auto-retry that on its own.
      // Any other reason (transport drop, network blip) it retries per the
      // backoff settings above.
      setStatus(reason === 'io server disconnect' ? 'disconnected' : 'reconnecting');
    });

    socket.on('connect_error', (err) => {
      setStatus('error');
      setError(err.message);
    });

    socket.on('session:error', (payload: { message: string }) => {
      setError(payload.message);
    });

    // Deepgram (see backend TranscriptionService) streams interim results
    // that keep revising as the utterance continues ("hello" -> "hello how"
    // -> "hello how are you") before a final one lands. Appending every one
    // of those to the transcript would flood it with near-duplicate
    // fragments - only isFinal segments get pushed to the permanent list;
    // interim text just replaces itself until it resolves.
    socket.on('session:transcript', (payload: TranscriptPayload) => {
      if (payload.isFinal) {
        setFinalSegments((prev) => [...prev, { text: payload.text, receivedAt: Date.now() }]);
        setInterimText('');
      } else {
        setInterimText(payload.text);
      }
    });

    // Fires once the session actually goes IN_PROGRESS. For a browser mic
    // session that's essentially immediate (SessionControls emits
    // session:start on its own); for a Twilio call it's the real "the
    // patient picked up and audio has started" signal, which can be
    // several seconds after the call was placed.
    socket.on('session:started', () => setSessionPhase('live'));

    socket.on('session:ended', () => {
      setSessionPhase('ended');
      setInterimText('');
    });

    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, [sessionId, role]);

  const sendAudioChunk = useCallback(
    (chunk: string, seq?: number) => {
      // Deliberately dropped (not queued) while disconnected: Socket.io
      // would otherwise buffer emits and flush them all on reconnect, which
      // for live audio means a burst of stale chunks arriving at once -
      // worse for transcription than just losing that window of audio.
      if (!sessionId || !socketRef.current?.connected) return;
      socketRef.current.emit('session:audio-chunk', { sessionId, chunk, seq });
    },
    [sessionId],
  );

  const endSession = useCallback(() => {
    if (!sessionId || !socketRef.current?.connected) return;
    socketRef.current.emit('session:end', { sessionId });
  }, [sessionId]);

  return { status, sessionPhase, finalSegments, interimText, error, sendAudioChunk, endSession };
}
