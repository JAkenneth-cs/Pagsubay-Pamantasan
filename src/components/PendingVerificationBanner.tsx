import { Clock, ShieldCheck } from 'lucide-react';
import type { StudentProfile } from '../types';

interface PendingVerificationBannerProps {
  profile: StudentProfile;
  emailVerified?: boolean;
}

export function PendingVerificationBanner({ profile }: PendingVerificationBannerProps) {
  return (
    <section
      aria-labelledby="verification-heading"
      className="bg-white border border-[#DCD9D0] rounded-md overflow-hidden"
    >
      <div className="bg-[#FDF6EE] border-b border-[#C97A2B]/30 px-5 py-4 flex items-start gap-3">
        <ShieldCheck
          className="w-5 h-5 text-[#C97A2B] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h1 id="verification-heading" className="text-base font-semibold text-[#1C2024]">
            Account pending registrar verification
          </h1>
          <p className="mt-1 text-sm text-[#555E68] leading-relaxed">
            You cannot submit document requests yet. The Office of the University Registrar
            must confirm your Student ID and program against the official enrollment roster
            before enabling requests on this account.
          </p>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs text-[#555E68]">
          <Clock className="w-4 h-4 text-[#6B7280] shrink-0" aria-hidden="true" />
          <span>
            This page updates automatically as soon as your account is verified. If your
            details below are incorrect, contact Registrar Window 1 with your university ID.
          </span>
        </div>

        <dl className="pt-4 border-t border-[#E2E0DA] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-[#555E68]">Full name</dt>
            <dd className="mt-0.5 font-medium text-[#1C2024]">{profile.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68]">Student ID number</dt>
            <dd className="mt-0.5 font-mono text-[#1C2024]">{profile.studentId}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68]">Course / Program</dt>
            <dd className="mt-0.5 text-[#1C2024]">{profile.course}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68]">Year level</dt>
            <dd className="mt-0.5 text-[#1C2024]">{profile.yearLevel}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[#555E68]">Email address</dt>
            <dd className="mt-0.5 font-mono text-[#1C2024]">{profile.email}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
