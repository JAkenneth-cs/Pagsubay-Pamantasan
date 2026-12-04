import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Mail,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SEED_INSTITUTIONS } from '../data/seedInstitutions';
import { useInstitution } from '../context/InstitutionContext';
import type { InstitutionConfig } from '../types';

interface RegistrarAccountViewProps {
  userEmail: string;
  onNavigate?: (path: string) => void;
  onSignOut: () => void;
}

export function RegistrarAccountView({
  userEmail,
  onNavigate,
  onSignOut,
}: RegistrarAccountViewProps) {
  const { institution } = useInstitution();
  const backendUrl = (import.meta.env.VITE_BACKEND_URL ?? '').trim();
  const initials = userEmail.slice(0, 2).toUpperCase();

  const [schoolInput, setSchoolInput] = useState(institution.name);
  const [institutionsList, setInstitutionsList] = useState<InstitutionConfig[]>(() =>
    Object.values(SEED_INSTITUTIONS)
  );

  useEffect(() => {
    setSchoolInput(institution.name);
  }, [institution.name]);

  function handleSwitchByName() {
    const clean = schoolInput.trim();
    if (!clean || !onNavigate) return;
    const match = institutionsList.find(
      (i) =>
        i.name.toLowerCase() === clean.toLowerCase() ||
        i.slug.toLowerCase() === clean.toLowerCase()
    );
    const slug =
      match?.slug ||
      clean
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 60);
    if (slug.length >= 2) {
      onNavigate(`/${slug}/admin`);
    }
  }

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'institutions'),
      (snap) => {
        const map = new Map<string, InstitutionConfig>();
        Object.values(SEED_INSTITUTIONS).forEach((inst) => map.set(inst.slug, inst));
        snap.docs.forEach((d) => {
          const data = d.data();
          map.set(d.id, {
            id: d.id,
            name: String(data.name ?? d.id),
            slug: String(data.slug ?? d.id),
            emailDomain: String(data.emailDomain ?? 'uspf.edu.ph'),
            logoUrl: data.logoUrl ? String(data.logoUrl) : undefined,
            primaryColor: String(data.primaryColor ?? '#1E3A5F'),
            documentTypes: Array.isArray(data.documentTypes)
              ? data.documentTypes.map((t) => String(t))
              : [],
          });
        });
        setInstitutionsList(Array.from(map.values()));
      },
      () => {
        // Keep defaults
      }
    );
    return () => unsub();
  }, []);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1C2024] tracking-tight">
          Registrar Account
        </h1>
        <p className="mt-1 text-sm text-[#555E68]">
          Active staff session, linked institution workspace, and connected service status.
        </p>
      </div>

      {/* Staff Profile Card */}
      <section className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#1E3A5F] rounded-sm overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E6E0]">
          <div className="flex items-center gap-3.5">
            <div
              className="w-12 h-12 rounded-sm text-white font-mono text-sm font-semibold flex items-center justify-center shrink-0"
              style={{ backgroundColor: institution.primaryColor }}
            >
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
          <div className="sm:col-span-2 pb-4 border-b border-[#E8E6E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#1E3A5F]" aria-hidden="true" />
                Linked Institution Workspace
              </dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#1C2024]">
                  {institution.name}
                </span>
                <span className="font-mono text-xs px-2 py-0.5 rounded-sm bg-[#EEF3F8] text-[#1E3A5F]">
                  /{institution.slug}
                </span>
              </dd>
            </div>

            {onNavigate && (
              <div className="shrink-0">
                <label
                  htmlFor="switch-inst"
                  className="block text-[11px] text-[#555E68] mb-1"
                >
                  Type school name to switch
                </label>
                <datalist id="registrar-school-suggestions">
                  {institutionsList.map((inst) => (
                    <option key={inst.slug} value={inst.name} />
                  ))}
                </datalist>
                <div className="flex items-center gap-1.5">
                  <input
                    id="switch-inst"
                    type="text"
                    list="registrar-school-suggestions"
                    value={schoolInput}
                    onChange={(e) => setSchoolInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSwitchByName();
                      }
                    }}
                    placeholder="Type school name..."
                    className="w-44 px-2.5 py-1.5 text-xs bg-[#FAF9F7] border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
                  />
                  <button
                    type="button"
                    onClick={handleSwitchByName}
                    className="px-2.5 py-1.5 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-sm"
                  >
                    Switch
                  </button>
                </div>
              </div>
            )}
          </div>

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
              Institution email domain
            </dt>
            <dd className="mt-1 font-mono text-[#1C2024]">@{institution.emailDomain}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6E4E]" aria-hidden="true" />
              Firestore Real-Time Sync
            </dt>
            <dd className="mt-1 text-xs font-medium text-[#2F6E4E]">
              Connected (scoped to {institution.slug})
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
          <h2 className="text-sm font-semibold text-[#1C2024]">
            Student Portal ({institution.name})
          </h2>
          <p className="text-xs text-[#555E68] mt-0.5">
            Open the matching student-facing portal for <span className="font-mono">/{institution.slug}</span>.
          </p>
        </div>
        <a
          href={`https://pagsubay-pamantasan.web.app/${institution.slug}/login`}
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
