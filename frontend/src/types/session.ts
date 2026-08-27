export type SessionStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'ENDED';

export interface SpeechSession {
  id: string;
  date: string;
  notes: string | null;
  transcript: string | null;
  status: SessionStatus;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  patientId: string;
}
