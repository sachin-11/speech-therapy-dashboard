import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../components/ui/Button';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600">
        <ShieldAlert className="size-7" />
      </span>
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Access denied</h1>
        <p className="mt-1 text-sm text-slate-500">You don't have permission to view this page.</p>
      </div>
      <Link to="/" className="w-auto">
        <Button variant="secondary" className="w-auto px-6">
          Back to dashboard
        </Button>
      </Link>
    </div>
  );
}
