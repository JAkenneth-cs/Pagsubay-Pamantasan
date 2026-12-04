import { useEffect, useState } from 'react';
import { AlertTriangle, FileText, LogOut } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { InstitutionProvider, useInstitution } from './context/InstitutionContext';
import { AuthScreen } from './components/AuthScreen';
import { InstitutionOnboarding } from './components/InstitutionOnboarding';
import { PortalSelector } from './components/PortalSelector';
import { RegistrarAccountView } from './components/RegistrarAccountView';
import { RegistrarAnalyticsView } from './components/RegistrarAnalyticsView';
import { RegistrarLackingDocsView } from './components/RegistrarLackingDocsView';
import { RegistrarLayout, type RegistrarTab } from './components/RegistrarLayout';
import { RegistrarRequestsView } from './components/RegistrarRequestsView';
import { RegistrarVerificationView } from './components/RegistrarVerificationView';
import { StudentPortal } from './components/StudentPortal';
import { useAppRoute } from './lib/router';

const APP_PORTAL = (import.meta.env.VITE_APP_PORTAL ?? 'both') as
  | 'student'
  | 'registrar'
  | 'both';

const STUDENT_SITE_URL = 'https://pagsubay-pamantasan.web.app';
const REGISTRAR_SITE_URL = 'https://pagsubay-pamantasan-registrar.web.app';

function RegistrarApp({
  userEmail,
  institutionId,
  onNavigate,
  onSignOut,
}: {
  userEmail: string;
  institutionId: string;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
}) {
  const [activeTab, setActiveTab] = useState<RegistrarTab>('requests');
  const [pendingVerificationCount, setPendingVerificationCount] = useState(0);
  const [delayedRequestCount, setDelayedRequestCount] = useState(0);
  const [submittedLackingCount, setSubmittedLackingCount] = useState(0);

  return (
    <RegistrarLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      userEmail={userEmail}
      onSignOut={onSignOut}
      pendingVerificationCount={pendingVerificationCount}
      delayedRequestCount={delayedRequestCount}
      submittedLackingCount={submittedLackingCount}
    >
      {activeTab === 'requests' && (
        <RegistrarRequestsView
          registrarEmail={userEmail}
          institutionId={institutionId}
          onDelayedCountChange={setDelayedRequestCount}
        />
      )}
      {activeTab === 'verification' && (
        <RegistrarVerificationView
          institutionId={institutionId}
          onPendingCountChange={setPendingVerificationCount}
        />
      )}
      {activeTab === 'lacking' && (
        <RegistrarLackingDocsView
          registrarEmail={userEmail}
          institutionId={institutionId}
          onPendingLackingCountChange={setSubmittedLackingCount}
        />
      )}
      {activeTab === 'analytics' && (
        <RegistrarAnalyticsView institutionId={institutionId} />
      )}
      {activeTab === 'account' && (
        <RegistrarAccountView
          userEmail={userEmail}
          onNavigate={onNavigate}
          onSignOut={onSignOut}
        />
      )}
    </RegistrarLayout>
  );
}

