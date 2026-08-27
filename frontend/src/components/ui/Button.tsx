import { type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { clsx } from 'clsx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  variant?: 'primary' | 'secondary';
}

export function Button({ loading, variant = 'primary', disabled, className, children, ...props }: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        // No default width utility here on purpose: Tailwind gives a
        // caller-supplied `className` no specificity edge over these base
        // classes (both are single-class-selector utilities; whichever
        // Tailwind happens to emit later in the stylesheet wins, not
        // whichever comes later in the class list) - so a base `w-full`
        // can't be reliably overridden by passing `w-auto` here. Callers
        // set width explicitly instead (see LoginPage/SignupPage for
        // `w-full`, most others for `w-auto`).
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' &&
          'bg-teal-600 text-white hover:bg-teal-700 focus-visible:ring-teal-600',
        variant === 'secondary' &&
          'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-slate-400',
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
