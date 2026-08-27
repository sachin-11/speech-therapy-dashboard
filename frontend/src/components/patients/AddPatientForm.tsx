import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { createPatientSchema, type CreatePatientFormValues } from '../../lib/validation/patient.schema';
import { Button } from '../ui/Button';
import { TextField } from '../ui/TextField';
import type { Patient } from '../../types/patient';

interface AddPatientFormProps {
  onAdded: (patient: Patient) => void;
  onCancel: () => void;
}

export function AddPatientForm({ onAdded, onCancel }: AddPatientFormProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreatePatientFormValues>({ resolver: zodResolver(createPatientSchema) });

  const onSubmit = async (values: CreatePatientFormValues) => {
    setSubmitError(null);
    try {
      const { data } = await api.post<Patient>('/patients', {
        name: values.name,
        dateOfBirth: values.dateOfBirth || undefined,
        phone: values.phone || undefined,
      });
      onAdded(data);
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Could not add patient'));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="mt-4 flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="min-w-[180px] flex-1">
        <TextField label="Name" placeholder="Patient name" error={errors.name?.message} {...register('name')} />
      </div>
      <div className="w-44">
        <TextField label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register('dateOfBirth')} />
      </div>
      <div className="w-52">
        <TextField
          label="Phone (for calls)"
          type="tel"
          placeholder="+14155552671"
          error={errors.phone?.message}
          {...register('phone')}
        />
      </div>
      <div className="flex items-end gap-2 pt-5">
        <Button type="submit" loading={isSubmitting} className="w-auto">
          Add
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} className="w-auto">
          Cancel
        </Button>
      </div>

      {submitError && (
        <div className="flex w-full items-center gap-2 text-sm text-red-600">
          <AlertCircle className="size-4 shrink-0" />
          {submitError}
        </div>
      )}
    </form>
  );
}
