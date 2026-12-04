import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  MessageSquare,
  PackageCheck,
  Paperclip,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_INSTITUTION_ID,
  DOCUMENT_TYPES,
  REQUEST_STATUSES,
  matchesInstitution,
} from '../lib/constants';
import { sendStatusEmailNotification } from '../lib/backendClient';
import type {
  DeliveryMethod,
  DocumentRequest,
  DocumentType,
  FraudAssessment,
  RequestStatus,
  SupportingDocument,
} from '../types';

interface RegistrarRequestsViewProps {
  registrarEmail: string;
  institutionId?: string;
  onDelayedCountChange?: (count: number) => void;
}

type StatusFilter = 'All' | RequestStatus | 'Delayed';

function formatRequestCode(id: string): string {
  return `REQ-${id.slice(0, 6).toUpperCase()}`;
}

function formatTimestamp(date: Date | null): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function isRequestDelayed(req: DocumentRequest): boolean {
  if (req.status === 'Released') return false;
  if (req.delayed) return true;
  if (!req.updatedAt) return false;
  return Date.now() - req.updatedAt.getTime() >= 24 * 60 * 60 * 1000;
}

function getStatusSelectClass(status: RequestStatus): string {
  switch (status) {
    case 'Pending':
      return 'border-[#9CA3AF] text-[#374151] bg-white';
    case 'Processing':
      return 'border-[#1E3A5F]/50 text-[#1E3A5F] bg-[#EEF3F8]/60';
    case 'Ready for Pickup':
      return 'border-[#2F6E4E]/50 text-[#24563C] bg-[#EEF5F1]/70';
    case 'Released':
      return 'border-[#2F6E4E]/35 text-[#2F6E4E] bg-[#F7F6F3]';
  }
}

function StatusIcon({ status }: { status: RequestStatus }) {
  switch (status) {
    case 'Pending':
      return <Clock className="w-3.5 h-3.5 text-[#6B7280] shrink-0" aria-hidden="true" />;
    case 'Processing':
      return <FileText className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" aria-hidden="true" />;
    case 'Ready for Pickup':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6E4E] shrink-0" aria-hidden="true" />;
    case 'Released':
      return <PackageCheck className="w-3.5 h-3.5 text-[#2F6E4E] shrink-0" aria-hidden="true" />;
  }
}