function WrongPortalGuard({
  signedInEmail,
  currentPortal,
  correctRoute,
  correctUrl,
  correctLabel,
  standalone,
  onNavigate,
  onSignOut,
}: {
  signedInEmail: string;
  currentPortal: string;
  correctRoute: string;
  correctUrl: string;
  correctLabel: string;
  standalone: boolean;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C2024] flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white border border-[#DCD9D0] rounded-md p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="w-5 h-5 text-[#C97A2B] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h1 className="text-base font-semibold text-[#1C2024]">
              Signed in with a different portal role
            </h1>
            <p className="mt-1 text-sm text-[#555E68] leading-relaxed">
              You are currently signed in as{' '}
              <span className="font-mono text-[#1C2024]">{signedInEmail}</span>, which
              does not have access to {currentPortal}.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {standalone ? (
            <a
              href={correctUrl}
              className="px-4 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-md"
            >
              Open {correctLabel}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate(correctRoute)}
              className="px-4 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-md"
            >
              Go to {correctLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2 text-sm font-medium bg-white hover:bg-[#F7F6F3] text-[#1C2024] border border-[#C9C6BE] rounded-md"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

function AuthenticatedShell({
  page,
  institutionSlug,
  hasExplicitSlug,
  navigate,
}: {
  page: string;
  institutionSlug: string;
  hasExplicitSlug: boolean;
  navigate: (path: string) => void;
}) {
  const { user, studentProfile, emailVerified, isRegistrar, loading, signOut } =
    useAuth();
  const { institution, loading: instLoading } = useInstitution();

  const standalone = APP_PORTAL !== 'both';

  // Determine whether the current view is Registrar or Student
  const isAdminView =
    page === 'admin' ||
    page === 'registrar' ||
    (APP_PORTAL === 'registrar' && page !== 'student' && page !== 'dashboard');

  useEffect(() => {
    document.title = isAdminView
      ? `${institution.name} — Registrar Administration`
      : `${institution.name} — DocTrack Student Portal`;
  }, [institution.name, isAdminView]);

  if (page === 'onboard') {
    return <InstitutionOnboarding onNavigate={navigate} />;
  }

  if (loading || instLoading) {
    return (
      <div className="min-h-screen bg-[#F7F6F3] flex items-center justify-center px-4">
        <p className="text-sm text-[#555E68]">Loading {institution.name} portal...</p>
      </div>
    );
  }

  // Combined dev mode root selector (when no explicit slug and APP_PORTAL === 'both')
  if (page === 'home' && !hasExplicitSlug && !standalone) {
    if (user) {
      navigate(
        isRegistrar
          ? `/${institutionSlug}/admin`
          : `/${institutionSlug}/dashboard`
      );
      return null;
    }
    return <PortalSelector onNavigate={navigate} />;
  }

  // Registrar Admin view
  if (isAdminView) {
    if (!user) {
      return (
        <AuthScreen
          portal="registrar"
          standalone={standalone}
          onNavigate={navigate}
        />
      );
    }
    if (!isRegistrar) {
      return (
        <WrongPortalGuard
          signedInEmail={user.email ?? ''}
          currentPortal="Registrar Administration"
          correctRoute={`/${institution.slug}/dashboard`}
          correctUrl={`${STUDENT_SITE_URL}/${institution.slug}/dashboard`}
          correctLabel="Student Portal"
          standalone={standalone}
          onNavigate={navigate}
          onSignOut={signOut}
        />
      );
    }
    return (
      <RegistrarApp
        userEmail={user.email ?? ''}
        institutionId={institution.slug}
        onNavigate={navigate}
        onSignOut={signOut}
      />
    );
  }

  // Student Portal view
  if (!user) {
    return (
      <AuthScreen
        portal="student"
        standalone={standalone}
        onNavigate={navigate}
      />
    );
  }

  if (isRegistrar) {
    return (
      <WrongPortalGuard
        signedInEmail={user.email ?? ''}
        currentPortal="the Student Portal"
        correctRoute={`/${institution.slug}/admin`}
        correctUrl={`${REGISTRAR_SITE_URL}/${institution.slug}/admin`}
        correctLabel="Registrar Administration"
        standalone={standalone}
        onNavigate={navigate}
        onSignOut={signOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C2024] flex flex-col">
      <header
        className="text-white border-b border-black/15 sticky top-0 z-20"
        style={{ backgroundColor: institution.primaryColor }}
      >
        <div className="max-w-[640px] mx-auto px-4 h-14 flex items-center justify-between gap-3">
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
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline font-mono text-xs px-2 py-0.5 rounded-sm bg-white/10 text-white/90">
              {studentProfile?.studentId ?? user.email}
            </span>
            <button
              type="button"
              onClick={signOut}
              className="px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-sm flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[640px] w-full mx-auto px-4 py-6 sm:py-8">
        {!studentProfile ? (
          <div className="bg-white border border-[#DCD9D0] rounded-md p-6 text-sm text-[#555E68]">
            Student profile record not found. Contact the Office of the University Registrar.
          </div>
        ) : (
          <StudentPortal
            profile={studentProfile}
            emailVerified={emailVerified}
            onSignOut={signOut}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  const { page, institutionSlug, hasExplicitSlug, navigate } = useAppRoute();

  return (
    <InstitutionProvider slug={institutionSlug}>
      <AuthProvider>
        <AuthenticatedShell
          page={page}
          institutionSlug={institutionSlug}
          hasExplicitSlug={hasExplicitSlug}
          navigate={navigate}
        />
      </AuthProvider>
    </InstitutionProvider>
  );
}
