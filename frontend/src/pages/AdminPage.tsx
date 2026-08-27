import { ShieldCheck } from 'lucide-react';

export function AdminPage() {
  return (
    <div className="min-h-svh bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <ShieldCheck className="size-4" />
          </span>
          <h1 className="text-xl font-semibold text-slate-900">Admin</h1>
        </div>
        <p className="mt-4 text-sm text-slate-500">Only users with the ADMIN role can see this page.</p>
      </div>
    </div>
  );
}
