import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SEED_INSTITUTIONS } from '../data/seedInstitutions';
import { useAuth } from '../context/AuthContext';
import { useInstitution } from '../context/InstitutionContext';
import type { InstitutionConfig } from '../types';
import {
  REGISTRAR_EMAILS,
  YEAR_LEVELS,
  isRegistrarEmail,
} from '../lib/constants';

type AuthMode = 'signin' | 'signup';

interface AuthScreenProps {
  portal: 'student' | 'registrar';
  standalone?: boolean;
  onNavigate?: (path: string) => void;
}

const STUDENT_SITE_URL = 'https://pagsubay-pamantasan.web.app';
const REGISTRAR_SITE_URL = 'https://pagsubay-pamantasan-registrar.web.app';

function formatAuthError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this institutional email already exists. Sign in instead.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Incorrect email or password. Check your credentials and try again.';
    }
    if (msg.includes('auth/user-not-found')) {
      return 'No account found for this email address.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (msg.includes('auth/too-many-requests')) {
      return 'Too many failed attempts. Wait a moment before trying again.';
    }
    return msg;
  }
  return 'Unable to complete authentication. Try again.';
}

function slugifySchool(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
}

export function AuthScreen({ portal, standalone = false, onNavigate }: AuthScreenProps) {
  const { signIn, signUpStudent, signUpRegistrar } = useAuth();
  const { institution } = useInstitution();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [institutionInput, setInstitutionInput] = useState(institution.name);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Student registration fields
  const [name, setName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [course, setCourse] = useState('');
  const [yearLevel, setYearLevel] = useState(YEAR_LEVELS[0]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [institutionsList, setInstitutionsList] = useState<InstitutionConfig[]>(() =>
    Object.values(SEED_INSTITUTIONS)
  );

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
        // Keep seeded defaults
      }
    );
    return () => unsub();
  }, []);

  const isRegistrarPortal = portal === 'registrar';
  const emailTrimmed = email.trim().toLowerCase();

  const hasRoleMismatch =
    emailTrimmed.includes('@') &&
    (isRegistrarPortal
      ? !isRegistrarEmail(emailTrimmed)
      : isRegistrarEmail(emailTrimmed));
  const hasPasswordMismatch =
    mode === 'signup' &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;

  useEffect(() => {
    setInstitutionInput(institution.name);
  }, [institution.name]);

  const matchedInstitution = institutionsList.find(
    (inst) =>
      inst.name.toLowerCase() === institutionInput.trim().toLowerCase() ||
      inst.slug.toLowerCase() === institutionInput.trim().toLowerCase()
  );
  const resolvedSlug =
    matchedInstitution?.slug || slugifySchool(institutionInput) || institution.slug;

  async function ensureInstitutionLinked(): Promise<string> {
    const cleanName = institutionInput.trim() || institution.name;
    const targetSlug = matchedInstitution?.slug || slugifySchool(cleanName) || institution.slug;

    if (!matchedInstitution && targetSlug.length >= 2) {
      try {
        const instRef = doc(db, 'institutions', targetSlug);
        const snap = await getDoc(instRef);
        if (!snap.exists()) {
          await setDoc(instRef, {
            name: cleanName,
            slug: targetSlug,
            emailDomain: `${targetSlug.replace(/-/g, '')}.edu.ph`,
            primaryColor: '#1E3A5F',
            documentTypes: [
              'TOR',
              'COR',
              'Diploma',
              'Good Moral',
              'Honorable Dismissal',
              'Certificate of Enrollment',
              'Certification',
            ],
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking fallback
      }
    }

    if (targetSlug !== institution.slug) {
      onNavigate?.(
        isRegistrarPortal ? `/${targetSlug}/admin` : `/${targetSlug}/login`
      );
    }
    return targetSlug;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!institutionInput.trim() || resolvedSlug.length < 2) {
      setError('Enter your institution or school name.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid personal or institutional email address.');
      return;
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match. Verify your password and try again.');
      return;
    }

    setSubmitting(true);
    try {
      const targetSlug = await ensureInstitutionLinked();
      if (mode === 'signin') {
        await signIn(email, password, portal);
      } else if (isRegistrarPortal) {
        await signUpRegistrar(email, password);
      } else {
        await signUpStudent({
          name,
          studentId,
          course,
          yearLevel,
          email,
          password,
          institutionId: targetSlug,
        });
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C2024] flex flex-col">
      <header
        className="text-white border-b border-black/15"
        style={{ backgroundColor: institution.primaryColor }}
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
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
            <span className="hidden md:inline text-white/30">|</span>
            <span className="hidden md:inline text-white/80 text-xs shrink-0">
              {isRegistrarPortal ? 'Registrar Admin' : 'DocTrack'}
            </span>
          </div>
          {standalone ? (
            <button
              type="button"
              onClick={() => onNavigate?.('/onboard')}
              className="font-mono text-xs px-2 py-1 rounded-sm bg-white/12 hover:bg-white/20 text-white/95 shrink-0 transition-colors"
            >
              Onboard school
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate?.('/')}
              className="text-xs text-white/85 hover:text-white inline-flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Switch portal</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-start sm:items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-[440px]">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-[#1C2024] tracking-tight">
              {isRegistrarPortal
                ? mode === 'signin'
                  ? 'Registrar Staff Sign In'
                  : 'First-Time Staff Account Setup'
                : mode === 'signin'
                  ? 'Student Portal Sign In'
                  : 'Register a Student Account'}
            </h1>
            <p className="mt-1.5 text-sm text-[#555E68] leading-relaxed">
              {isRegistrarPortal
                ? 'Authorized Office of the University Registrar personnel only.'
                : mode === 'signin'
                  ? 'Request and track official academic records using your university email.'
                  : 'New accounts require registrar verification against the official student roster before submitting requests.'}
            </p>
          </div>

          <div className="bg-white border border-[#DCD9D0] rounded-md">
            <div className="grid grid-cols-2 border-b border-[#E2E0DA]" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setConfirmPassword('');
                }}
                className={`py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-colors ${
                  mode === 'signin'
                    ? 'border-[#1E3A5F] text-[#1E3A5F] bg-white'
                    : 'border-transparent text-[#555E68] bg-[#F7F6F3]/60 hover:text-[#1C2024]'
                }`}
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 transition-colors ${
                  mode === 'signup'
                    ? 'border-[#1E3A5F] text-[#1E3A5F] bg-white'
                    : 'border-transparent text-[#555E68] bg-[#F7F6F3]/60 hover:text-[#1C2024]'
                }`}
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                {isRegistrarPortal ? 'Staff Setup' : 'Create Account'}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
              {/* Linked Institution Text Input */}
              <div className="p-3 rounded-sm bg-[#FAF9F7] border border-[#E2E0DA] space-y-1.5">
                <label
                  htmlFor="auth-institution"
                  className="text-xs font-medium text-[#1C2024] flex items-center gap-1.5"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#1E3A5F]" aria-hidden="true" />
                  <span>Institution / School name</span>
                </label>
                <datalist id="auth-institution-suggestions">
                  {institutionsList.map((inst) => (
                    <option key={inst.slug} value={inst.name} />
                  ))}
                </datalist>
                <input
                  id="auth-institution"
                  type="text"
                  list="auth-institution-suggestions"
                  required
                  maxLength={120}
                  value={institutionInput}
                  onChange={(e) => setInstitutionInput(e.target.value)}
                  onBlur={() => {
                    if (matchedInstitution && matchedInstitution.slug !== institution.slug) {
                      onNavigate?.(
                        isRegistrarPortal
                          ? `/${matchedInstitution.slug}/admin`
                          : `/${matchedInstitution.slug}/login`
                      );
                    }
                  }}
                  placeholder="Type your university or college name"
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
                />
                <p className="text-[11px] text-[#555E68]">
                  Links student &amp; registrar accounts under{' '}
                  <span className="font-mono text-[#1C2024]">/{resolvedSlug}</span>.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-sm border border-[#C97A2B]/40 bg-[#FDF6EE] text-sm text-[#7C4712]"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              )}

              {!isRegistrarPortal && mode === 'signup' && (
                <>
                  <div>
                    <label
                      htmlFor="full-name"
                      className="block text-sm font-medium text-[#1C2024] mb-1"
                    >
                      Full name
                    </label>
                    <input
                      id="full-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Maria Clara Santos"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="student-id"
                        className="block text-sm font-medium text-[#1C2024] mb-1"
                      >
                        Student ID number
                      </label>
                      <input
                        id="student-id"
                        type="text"
                        required
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        placeholder="2024-00101"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="year-level"
                        className="block text-sm font-medium text-[#1C2024] mb-1"
                      >
                        Year level
                      </label>
                      <select
                        id="year-level"
                        value={yearLevel}
                        onChange={(e) => setYearLevel(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
                      >
                        {YEAR_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="course"
                      className="block text-sm font-medium text-[#1C2024] mb-1"
                    >
                      Course / Program
                    </label>
                    <input
                      id="course"
                      type="text"
                      required
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      placeholder="BS Computer Science"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-[#1C2024] mb-1"
                >
                  {isRegistrarPortal
                    ? 'Registrar staff email'
                    : 'Personal or institutional email'}
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    isRegistrarPortal
                      ? REGISTRAR_EMAILS[0]
                      : 'maria.santos@gmail.com'
                  }
                  className={`w-full px-3 py-2 text-sm bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                    hasRoleMismatch
                      ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                      : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                  }`}
                />
                {hasRoleMismatch ? (
                  <p className="mt-1 text-xs text-[#9A5B1A]">
                    {isRegistrarPortal
                      ? 'Not an authorized registrar staff email. Use the Student Portal instead.'
                      : 'This is a registrar staff email. Sign in at Registrar Administration instead.'}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[#555E68]">
                    {isRegistrarPortal ? (
                      <>
                        Authorized addresses:{' '}
                        <span className="font-mono">{REGISTRAR_EMAILS.join(', ')}</span>
                      </>
                    ) : (
                      'Enter your personal or school email address.'
                    )}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-[#1C2024] mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-3 pr-10 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#555E68] hover:text-[#1C2024]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-sm font-medium text-[#1C2024] mb-1"
                  >
                    Verify password
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className={`w-full pl-3 pr-10 py-2 text-sm bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                        hasPasswordMismatch
                          ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                          : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Hide verify password'
                          : 'Show verify password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#555E68] hover:text-[#1C2024]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {hasPasswordMismatch && (
                    <p className="mt-1 text-xs text-[#9A5B1A]">
                      Passwords do not match.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || hasRoleMismatch || hasPasswordMismatch}
                style={{ backgroundColor: institution.primaryColor }}
                className="w-full py-2.5 px-4 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-md flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                {submitting
                  ? mode === 'signin'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'signin'
                    ? isRegistrarPortal
                      ? 'Sign in to Registrar Admin'
                      : 'Sign in to Student Portal'
                    : isRegistrarPortal
                      ? 'Create registrar staff account'
                      : 'Create student account'}
              </button>
            </form>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-[#555E68] px-1">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
              <span>
                {isRegistrarPortal ? 'Are you a student?' : 'Registrar staff member?'}
              </span>
            </span>
            {standalone ? (
              <a
                href={isRegistrarPortal ? STUDENT_SITE_URL : REGISTRAR_SITE_URL}
                className="font-medium text-[#1E3A5F] hover:underline"
              >
                {isRegistrarPortal ? 'Go to Student Portal' : 'Go to Registrar Admin'}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate?.(isRegistrarPortal ? '/student' : '/registrar')}
                className="font-medium text-[#1E3A5F] hover:underline"
              >
                {isRegistrarPortal ? 'Go to Student Portal' : 'Go to Registrar Admin'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
