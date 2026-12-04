import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { ALLOWED_EMAIL_DOMAIN } from '../lib/constants';
interface PortalSelectorProps {
  onNavigate: (route: string) => void;
}

export function PortalSelector({ onNavigate }: PortalSelectorProps) {
  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C2024] flex flex-col">
      <header className="bg-[#1E3A5F] text-white border-b border-[#142942]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-sm bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <div className="font-semibold tracking-tight text-base leading-tight">
                DocTrack
              </div>
              <div className="text-xs text-white/70 leading-tight">
                Office of the University Registrar
              </div>
            </div>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded-sm bg-white/10 border border-white/15 text-white/90">
            {ALLOWED_EMAIL_DOMAIN}
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-start sm:items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-4xl space-y-8">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#1C2024] tracking-tight">
              Academic Document Request &amp; Registrar Portal
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#555E68] leading-relaxed">
              Submit official academic record requests, monitor processing stages in real
              time, and verify student credentials against the official university roster.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Student Portal Entry */}
            <div className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#1E3A5F] rounded-sm flex flex-col justify-between">
              <div className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-sm bg-[#EEF3F8] border border-[#1E3A5F]/15 text-[#1E3A5F] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-[#1C2024]">
                        Student Portal
                      </h2>
                      <p className="font-mono text-xs text-[#6B7280]">/student</p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#555E68] leading-relaxed">
                  For enrolled students and alumni with an institutional{' '}
                  <span className="font-mono text-[#1C2024]">{ALLOWED_EMAIL_DOMAIN}</span>{' '}
                  account.
                </p>

                <ul className="space-y-2 pt-1 text-xs text-[#3C444D]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6E4E] shrink-0" aria-hidden="true" />
                    <span>Request TOR, COR, Diploma, and Certifications online</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6E4E] shrink-0" aria-hidden="true" />
                    <span>Track 4-stage processing progress live without refreshing</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6E4E] shrink-0" aria-hidden="true" />
                    <span>View estimated turnaround and pickup instructions</span>
                  </li>
                </ul>
              </div>

              <div className="px-6 py-4 bg-[#FAF9F7] border-t border-[#E6E4DD]">
                <button
                  type="button"
                  onClick={() => onNavigate('/student')}
                  className="w-full py-2.5 px-4 bg-[#1E3A5F] hover:bg-[#162C49] text-white text-sm font-medium rounded-md inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Continue to Student Portal</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Registrar Administration Entry */}
            <div className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#2F6E4E] rounded-sm flex flex-col justify-between">
              <div className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-sm bg-[#EEF5F1] border border-[#2F6E4E]/20 text-[#2F6E4E] flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-[#1C2024]">
                        Registrar Administration
                      </h2>
                      <p className="font-mono text-xs text-[#6B7280]">/registrar</p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#555E68] leading-relaxed">
                  For authorized Office of the University Registrar staff managing
                  verification and document release queues.
                </p>

                <ul className="space-y-2 pt-1 text-xs text-[#3C444D]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                    <span>Cross-check student registrations against official CSV rosters</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                    <span>Update request statuses, add notes, and monitor 24h+ delays</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                    <span>Review turnaround analytics and weekly operational insights</span>
                  </li>
                </ul>
              </div>

              <div className="px-6 py-4 bg-[#FAF9F7] border-t border-[#E6E4DD]">
                <button
                  type="button"
                  onClick={() => onNavigate('/registrar')}
                  className="w-full py-2.5 px-4 bg-white hover:bg-[#EEF3F8] text-[#1E3A5F] border border-[#1E3A5F] text-sm font-medium rounded-md inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Sign in to Registrar Admin</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Grounded institutional office hours bar */}
          <div className="bg-white border border-[#E2E0DA] rounded-sm px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#555E68]">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1E3A5F] shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-medium text-[#1C2024]">Registrar Windows 1–4:</strong>{' '}
                Mon–Fri, 8:00 AM – 5:00 PM · Sat, 8:00 AM – 12:00 PM (pickup only)
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#6B7280]">
              Ground Floor, Administration Bldg.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
