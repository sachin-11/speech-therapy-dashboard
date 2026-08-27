import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';

const DEBOUNCE_MS = 500;

type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

interface LiveNotesEditorProps {
  sessionId: string;
  initialNotes?: string;
}

export function LiveNotesEditor({ sessionId, initialNotes = '' }: LiveNotesEditorProps) {
  const [text, setText] = useState(initialNotes);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  // Optimistic UI: `text` updates on every keystroke immediately, with no
  // wait on the network. The debounce only delays the SAVE REQUEST, never
  // what the therapist sees themselves typing.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTextRef = useRef(text);
  const sessionIdRef = useRef(sessionId);
  latestTextRef.current = text;
  sessionIdRef.current = sessionId;

  const save = async (value: string) => {
    setStatus('saving');
    try {
      await api.patch(`/sessions/${sessionIdRef.current}/notes`, { notes: value });
      // Only claim "saved" if nothing newer has been typed while this
      // request was in flight - otherwise a slow response for an old value
      // could stomp the "pending" indicator for an edit that hasn't
      // actually been persisted yet.
      if (latestTextRef.current === value) {
        setStatus('saved');
        setError(null);
      }
    } catch (err) {
      if (latestTextRef.current === value) {
        setStatus('error');
        setError(getErrorMessage(err, 'Could not save notes'));
      }
    }
  };

  const handleChange = (value: string) => {
    setText(value);
    setStatus('pending');

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void save(value);
    }, DEBOUNCE_MS);
  };

  // Flush on unmount: if the therapist ends the session or navigates away
  // within the 500ms debounce window, just clearing the timer would
  // silently drop their last few keystrokes instead of saving them.
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        void save(latestTextRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div data-testid="notes-editor" className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2.5">
        <h2 className="text-sm font-semibold text-slate-900">Session Notes</h2>
        <SaveStatusIndicator status={status} />
      </div>

      <textarea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Notes for this session…"
        className="flex-1 resize-none p-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
      />

      {status === 'error' && error && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="size-3.5 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => void save(latestTextRef.current)} className="font-medium underline">
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

function SaveStatusIndicator({ status }: { status: SaveStatus }) {
  if (status === 'saving') {
    return (
      <span data-testid="save-status" data-status={status} className="flex items-center gap-1.5 text-xs text-slate-500">
        <Loader2 className="size-3.5 animate-spin" />
        Saving…
      </span>
    );
  }
  if (status === 'saved') {
    return (
      <span data-testid="save-status" data-status={status} className="flex items-center gap-1.5 text-xs text-teal-700">
        <Check className="size-3.5" />
        Saved
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span data-testid="save-status" data-status={status} className="flex items-center gap-1.5 text-xs text-red-600">
        <AlertCircle className="size-3.5" />
        Save failed
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span data-testid="save-status" data-status={status} className="text-xs text-slate-400">
        Unsaved changes
      </span>
    );
  }
  return null;
}