export function RegistrarRequestsView({
  registrarEmail,
  institutionId = DEFAULT_INSTITUTION_ID,
  onDelayedCountChange,
}: RegistrarRequestsViewProps) {
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [docTypeFilter, setDocTypeFilter] = useState<'All' | DocumentType>('All');
  const [searchTerm, setSearchTerm] = useState('');

  const [savingId, setSavingId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<{
    message: string;
    tone: 'success' | 'warning';
  } | null>(null);
  const [fraudMap, setFraudMap] = useState<Map<string, FraudAssessment>>(new Map());

  useEffect(() => {
    const q = query(collection(db, 'requests'), orderBy('createdAt', 'desc'));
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
              documentType: (data.documentType as DocumentType) ?? 'TOR',
              purpose: String(data.purpose ?? ''),
              copies: Number(data.copies ?? 1),
              status: (data.status as RequestStatus) ?? 'Pending',
              delayed: Boolean(data.delayed),
              queue: data.queue ? String(data.queue) : undefined,
              notes: data.notes ? String(data.notes) : '',
              contactNumber: data.contactNumber ? String(data.contactNumber) : undefined,
              neededByDate:
                data.neededByDate instanceof Timestamp ? data.neededByDate.toDate() : null,
              deliveryMethod:
                data.deliveryMethod === 'representative'
                  ? ('representative' as DeliveryMethod)
                  : data.deliveryMethod === 'pickup'
                    ? ('pickup' as DeliveryMethod)
                    : undefined,
              representativeName: data.representativeName
                ? String(data.representativeName)
                : undefined,
              representativeIdNumber: data.representativeIdNumber
                ? String(data.representativeIdNumber)
                : undefined,
              supportingDocuments: Array.isArray(data.supportingDocuments)
                ? (data.supportingDocuments
                    .filter((item) => item && typeof item.url === 'string')
                    .map((item) => ({
                      fileName: String(item.fileName ?? 'Attachment'),
                      url: String(item.url),
                      uploadedAt: String(item.uploadedAt ?? ''),
                    })) as SupportingDocument[])
                : [],
              createdAt:
                data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null,
              updatedAt:
                data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null,
            };
          })
          .filter((r) => matchesInstitution(r.institutionId, institutionId));
        setRequests(list);
        onDelayedCountChange?.(list.filter(isRequestDelayed).length);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(`Failed to load document requests: ${err.message}`);
        setLoading(false);
      }
    );

    const unsubFraud = onSnapshot(
      collection(db, 'fraudAssessments'),
      (snap) => {
        const nextMap = new Map<string, FraudAssessment>();
        snap.docs.forEach((d) => {
          const data = d.data();
          const risk =
            data.riskLevel === 'high' || data.riskLevel === 'medium'
              ? data.riskLevel
              : 'low';
          nextMap.set(d.id, {
            requestId: d.id,
            riskLevel: risk,
            score: Number(data.score ?? 0),
            summary: String(data.summary ?? ''),
            signals: Array.isArray(data.signals)
              ? data.signals.map((s) => String(s))
              : [],
            source: data.source === 'gemini' ? 'gemini' : 'rules',
            dismissed: Boolean(data.dismissed),
            analyzedAt:
              data.analyzedAt instanceof Timestamp ? data.analyzedAt.toDate() : null,
          });
        });
        setFraudMap(nextMap);
      },
      () => {
        // Non-blocking if no fraud assessments exist yet
      }
    );

    return () => {
      unsubscribe();
      unsubFraud();
    };
  }, [institutionId, onDelayedCountChange]);

  const counts = useMemo(() => {
    let pending = 0;
    let processing = 0;
    let ready = 0;
    let delayed = 0;
    for (const r of requests) {
      if (r.status === 'Pending') pending++;
      if (r.status === 'Processing') processing++;
      if (r.status === 'Ready for Pickup') ready++;
      if (isRequestDelayed(r)) delayed++;
    }
    return { pending, processing, ready, delayed };
  }, [requests]);

  const availableDocTypes = useMemo(() => {
    const presetValues = DOCUMENT_TYPES.map((d) => d.value);
    const extras = Array.from(
      new Set(
        requests
          .map((r) => r.documentType)
          .filter((dt) => dt && !presetValues.includes(dt))
      )
    ).sort();
    return [...presetValues, ...extras];
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter === 'Delayed') {
        if (!isRequestDelayed(req)) return false;
      } else if (statusFilter !== 'All' && req.status !== statusFilter) {
        return false;
      }

      if (docTypeFilter !== 'All' && req.documentType !== docTypeFilter) {
        return false;
      }

      if (!term) return true;
      return (
        req.studentName.toLowerCase().includes(term) ||
        req.studentIdNumber.toLowerCase().includes(term) ||
        formatRequestCode(req.id).toLowerCase().includes(term) ||
        req.purpose.toLowerCase().includes(term)
      );
    });
  }, [requests, statusFilter, docTypeFilter, searchTerm]);

  async function handleStatusChange(req: DocumentRequest, nextStatus: RequestStatus) {
    if (nextStatus === req.status) return;
    setSavingId(req.id);
    setError(null);
    setSavedToast(null);

    try {
      const reqRef = doc(db, 'requests', req.id);
      await updateDoc(reqRef, {
        status: nextStatus,
        delayed: false,
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'requests', req.id, 'statusHistory'), {
        status: nextStatus,
        timestamp: serverTimestamp(),
        updatedBy: registrarEmail,
        note: req.notes || '',
      });

      // Resolve student email and fire non-blocking email notification
      let studentEmail = req.studentEmail ?? '';
      if (!studentEmail && req.studentUid) {
        try {
          const studentSnap = await getDoc(doc(db, 'students', req.studentUid));
          if (studentSnap.exists()) {
            studentEmail = String(studentSnap.data().email ?? '');
          }
        } catch {
          // Ignore lookup error; status is already saved
        }
      }

      const emailSent = studentEmail
        ? await sendStatusEmailNotification({
            studentEmail,
            studentName: req.studentName,
            documentType: req.documentType,
            newStatus: nextStatus,
          })
        : false;

      if (emailSent) {
        setSavedToast({
          message: `${formatRequestCode(req.id)} updated to ${nextStatus}. Email notification sent.`,
          tone: 'success',
        });
      } else {
        setSavedToast({
          message: 'Status updated. Email notification may be delayed.',
          tone: 'warning',
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update request status.'
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleDismissFraud(requestId: string) {
    try {
      await updateDoc(doc(db, 'fraudAssessments', requestId), {
        dismissed: true,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to mark anomaly as reviewed.'
      );
    }
  }

  async function handleSaveNote(req: DocumentRequest) {
    const draft = (noteDrafts[req.id] ?? req.notes ?? '').trim();
    setSavingId(req.id);
    setError(null);
    setSavedToast(null);

    try {
      await updateDoc(doc(db, 'requests', req.id), {
        notes: draft,
        updatedAt: serverTimestamp(),
      });
      setExpandedNoteId(null);
      setSavedToast({
        message: `Note saved for ${formatRequestCode(req.id)}.`,
        tone: 'success',
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save note.'
      );
    } finally {
      setSavingId(null);
    }
  }

  function openNoteEditor(req: DocumentRequest) {
    if (expandedNoteId === req.id) {
      setExpandedNoteId(null);
      return;
    }
    setNoteDrafts((prev) => ({
      ...prev,
      [req.id]: prev[req.id] ?? req.notes ?? '',
    }));
    setExpandedNoteId(req.id);
  }

  return (
    <div className="max-w-6xl space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1C2024] tracking-tight">
            Document Requests
          </h1>
          <p className="mt-1 text-sm text-[#555E68]">
            Manage incoming student requests, update processing stages, and attach pickup instructions.
          </p>
        </div>

        {savedToast && (
          <div
            role="status"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-medium ${
              savedToast.tone === 'warning'
                ? 'bg-[#FDF6EE] border-[#C97A2B]/40 text-[#9A5B1A]'
                : 'bg-[#EEF5F1] border-[#2F6E4E]/30 text-[#2F6E4E]'
            }`}
          >
            {savedToast.tone === 'warning' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-[#C97A2B]" aria-hidden="true" />
            ) : (
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{savedToast.message}</span>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded border border-[#C97A2B]/40 bg-[#FDF6EE] text-sm text-[#7C4712] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Institutional KPI strip */}
      <div className="bg-white border border-[#DCD9D0] rounded-sm grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E8E6E0]">
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#1C2024]/20">
          <div className="text-xs text-[#555E68]">Total requests</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1C2024]">
            {requests.length}
          </div>
        </div>
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#6B7280]/50">
          <div className="text-xs text-[#555E68]">Pending</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#6B7280]">
            {counts.pending}
          </div>
        </div>
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#1E3A5F]">
          <div className="text-xs text-[#555E68]">Processing</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1E3A5F]">
            {counts.processing}
          </div>
        </div>
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#2F6E4E]">
          <div className="text-xs text-[#555E68]">Ready for Pickup</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#2F6E4E]">
            {counts.ready}
          </div>
        </div>
        <div
          className={`px-4 py-3.5 col-span-2 sm:col-span-1 border-t-[3px] ${
            counts.delayed > 0 ? 'border-t-[#C97A2B] bg-[#FDF6EE]/50' : 'border-t-transparent'
          }`}
        >
          <div className="text-xs text-[#555E68] flex items-center gap-1">
            {counts.delayed > 0 && (
              <AlertTriangle className="w-3.5 h-3.5 text-[#C97A2B]" aria-hidden="true" />
            )}
            <span>Delayed (24h+)</span>
          </div>
          <div
            className={`mt-1 text-xl font-semibold font-mono tabular-nums ${
              counts.delayed > 0 ? 'text-[#C97A2B]' : 'text-[#1C2024]'
            }`}
          >
            {counts.delayed}
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search request ID, student, or purpose"
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#C9C6BE] rounded focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="filter-status">
            Filter by status
          </label>
          <select
            id="filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-1.5 text-sm bg-white border border-[#C9C6BE] rounded focus:outline-none focus:border-[#1E3A5F]"
          >
            <option value="All">All statuses</option>
            {REQUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value="Delayed">Delayed (24h+)</option>
          </select>

          <label className="sr-only" htmlFor="filter-doctype">
            Filter by document type
          </label>
          <select
            id="filter-doctype"
            value={docTypeFilter}
            onChange={(e) => setDocTypeFilter(e.target.value as 'All' | DocumentType)}
            className="px-3 py-1.5 text-sm bg-white border border-[#C9C6BE] rounded focus:outline-none focus:border-[#1E3A5F]"
          >
            <option value="All">All document types</option>
            {availableDocTypes.map((dt) => {
              const preset = DOCUMENT_TYPES.find((p) => p.value === dt);
              return (
                <option key={dt} value={dt}>
                  {preset ? `${preset.value} — ${preset.label}` : dt}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#E2E0DA] rounded p-8 text-sm text-[#555E68]">
          Loading document requests...
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white border border-[#E2E0DA] rounded p-8 text-sm text-[#555E68]">
          No document requests match the selected filters.
        </div>
      ) : (
        <>
          {/* Desktop dense data table */}
          <div className="hidden md:block bg-white border border-[#E2E0DA] rounded overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#E2E0DA] text-xs font-medium text-[#555E68]">
                  <th className="py-2.5 px-4">Request</th>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Document &amp; Purpose</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0DA]">
                {filteredRequests.map((req) => {
                  const delayed = isRequestDelayed(req);
                  const isEditingNote = expandedNoteId === req.id;
                  const fraud = fraudMap.get(req.id);
                  const showFraudFlag =
                    fraud && !fraud.dismissed && fraud.riskLevel !== 'low';

                  return (
                    <tr
                      key={req.id}
                      className={
                        delayed || showFraudFlag
                          ? 'bg-[#FDF6EE] hover:bg-[#FBF0E2]'
                          : 'bg-white hover:bg-[#FAF9F7]'
                      }
                    >
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="font-mono text-xs font-medium text-[#1C2024]">
                          {formatRequestCode(req.id)}
                        </div>
                        <div className="font-mono text-[11px] text-[#6B7280] mt-0.5">
                          {formatTimestamp(req.createdAt)}
                        </div>
                        {delayed && (
                          <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#9A5B1A]">
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-[#C97A2B]"
                              aria-hidden="true"
                            />
                            <span>Delayed 24h+</span>
                          </div>
                        )}
                        {showFraudFlag && (
                          <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#9A5B1A]">
                            <ShieldAlert
                              className="w-3.5 h-3.5 text-[#C97A2B]"
                              aria-hidden="true"
                            />
                            <span>
                              Anomaly: {fraud.riskLevel} ({fraud.score})
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-[#1C2024]">{req.studentName}</div>
                        <div className="font-mono text-xs text-[#555E68] mt-0.5">
                          {req.studentIdNumber}
                        </div>
                        {req.contactNumber && (
                          <div className="font-mono text-[11px] text-[#6B7280] mt-0.5">
                            {req.contactNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top max-w-xs">
                        <div className="flex items-center gap-1.5 font-medium text-[#1C2024]">
                          <FileText
                            className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{req.documentType}</span>
                          <span className="font-mono text-xs font-normal text-[#555E68]">
                            ({req.copies} {req.copies === 1 ? 'copy' : 'copies'})
                          </span>
                        </div>
                        <div className="text-xs text-[#555E68] mt-0.5 line-clamp-2">
                          {req.purpose}
                        </div>
                        {req.neededByDate && (
                          <div className="text-[11px] font-mono text-[#555E68] mt-1">
                            Needed by: {formatTimestamp(req.neededByDate).split(',')[0]}
                          </div>
                        )}
                        {req.deliveryMethod === 'representative' && (
                          <div className="text-[11px] text-[#1E3A5F] mt-1">
                            Rep: {req.representativeName}
                            {req.representativeIdNumber
                              ? ` (${req.representativeIdNumber})`
                              : ''}
                          </div>
                        )}
                        {req.supportingDocuments && req.supportingDocuments.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {req.supportingDocuments.map((file, idx) => (
                              <a
                                key={`${req.id}-doc-${idx}`}
                                href={file.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#EEF3F8] hover:bg-[#DCE7F2] text-[#1E3A5F] text-[11px] font-medium max-w-[180px]"
                              >
                                <Paperclip className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{file.fileName}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        )}
                        {req.queue && (
                          <div className="text-[11px] text-[#6B7280] mt-1">
                            Queue: {req.queue}
                          </div>
                        )}
                        {showFraudFlag && (
                          <div className="mt-2 p-2 rounded-sm bg-white/80 border border-[#C97A2B]/35 text-[11px] text-[#7C4712] space-y-1">
                            <div className="font-medium flex items-center justify-between gap-2">
                              <span>{fraud.summary}</span>
                              <button
                                type="button"
                                onClick={() => handleDismissFraud(req.id)}
                                className="text-[#1E3A5F] hover:underline shrink-0"
                              >
                                Mark reviewed
                              </button>
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <StatusIcon status={req.status} />
                          <select
                            aria-label={`Update status for ${formatRequestCode(req.id)}`}
                            value={req.status}
                            disabled={savingId === req.id}
                            onChange={(e) =>
                              handleStatusChange(req, e.target.value as RequestStatus)
                            }
                            className={`px-2.5 py-1.5 text-xs font-medium border rounded-sm focus:outline-none focus:border-[#1E3A5F] disabled:opacity-50 ${getStatusSelectClass(
                              req.status
                            )}`}
                          >
                            {REQUEST_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top min-w-[200px]">
                        {isEditingNote ? (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              maxLength={1000}
                              value={noteDrafts[req.id] ?? ''}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              placeholder="Add pickup instructions or remarks..."
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C9C6BE] rounded focus:outline-none focus:border-[#1E3A5F]"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={savingId === req.id}
                                onClick={() => handleSaveNote(req)}
                                className="px-2.5 py-1 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] text-white rounded disabled:opacity-50"
                              >
                                Save note
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedNoteId(null)}
                                className="px-2 py-1 text-xs text-[#555E68] hover:text-[#1C2024]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {req.notes ? (
                              <p className="text-xs text-[#1C2024] line-clamp-2">{req.notes}</p>
                            ) : (
                              <p className="text-xs text-[#6B7280]">No note</p>
                            )}
                            <button
                              type="button"
                              onClick={() => openNoteEditor(req)}
                              className="text-xs font-medium text-[#1E3A5F] hover:underline inline-flex items-center gap-1"
                            >
                              <MessageSquare className="w-3 h-3" aria-hidden="true" />
                              {req.notes ? 'Edit note' : 'Add note'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked card-per-row view (no horizontal scroll) */}
          <div className="md:hidden space-y-3">
            {filteredRequests.map((req) => {
              const delayed = isRequestDelayed(req);
              const isEditingNote = expandedNoteId === req.id;
              const fraud = fraudMap.get(req.id);
              const showFraudFlag =
                fraud && !fraud.dismissed && fraud.riskLevel !== 'low';

              return (
                <article
                  key={req.id}
                  className={`border rounded p-4 space-y-3 ${
                    delayed || showFraudFlag
                      ? 'bg-[#FDF6EE] border-[#C97A2B]/45'
                      : 'bg-white border-[#E2E0DA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs font-medium text-[#1C2024]">
                        {formatRequestCode(req.id)}
                      </div>
                      <div className="text-sm font-semibold text-[#1C2024] mt-0.5">
                        {req.documentType} · {req.copies}{' '}
                        {req.copies === 1 ? 'copy' : 'copies'}
                      </div>
                      <div className="text-xs text-[#555E68] mt-0.5">
                        {req.studentName} ({req.studentIdNumber})
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-[11px] text-[#6B7280]">
                        {formatTimestamp(req.createdAt)}
                      </div>
                      {delayed && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#9A5B1A]">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#C97A2B]" aria-hidden="true" />
                          <span>Delayed</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#555E68]">{req.purpose}</p>

                  {(req.contactNumber ||
                    req.deliveryMethod === 'representative' ||
                    (req.supportingDocuments && req.supportingDocuments.length > 0)) && (
                    <div className="space-y-1.5 text-xs">
                      {req.contactNumber && (
                        <div className="font-mono text-[11px] text-[#555E68]">
                          Contact: {req.contactNumber}
                        </div>
                      )}
                      {req.deliveryMethod === 'representative' && (
                        <div className="text-[11px] text-[#1E3A5F]">
                          Authorized rep: {req.representativeName}
                          {req.representativeIdNumber
                            ? ` (${req.representativeIdNumber})`
                            : ''}
                        </div>
                      )}
                      {req.supportingDocuments && req.supportingDocuments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {req.supportingDocuments.map((file, idx) => (
                            <a
                              key={`${req.id}-m-doc-${idx}`}
                              href={file.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-[#EEF3F8] text-[#1E3A5F] text-[11px] font-medium"
                            >
                              <Paperclip className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-[160px]">{file.fileName}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {showFraudFlag && (
                    <div className="p-2.5 rounded-sm bg-white/85 border border-[#C97A2B]/35 text-xs text-[#7C4712] space-y-1.5">
                      <div className="flex items-center gap-1.5 font-medium">
                        <ShieldAlert className="w-3.5 h-3.5 text-[#C97A2B] shrink-0" aria-hidden="true" />
                        <span>
                          Anomaly: {fraud.riskLevel} risk ({fraud.score}/100)
                        </span>
                      </div>
                      <p className="text-[11px]">{fraud.summary}</p>
                      <button
                        type="button"
                        onClick={() => handleDismissFraud(req.id)}
                        className="text-[11px] font-medium text-[#1E3A5F] hover:underline"
                      >
                        Mark reviewed
                      </button>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#E2E0DA] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`mobile-status-${req.id}`}
                        className="text-xs font-medium text-[#555E68] flex items-center gap-1.5"
                      >
                        <StatusIcon status={req.status} />
                        <span>Status</span>
                      </label>
                      <select
                        id={`mobile-status-${req.id}`}
                        value={req.status}
                        disabled={savingId === req.id}
                        onChange={(e) =>
                          handleStatusChange(req, e.target.value as RequestStatus)
                        }
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-[#C9C6BE] rounded focus:outline-none focus:border-[#1E3A5F]"
                      >
                        {REQUEST_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isEditingNote ? (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={noteDrafts[req.id] ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          placeholder="Add pickup instructions or remarks..."
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#C9C6BE] rounded"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={savingId === req.id}
                            onClick={() => handleSaveNote(req)}
                            className="px-3 py-1.5 text-xs font-medium bg-[#1E3A5F] text-white rounded"
                          >
                            Save note
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedNoteId(null)}
                            className="px-2 py-1.5 text-xs text-[#555E68]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="text-[#555E68]">
                          {req.notes ? `Note: ${req.notes}` : 'No registrar note'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openNoteEditor(req)}
                          className="text-[#1E3A5F] font-medium shrink-0"
                        >
                          {req.notes ? 'Edit' : 'Add note'}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
