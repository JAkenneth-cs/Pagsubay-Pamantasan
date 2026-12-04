import {
  CheckCircle2,
  ExternalLink,
  LogOut,
  Mail,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';
import { ALLOWED_EMAIL_DOMAIN } from '../lib/constants';

interface RegistrarAccountViewProps {
  userEmail: string;
  onSignOut: () => void;
}

export function RegistrarAccountView({
  userEmail,
  onSignOut,
}: RegistrarAccountViewProps) {
  const backendUrl = (import.meta.env.VITE_BACKEND_URL ?? '').trim();
  const initials = userEmail.slice(0, 2).toUpperCase();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1C2024] tracking-tight">
          Registrar Account
        </h1>
        <p className="mt-1 text-sm text-[#555E68]">
          Active staff session, institutional permissions, and connected service status.
        </p>
      </div>

      {/* Staff Profile Card */}
      <section className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#1E3A5F] rounded-sm overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E6E0]">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-sm bg-[#1E3A5F] text-white font-mono text-sm font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#1C2024]">
                  Registrar Staff
                </h2>
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-sm bg-[#EEF5F1] text-[#2F6E4E]">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Authorized Admin
                </span>
              </div>
              <p className="font-mono text-xs text-[#555E68] mt-0.5">{userEmail}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="self-start sm:self-auto px-3.5 py-2 text-xs font-medium bg-white hover:bg-[#FDF6EE] text-[#1C2024] border border-[#C9C6BE] hover:border-[#C97A2B] rounded-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>

        <dl className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
              Role
            </dt>
            <dd className="mt-1 font-medium text-[#1C2024]">
              Office of the University Registrar
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
              Institutional domain
            </dt>
            <dd className="mt-1 font-mono text-[#1C2024]">{ALLOWED_EMAIL_DOMAIN}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6E4E]" aria-hidden="true" />
              Firestore Real-Time Sync
            </dt>
            <dd className="mt-1 text-xs font-medium text-[#2F6E4E]">
              Connected (live requests, roster, analytics)
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
              Email &amp; Fraud Backend
            </dt>
            <dd className="mt-1 text-xs text-[#555E68]">
              {backendUrl ? (
                <span className="font-mono text-[#2F6E4E] break-all">{backendUrl}</span>
              ) : (
                <span>Not configured (set VITE_BACKEND_URL after Render deploy)</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* Portal Links */}
      <section className="bg-white border border-[#DCD9D0] rounded-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#1C2024]">Student Portal Site</h2>
          <p className="text-xs text-[#555E68] mt-0.5">
            Open the standalone student-facing DocTrack portal in a new tab.
          </p>
        </div>
        <a
          href="https://pagsubay-pamantasan.web.app"
          target="_blank"
          rel="noreferrer"
          className="self-start sm:self-auto px-3.5 py-2 text-xs font-medium bg-[#EEF3F8] hover:bg-[#DCE7F2] text-[#1E3A5F] rounded-sm inline-flex items-center gap-1.5 transition-colors"
        >
          <span>Open Student Web</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </section>
    </div>
  );
}
