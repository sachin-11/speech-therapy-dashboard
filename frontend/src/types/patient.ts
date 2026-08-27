export interface Patient {
  id: string;
  name: string;
  dateOfBirth: string | null;
  phone: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  therapistId: string;
}
