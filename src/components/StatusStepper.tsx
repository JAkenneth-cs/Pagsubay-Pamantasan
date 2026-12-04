import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  PackageCheck,
} from 'lucide-react';
import { REQUEST_STATUSES } from '../lib/constants';
import type { RequestStatus } from '../types';

interface StatusStepperProps {
  status: RequestStatus;
  delayed?: boolean;
}

const STAGE_META: Record<
  RequestStatus,
  {
    shortLabel: string;
    subtitle: string;
    icon: typeof Clock;
    activeTextClass: string;
    activeCircleClass: string;
    activeRingClass: string;
  }
> = {
  Pending: {
    shortLabel: 'Pending',
    subtitle: 'Queued',
    icon: Clock,
    activeTextClass: 'text-[#4B5563]',
    activeCircleClass: 'bg-[#6B7280] text-white border-[#6B7280]',
    activeRingClass: 'ring-4 ring-[#6B7280]/15',
  },
  Processing: {
    shortLabel: 'Processing',
    subtitle: 'In review',
    icon: FileText,
    activeTextClass: 'text-[#1E3A5F]',
    activeCircleClass: 'bg-[#1E3A5F] text-white border-[#1E3A5F]',
    activeRingClass: 'ring-4 ring-[#1E3A5F]/15',
  },
  'Ready for Pickup': {
    shortLabel: 'Ready for Pickup',
    subtitle: 'Windows 1–4',
    icon: CheckCircle2,
    activeTextClass: 'text-[#2F6E4E]',
    activeCircleClass: 'bg-[#2F6E4E] text-white border-[#2F6E4E]',
    activeRingClass: 'ring-4 ring-[#2F6E4E]/15',
  },
  Released: {
    shortLabel: 'Released',
    subtitle: 'Completed',
    icon: PackageCheck,
    activeTextClass: 'text-[#2F6E4E]',
    activeCircleClass: 'bg-[#2F6E4E] text-white border-[#2F6E4E]',
    activeRingClass: 'ring-4 ring-[#2F6E4E]/15',
  },
};

export function StatusStepper({ status, delayed = false }: StatusStepperProps) {
  const currentIndex = REQUEST_STATUSES.indexOf(status);
  const showDelayed = delayed && status !== 'Released';

  return (
    <div className="space-y-4" aria-label={`Request status: ${status}`}>
      {showDelayed && (
        <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-sm bg-[#FDF6EE] border border-[#C97A2B]/35 border-l-[3px] border-l-[#C97A2B] text-xs text-[#7C4712]">
          <AlertTriangle
            className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            <strong className="font-semibold">Attention needed:</strong> This request has
            remained in <span className="font-medium">{status}</span> for more than 24 hours.
          </span>
        </div>
      )}

      {/* Horizontal stepper (sm and up) */}
      <ol className="hidden sm:grid sm:grid-cols-4 items-start relative pt-1">
        {REQUEST_STATUSES.map((stage, idx) => {
          const meta = STAGE_META[stage];
          const Icon = meta.icon;
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const isDelayedCurrent = isCurrent && showDelayed;

          const circleClass = isDelayedCurrent
            ? 'bg-[#C97A2B] text-white border-[#C97A2B] ring-4 ring-[#C97A2B]/20'
            : isCurrent
              ? `${meta.activeCircleClass} ${meta.activeRingClass}`
              : isCompleted
                ? 'bg-[#2F6E4E] text-white border-[#2F6E4E]'
                : 'bg-white text-[#8C949E] border-[#D3D0C8]';

          const labelClass = isDelayedCurrent
            ? 'text-[#9A5B1A] font-semibold'
            : isCurrent
              ? `${meta.activeTextClass} font-semibold`
              : isCompleted
                ? 'text-[#1C2024] font-medium'
                : 'text-[#6B7280]';

          const lineCompleted = idx < currentIndex;

          return (
            <li
              key={stage}
              aria-current={isCurrent ? 'step' : undefined}
              className="relative flex flex-col items-center text-center px-1.5"
            >
              {idx < REQUEST_STATUSES.length - 1 && (
                <div
                  aria-hidden="true"
                  className="absolute top-[18px] left-1/2 w-full h-[2.5px] bg-[#E2E0DA] -z-0"
                >
                  <div
                    className={`h-full transition-all duration-300 ease-out ${
                      lineCompleted
                        ? showDelayed && idx === currentIndex - 1
                          ? 'w-full bg-[#C97A2B]'
                          : 'w-full bg-[#2F6E4E]'
                        : 'w-0'
                    }`}
                  />
                </div>
              )}

              <div
                className={`relative z-10 w-9 h-9 rounded-full border-2 flex items-center justify-center transition-all duration-300 ${circleClass}`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>

              <span className={`mt-2.5 text-xs leading-tight ${labelClass}`}>
                {meta.shortLabel}
              </span>
              <span className="mt-0.5 text-[11px] text-[#6B7280]">
                {meta.subtitle}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Vertical stepper (narrow mobile screens < sm) */}
      <ol className="sm:hidden space-y-0">
        {REQUEST_STATUSES.map((stage, idx) => {
          const meta = STAGE_META[stage];
          const Icon = meta.icon;
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const isDelayedCurrent = isCurrent && showDelayed;
          const isLast = idx === REQUEST_STATUSES.length - 1;

          const circleClass = isDelayedCurrent
            ? 'bg-[#C97A2B] text-white border-[#C97A2B] ring-4 ring-[#C97A2B]/20'
            : isCurrent
              ? `${meta.activeCircleClass} ${meta.activeRingClass}`
              : isCompleted
                ? 'bg-[#2F6E4E] text-white border-[#2F6E4E]'
                : 'bg-white text-[#8C949E] border-[#D3D0C8]';

          const labelClass = isDelayedCurrent
            ? 'text-[#9A5B1A] font-semibold'
            : isCurrent
              ? `${meta.activeTextClass} font-semibold`
              : isCompleted
                ? 'text-[#1C2024] font-medium'
                : 'text-[#6B7280]';

          return (
            <li
              key={stage}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-start gap-3"
            >
              <div className="flex flex-col items-center">
                <div
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-300 ${circleClass}`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                {!isLast && (
                  <div className="w-[2.5px] h-6 bg-[#E2E0DA] overflow-hidden">
                    <div
                      className={`w-full transition-all duration-300 ease-out ${
                        idx < currentIndex ? 'h-full bg-[#2F6E4E]' : 'h-0'
                      }`}
                    />
                  </div>
                )}
              </div>
              <div className="pt-0.5 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className={`text-xs ${labelClass}`}>{meta.shortLabel}</span>
                  {isCurrent && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-sm bg-[#EEF3F8] text-[#1E3A5F]">
                      Current
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#6B7280]">{meta.subtitle}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
