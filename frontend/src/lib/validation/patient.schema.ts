import { z } from 'zod';

export const createPatientSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  dateOfBirth: z.string().optional(),
  phone: z
    .string()
    .optional()
    .refine((value) => !value || /^\+[1-9]\d{7,14}$/.test(value), {
      message: 'Use E.164 format, e.g. +14155552671',
    }),
});

export type CreatePatientFormValues = z.infer<typeof createPatientSchema>;
