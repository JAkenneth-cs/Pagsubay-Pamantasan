import { type ReactNode } from 'react';
import {
  BarChart3,
  ClipboardList,
  FileText,
  FileWarning,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useInstitution } from '../context/InstitutionContext';

export type RegistrarTab =
  | 'requests'
  | 'verification'
  | 'lacking'
  | 'analytics'
  | 'account';

interface RegistrarLayoutProps {
  activeTab: RegistrarTab;
  onTabChange: (tab: RegistrarTab) => void;
  userEmail: string;
  onSignOut: () => void;
  pendingVerificationCount?: number;
  delayedRequestCount?: number;
  submittedLackingCount?: number;
  children: ReactNode;
}

export function RegistrarLayout({
  activeTab,
  onTabChange,
  userEmail,
  onSignOut,
  pendingVerificationCount = 0,
  delayedRequestCount = 0,
  submittedLackingCount = 0,
  children,
}: RegistrarLayoutProps) {
  const { institution } = useInstitution();
  const initials = userEmail.slice(0, 2).toUpperCase();

  const navItems: {
    id: RegistrarTab;
    label: string;
    icon: typeof ClipboardList;
    badge?: number;
    badgeAttention?: boolean;
  }[] = [
    {
      id: 'requests',
      label: 'Document Requests',
      icon: ClipboardList,
      badge: delayedRequestCount > 0 ? delayedRequestCount : undefined,
      badgeAttention: true,
    },
    {
      id: 'verification',
      label: 'Student Verification',
      icon: ShieldCheck,
      badge: pendingVerificationCount > 0 ? pendingVerificationCount : undefined,
    },
    {
      id: 'lacking',
      label: 'Lacking Docs',
      icon: FileWarning,
      badge: submittedLackingCount > 0 ? submittedLackingCount : undefined,
    },
    {
      id: 'analytics',
      label: 'Analytics',
      icon: BarChart3,
    },
    {
      id: 'account',
      label: 'Account',
      icon: User,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C2024] flex flex-col">
      <header
        className="text-white border-b border-black/15 sticky top-0 z-20"
        style={{ backgroundColor: institution.primaryColor }}
      >
        <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {institution.logoUrl ? (
              <img
                src={institution.logoUrl}
                alt={institution.name}
                className="w-7 h-7 rounded-sm object-cover bg-white shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-sm bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
            )}
            <span className="font-semibold tracking-tight text-sm sm:text-base truncate">
              {institution.name}
            </span>
            <span className="hidden sm:inline text-white/30">|</span>
            <span className="hidden sm:inline text-white/80 text-xs shrink-0">
              Registrar Admin
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onTabChange('account')}
              className="px-2.5 py-1 rounded-sm bg-white/10 hover:bg-white/20 border border-white/15 inline-flex items-center gap-2 transition-colors"
            >
              <span className="w-5 h-5 rounded-sm bg-white/20 font-mono text-[11px] font-semibold flex items-center justify-center">
                {initials}
              </span>
              <span className="hidden md:inline font-mono text-xs text-white/90">
                {userEmail}
              </span>
              <span className="md:hidden text-xs font-medium text-white">Account</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-sm flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Mobile / tablet horizontal nav */}
        <nav
          aria-label="Registrar sections"
          className="lg:hidden bg-white text-[#1C2024] border-b border-[#DCD9D0] px-2 flex overflow-x-auto"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap flex items-center gap-2 border-b-2 transition-colors ${
                  isActive
                    ? 'border-[#1E3A5F] text-[#1E3A5F]'
                    : 'border-transparent text-[#555E68] hover:text-[#1C2024]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`font-mono text-xs px-1.5 py-0.5 rounded-sm ${
                      item.badgeAttention
                        ? 'bg-[#FDF6EE] text-[#C97A2B] border border-[#C97A2B]/35'
                        : 'bg-[#EEF3F8] text-[#1E3A5F]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="flex-1 flex">
        {/* Desktop left navigation */}
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#DCD9D0] py-4 px-3">
          <nav aria-label="Registrar sections" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`w-full px-3 py-2.5 text-sm font-medium rounded-sm flex items-center justify-between gap-2 border-l-[3px] transition-colors ${
                    isActive
                      ? 'border-l-[#1E3A5F] bg-[#EEF3F8] text-[#1E3A5F]'
                      : 'border-l-transparent text-[#4A525A] hover:bg-[#F7F6F3] hover:text-[#1C2024]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono text-xs px-1.5 py-0.5 rounded-sm ${
                        item.badgeAttention
                          ? 'bg-[#FDF6EE] text-[#C97A2B] border border-[#C97A2B]/35'
                          : 'bg-white text-[#1E3A5F] border border-[#DCD9D0]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => onTabChange('account')}
            className="mt-auto pt-4 border-t border-[#E8E6E0] px-2 text-left hover:bg-[#F7F6F3] rounded-sm py-2 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-sm bg-[#1E3A5F] text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#1C2024] truncate">
                  Registrar Staff
                </div>
                <div className="font-mono text-[11px] text-[#6B7280] truncate">
                  {userEmail}
                </div>
              </div>
            </div>
          </button>
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
