import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FileText,
  FileWarning,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MailCheck,
  MessageSquare,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_INSTITUTION_ID,
  DOCUMENT_TYPES,
  matchesInstitution,
} from '../lib/constants';
import type {
  DocumentRequest,
  DocumentType,
  LackingDocStatus,
  LackingDocument,
  RequestStatus,
  StudentProfile,
} from '../types';
import { DocumentRequestForm } from './DocumentRequestForm';
import { PendingVerificationBanner } from './PendingVerificationBanner';
import { RegistrarFaqWidget } from './RegistrarFaqWidget';
import { StatusStepper } from './StatusStepper';
import { StudentLackingDocsView } from './StudentLackingDocsView';
import { useInstitution } from '../context/InstitutionContext';

interface StudentPortalProps {
  profile: StudentProfile;
  emailVerified: boolean;
  onSignOut: () => void;
}

type StudentNavTab = 'overview' | 'request' | 'lacking' | 'faq' | 'account';
type ListFilter = 'all' | 'active' | 'completed';

function formatDate(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatRequestCode(id: string): string {
  return `REQ-${id.slice(0, 6).toUpperCase()}`;
}

function getDocumentLabel(type: DocumentType): string {
  return DOCUMENT_TYPES.find((d) => d.value === type)?.label ?? type;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getCardAccentClass(req: DocumentRequest): string {
  if (req.delayed && req.status !== 'Released') return 'border-l-[#C97A2B]';
  switch (req.status) {
    case 'Pending':
      return 'border-l-[#6B7280]';
    case 'Processing':
      return 'border-l-[#1E3A5F]';
    case 'Ready for Pickup':
    case 'Released':
      return 'border-l-[#2F6E4E]';
  }
}

export function StudentPortal({
  profile,
  onSignOut,
}: StudentPortalProps) {
  const { institution } = useInstitution();
  const isFullyVerified = profile.verified;
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [lackingDocs, setLackingDocs] = useState<LackingDocument[]>([]);
  const [lackingLoading, setLackingLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StudentNavTab>('overview');
  const [filter, setFilter] = useState<ListFilter>('all');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'requests'),
      where('studentUid', '==', profile.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: DocumentRequest[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              institutionId: String(data.institutionId ?? DEFAULT_INSTITUTION_ID),
              studentUid: String(data.studentUid ?? ''),
              studentName: String(data.studentName ?? ''),
              studentIdNumber: String(data.studentIdNumber ?? ''),
              studentEmail: data.studentEmail ? String(data.studentEmail) : undefined,
              documentType: String(data.documentType ?? 'TOR'),
              purpose: String(data.purpose ?? ''),
              copies: Number(data.copies ?? 1),
              status: (data.status as RequestStatus) ?? 'Pending',
              delayed: Boolean(data.delayed),
              queue: data.queue ? String(data.queue) : undefined,
              notes: data.notes ? String(data.notes) : undefined,
              createdAt:
                data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null,
              updatedAt:
                data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null,
            };
          })
          .filter((r) =>
            matchesInstitution(r.institutionId, profile.institutionId || DEFAULT_INSTITUTION_ID)
          );
        setRequests(list);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(`Unable to load your requests: ${err.message}`);
        setLoading(false);
      }
    );

    const unsubLacking = onSnapshot(
      query(
        collection(db, 'lackingDocuments'),
        where('studentUid', '==', profile.uid)
      ),
      (snap) => {
        const list: LackingDocument[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              studentUid: String(data.studentUid ?? ''),
              studentName: String(data.studentName ?? ''),
              studentIdNumber: String(data.studentIdNumber ?? ''),
              documentName: String(data.documentName ?? ''),
              reason: String(data.reason ?? ''),
              status: (data.status as LackingDocStatus) ?? 'Missing',
              submittedFileName: data.submittedFileName
                ? String(data.submittedFileName)
                : undefined,
              submittedFileUrl: data.submittedFileUrl
                ? String(data.submittedFileUrl)
                : undefined,
              studentNote: data.studentNote ? String(data.studentNote) : undefined,
              flaggedBy: String(data.flaggedBy ?? ''),
              createdAt:
                data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null,
              updatedAt:
                data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null,
            };
          })
          .sort(
            (a, b) =>
              (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
          );
        setLackingDocs(list);
        setLackingLoading(false);
      },
      () => {
        setLackingLoading(false);
      }
    );

    return () => {
      unsubscribe();
      unsubLacking();
    };
  }, [profile.uid]);

  const activeRequests = useMemo(
    () => requests.filter((r) => r.status !== 'Released'),
    [requests]
  );
  const activeCount = activeRequests.length;
  const completedCount = requests.length - activeCount;
  const missingLackingCount = useMemo(
    () => lackingDocs.filter((d) => d.status === 'Missing').length,
    [lackingDocs]
  );

  // Keep slide index within bounds as active requests appear/disappear
  const safeSlideIndex =
    activeRequests.length === 0
      ? 0
      : Math.min(activeSlideIndex, activeRequests.length - 1);
  const featuredRequest = activeRequests[safeSlideIndex] ?? null;

  function handlePrevSlide() {
    if (activeRequests.length <= 1) return;
    setActiveSlideIndex((prev) =>
      prev <= 0 ? activeRequests.length - 1 : prev - 1
    );
  }

  function handleNextSlide() {
    if (activeRequests.length <= 1) return;
    setActiveSlideIndex((prev) =>
      prev >= activeRequests.length - 1 ? 0 : prev + 1
    );
  }

  function handleSelectRequest(requestId: string) {
    const idx = activeRequests.findIndex((r) => r.id === requestId);
    if (idx !== -1) {
      setActiveSlideIndex(idx);
    }
  }

  const visibleRequests = useMemo(() => {
    if (filter === 'active') return requests.filter((r) => r.status !== 'Released');
    if (filter === 'completed') return requests.filter((r) => r.status === 'Released');
    return requests;
  }, [requests, filter]);

  const initials = getInitials(profile.name);

  return (
    <div className="space-y-6 pb-28">
      {/* TOP PROGRESS BAR: Only shown when there is at least 1 active (non-Released) request.
          Disappears automatically once all requests are Released, and returns when a new request is submitted. */}
      {isFullyVerified && activeTab === 'overview' && featuredRequest && (
        <section
          aria-labelledby="top-progress-heading"
          onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX;
            const delta = endX - touchStartX;
            if (Math.abs(delta) > 40) {
              if (delta < 0) handleNextSlide();
              else handlePrevSlide();
            }
            setTouchStartX(null);
          }}
          className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#1E3A5F] rounded-sm overflow-hidden"
        >
          <div className="px-5 py-3 bg-[#FAF9F7] border-b border-[#E8E6E0] flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="top-progress-heading"
                  className="text-sm font-semibold text-[#1C2024]"
                >
                  Current Request Progress
                </h2>
                {activeRequests.length > 1 && (
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-sm bg-white border border-[#DCD9D0] text-[#555E68]">
                    {safeSlideIndex + 1} / {activeRequests.length}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#555E68] mt-0.5 truncate">
                {getDocumentLabel(featuredRequest.documentType)} ·{' '}
                <span className="font-mono text-[#1C2024]">
                  {formatRequestCode(featuredRequest.id)}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs px-2 py-0.5 rounded-sm bg-[#EEF3F8] text-[#1E3A5F] font-medium">
                {featuredRequest.status}
              </span>
              {activeRequests.length > 1 && (
                <div className="inline-flex items-center border border-[#C9C6BE] rounded-sm bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Previous active request"
                    className="p-1 text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3] transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Next active request"
                    className="p-1 border-l border-[#E2E0DA] text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3] transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="px-5 py-5 space-y-4">
            <StatusStepper
              status={featuredRequest.status}
              delayed={featuredRequest.delayed}
            />

            {activeRequests.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {activeRequests.map((req, idx) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setActiveSlideIndex(idx)}
                    aria-label={`View progress for ${req.documentType}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeSlideIndex
                        ? 'w-5 bg-[#1E3A5F]'
                        : 'w-1.5 bg-[#C9C6BE] hover:bg-[#8C949E]'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Compact verified identity bar (clicks through to Account) */}
      {isFullyVerified && activeTab !== 'account' && (
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className="w-full text-left bg-white hover:bg-[#FAF9F7] border border-[#DCD9D0] border-l-[3px] border-l-[#2F6E4E] rounded-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-colors"
        >
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-sm bg-[#EEF5F1] text-[#2F6E4E]">
              <MailCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Verified
            </span>
            <span className="font-semibold text-[#1C2024]">{profile.name}</span>
            <span className="font-mono text-xs px-2 py-0.5 rounded-sm bg-[#F3F2EE] text-[#4A525A]">
              {profile.studentId}
            </span>
          </div>
          <div className="text-xs text-[#555E68]">
            {profile.course} · {profile.yearLevel}
          </div>
        </button>
      )}

      {/* Tab content */}
      {activeTab === 'request' &&
        (isFullyVerified ? (
          <DocumentRequestForm
            profile={profile}
            onSubmitted={() => setActiveTab('overview')}
          />
        ) : (
          <section className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#C97A2B] rounded-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <FilePlus2
                className="w-5 h-5 text-[#C97A2B] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold text-[#1C2024]">
                  Document requests are locked until verification is complete
                </h2>
                <p className="mt-1 text-sm text-[#555E68] leading-relaxed">
                  Wait for the Office of the University Registrar to approve your account against the official enrollment roster before submitting document requests.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="px-4 py-2 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-md transition-colors"
            >
              View verification checklist in Overview
            </button>
          </section>
        ))}

      {activeTab === 'lacking' && (
        <StudentLackingDocsView
          profile={profile}
          items={lackingDocs}
          loading={lackingLoading}
        />
      )}

      {activeTab === 'faq' && <RegistrarFaqWidget />}

      {activeTab === 'account' && (
        <section
          aria-labelledby="student-account-heading"
          className="space-y-4"
        >
          <div className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#1E3A5F] rounded-sm overflow-hidden">
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E6E0]">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-sm bg-[#1E3A5F] text-white font-mono text-sm font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div>
                  <h1
                    id="student-account-heading"
                    className="text-base font-semibold text-[#1C2024]"
                  >
                    {profile.name}
                  </h1>
                  <p className="font-mono text-xs text-[#555E68] mt-0.5">
                    {profile.email}
                  </p>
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

            {/* Verification Badge */}
            <div
              className={`px-5 py-3.5 border-b border-[#E8E6E0] flex flex-wrap items-center gap-3 text-xs ${
                isFullyVerified ? 'bg-[#EEF5F1]/70' : 'bg-[#FDF6EE]/70'
              }`}
            >
              {profile.verified ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#2F6E4E]">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Registrar roster verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#9A5B1A]">
                  <ShieldCheck className="w-4 h-4 text-[#C97A2B]" aria-hidden="true" />
                  Pending registrar verification
                </span>
              )}
            </div>

            <dl className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2 pb-3 border-b border-[#E8E6E0]">
                <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#1E3A5F]" aria-hidden="true" />
                  Linked Institution
                </dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#1C2024]">
                    {institution.name}
                  </span>
                  <span className="font-mono text-xs px-2 py-0.5 rounded-sm bg-[#EEF3F8] text-[#1E3A5F]">
                    {profile.institutionId || institution.slug}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#555E68]">Student ID number</dt>
                <dd className="mt-1 font-mono font-medium text-[#1C2024]">
                  {profile.studentId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#555E68]">Year level</dt>
                <dd className="mt-1 font-medium text-[#1C2024]">{profile.yearLevel}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#555E68] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
                  Course / Program
                </dt>
                <dd className="mt-1 font-medium text-[#1C2024]">{profile.course}</dd>
              </div>
            </dl>
          </div>

          {/* Student request summary strip */}
          <div className="bg-white border border-[#DCD9D0] rounded-sm grid grid-cols-3 divide-x divide-[#E8E6E0]">
            <div className="px-4 py-3 text-center">
              <div className="text-xs text-[#555E68]">Total</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#1C2024]">
                {requests.length}
              </div>
            </div>
            <div className="px-4 py-3 text-center">
              <div className="text-xs text-[#555E68]">Active</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#1E3A5F]">
                {activeCount}
              </div>
            </div>
            <div className="px-4 py-3 text-center">
              <div className="text-xs text-[#555E68]">Released</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#2F6E4E]">
                {completedCount}
              </div>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'overview' && !isFullyVerified && (
        <PendingVerificationBanner profile={profile} />
      )}

      {activeTab === 'overview' && isFullyVerified && (
        <section
          aria-labelledby="overview-container-heading"
          className="bg-white border border-[#DCD9D0] rounded-sm overflow-hidden divide-y divide-[#E8E6E0]"
        >
          {/* Part A: Requested Documents inside the unified container */}
          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h2
                  id="overview-container-heading"
                  className="text-sm font-semibold text-[#1C2024]"
                >
                  Requested Documents
                </h2>
                <span className="font-mono text-xs text-[#6B7280]">
                  {requests.length}
                </span>
              </div>

              {requests.length > 0 && (
                <div className="inline-flex border border-[#C9C6BE] rounded-sm bg-white overflow-hidden">
                  {(
                    [
                      { id: 'all', label: `All (${requests.length})` },
                      { id: 'active', label: `Active (${activeCount})` },
                      { id: 'completed', label: `Released (${completedCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        filter === tab.id
                          ? 'bg-[#1E3A5F] text-white'
                          : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="bg-[#FDF6EE] border border-[#C97A2B]/40 rounded-sm p-3 text-xs text-[#7C4712]">
                {error}
              </div>
            )}

            {loading ? (
              <p className="text-sm text-[#555E68] py-2">
                Loading your document requests...
              </p>
            ) : requests.length === 0 ? (
              <div className="p-4 bg-[#FAF9F7] border border-[#E8E6E0] rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#555E68]">
                <span>No requests yet — submit your first document request.</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('request')}
                  className="self-start sm:self-auto px-3 py-1.5 bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-medium rounded-sm inline-flex items-center gap-1.5"
                >
                  <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                  New Request
                </button>
              </div>
            ) : visibleRequests.length === 0 ? (
              <p className="text-xs text-[#555E68] py-2">No requests in this view.</p>
            ) : (
              <div className="space-y-2">
                {visibleRequests.map((req) => {
                  const isSelected = featuredRequest?.id === req.id;
                  return (
                    <button
                      key={req.id}
                      type="button"
                      onClick={() => handleSelectRequest(req.id)}
                      className={`w-full text-left p-3.5 rounded-sm border border-l-[3px] ${getCardAccentClass(
                        req
                      )} transition-colors ${
                        isSelected
                          ? 'bg-[#EEF3F8]/60 border-[#1E3A5F]/40'
                          : 'bg-[#FAF9F7] hover:bg-white border-[#E2E0DA]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <FileText
                            className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#1C2024]">
                              {getDocumentLabel(req.documentType)}
                            </div>
                            <div className="text-xs text-[#555E68] mt-0.5">
                              <span className="font-mono text-[#1C2024]">{req.copies}</span>{' '}
                              {req.copies === 1 ? 'copy' : 'copies'} · {req.purpose}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`inline-block font-mono text-[11px] px-2 py-0.5 rounded-sm font-medium ${
                              req.delayed && req.status !== 'Released'
                                ? 'bg-[#FDF6EE] text-[#9A5B1A] border border-[#C97A2B]/35'
                                : req.status === 'Ready for Pickup' ||
                                    req.status === 'Released'
                                  ? 'bg-[#EEF5F1] text-[#2F6E4E]'
                                  : req.status === 'Processing'
                                    ? 'bg-[#EEF3F8] text-[#1E3A5F]'
                                    : 'bg-white text-[#555E68] border border-[#DCD9D0]'
                            }`}
                          >
                            {req.status}
                          </span>
                          <div className="font-mono text-[11px] text-[#6B7280] mt-1">
                            {formatRequestCode(req.id)} · {formatDate(req.createdAt)}
                          </div>
                        </div>
                      </div>

                      {req.notes && req.notes.trim().length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-[#E2E0DA] flex items-start gap-1.5 text-xs text-[#3C444D]">
                          <MessageSquare
                            className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-medium text-[#1C2024]">
                              Registrar note:{' '}
                            </strong>
                            {req.notes}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
                {activeRequests.length > 0 && (
                  <p className="text-[11px] text-[#6B7280] pt-0.5">
                    Select any active document above or swipe the progress bar to view each document&apos;s stage.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Part B: Lacking Documents inside the unified container */}
          <div className="p-4 sm:p-5 space-y-3 bg-[#FAF9F7]/50">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileWarning
                  className={`w-4 h-4 ${
                    missingLackingCount > 0 ? 'text-[#C97A2B]' : 'text-[#2F6E4E]'
                  }`}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-[#1C2024]">
                  Lacking Documents
                </h2>
                <span className="font-mono text-xs text-[#6B7280]">
                  {missingLackingCount} missing
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('lacking')}
                className="text-xs font-medium text-[#1E3A5F] hover:underline"
              >
                {lackingDocs.length > 0 ? 'Manage / Upload' : 'Open Lacking'}
              </button>
            </div>

            {lackingLoading ? (
              <p className="text-xs text-[#555E68]">Checking lacking requirements...</p>
            ) : lackingDocs.length === 0 ? (
              <p className="text-xs text-[#2F6E4E]">
                No lacking documents flagged on your record.
              </p>
            ) : (
              <div className="space-y-2">
                {lackingDocs.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-sm border border-l-[3px] bg-white flex items-start justify-between gap-3 ${
                      item.status === 'Missing'
                        ? 'border-[#C97A2B]/35 border-l-[#C97A2B]'
                        : item.status === 'Cleared'
                          ? 'border-[#E2E0DA] border-l-[#2F6E4E]'
                          : 'border-[#E2E0DA] border-l-[#1E3A5F]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1C2024]">
                        {item.documentName}
                      </div>
                      <div className="text-xs text-[#555E68] mt-0.5">{item.reason}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-[11px] px-2 py-0.5 rounded-sm font-medium ${
                          item.status === 'Cleared'
                            ? 'bg-[#EEF5F1] text-[#2F6E4E]'
                            : item.status === 'Submitted'
                              ? 'bg-[#EEF3F8] text-[#1E3A5F]'
                              : 'bg-[#FDF6EE] text-[#9A5B1A]'
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.status === 'Missing' && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('lacking')}
                          className="px-2.5 py-1 text-[11px] font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded-sm"
                        >
                          Upload
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Floating Oval Bottom Navigation Bar */}
      <nav
        aria-label="Student portal navigation"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-1rem)]"
      >
        <div className="bg-white border border-[#C9C6BE] rounded-full px-1.5 py-1.5 shadow-sm flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'overview'
                ? 'bg-[#1E3A5F] text-white'
                : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Overview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('request')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'request'
                ? 'bg-[#1E3A5F] text-white'
                : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
            }`}
          >
            <FilePlus2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Request</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lacking')}
            className={`relative px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'lacking'
                ? 'bg-[#1E3A5F] text-white'
                : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
            }`}
          >
            <FileWarning className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Lacking</span>
            {missingLackingCount > 0 && activeTab !== 'lacking' && (
              <span
                className="w-2 h-2 rounded-full bg-[#C97A2B] absolute top-1.5 right-2"
                aria-label={`${missingLackingCount} lacking documents`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('faq')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'faq'
                ? 'bg-[#1E3A5F] text-white'
                : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
            }`}
          >
            <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>FAQ</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-medium flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === 'account'
                ? 'bg-[#1E3A5F] text-white'
                : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
            }`}
          >
            <User className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Account</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
