import { AudioLines, ChartNoAxesCombined, ClipboardCheck, Users } from 'lucide-react';

const FEATURES = [
  { icon: Users, text: 'Manage every patient in one place' },
  { icon: ClipboardCheck, text: 'Plan and track therapy sessions' },
  { icon: ChartNoAxesCombined, text: 'See progress at a glance' },
];

export function BrandPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-teal-700 lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-12">
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, white 0, transparent 35%), radial-gradient(circle at 80% 70%, white 0, transparent 40%)',
        }}
        aria-hidden
      />

      <div className="relative flex items-center gap-2 text-white">
        <span className="flex size-9 items-center justify-center rounded-lg bg-white/15">
          <AudioLines className="size-5" />
        </span>
        <span className="text-lg font-semibold">SpeechPath</span>
      </div>

      <div className="relative">
        <h2 className="text-3xl font-semibold leading-tight text-white">
          Every session,
          <br />
          measurable progress.
        </h2>
        <p className="mt-3 max-w-sm text-teal-50/90">
          The dashboard built for speech therapists to run their practice and see how patients are doing.
        </p>

        <ul className="mt-8 space-y-4">
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-teal-50">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/15">
                <Icon className="size-4" />
              </span>
              <span className="text-sm">{text}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-xs text-teal-100/70">© {new Date().getFullYear()} SpeechPath</p>
    </div>
  );
}
