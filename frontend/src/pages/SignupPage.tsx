import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, AudioLines, Lock, Mail, User } from 'lucide-react';
import { useAuthStore } from '../store/auth.store';
import { signupSchema, type SignupFormValues } from '../lib/validation/auth.schema';
import { getErrorMessage } from '../lib/errors';
import { BrandPanel } from '../components/BrandPanel';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';

export function SignupPage() {
  const signup = useAuthStore((state) => state.signup);
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({ resolver: zodResolver(signupSchema) });

  const onSubmit = async (values: SignupFormValues) => {
    setSubmitError(null);
    try {
      await signup(values);
      navigate('/', { replace: true });
    } catch (error) {
      setSubmitError(getErrorMessage(error, 'Could not create account'));
    }
  };

  return (
    <div className="flex min-h-svh bg-white">
      <BrandPanel />

      <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-12 lg:w-1/2 lg:px-20">
        <div className="mx-auto w-full max-w-sm">
          <span className="mb-8 flex size-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 lg:hidden">
            <AudioLines className="size-5" />
          </span>

          <h1 className="text-2xl font-semibold text-slate-900">Create your account</h1>
          <p className="mt-1.5 text-sm text-slate-500">Start managing your practice in minutes.</p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
            <TextField
              label="Name"
              type="text"
              autoComplete="name"
              icon={<User className="size-4" />}
              placeholder="Jane Doe"
              error={errors.name?.message}
              {...register('name')}
            />

            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              icon={<Mail className="size-4" />}
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <TextField
              label="Password"
              type="password"
              autoComplete="new-password"
              icon={<Lock className="size-4" />}
              placeholder="At least 8 characters"
              error={errors.password?.message}
              {...register('password')}
            />

            {submitError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <Button type="submit" loading={isSubmitting} className="w-full">
              {isSubmitting ? 'Creating account…' : 'Sign up'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-teal-700 hover:text-teal-800">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
