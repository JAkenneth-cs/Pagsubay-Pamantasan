import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_INSTITUTION_ID, matchesInstitution } from '../lib/constants';
import type { LackingDocStatus, LackingDocument, StudentProfile } from '../types';

const COMMON_LACKING_REQUIREMENTS = [
  'Form 137 (SF10)',
  'PSA Birth Certificate',
  'Certificate of Good Moral Character',
  'Signed University Clearance',
  'Honorable Dismissal / Transfer Credentials',
  '2x2 Official ID Photo',
  'Valid Government / School ID Copy',
];

interface RegistrarLackingDocsViewProps {
  registrarEmail: string;
  institutionId?: string;
  onPendingLackingCountChange?: (count: number) => void;
}

export function RegistrarLackingDocsView({
  registrarEmail,
  institutionId = DEFAULT_INSTITUTION_ID,
  onPendingLackingCountChange,
}: RegistrarLackingDocsViewProps) {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [records, setRecords] = useState<LackingDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedStudentUid, setSelectedStudentUid] = useState('');
  const [documentName, setDocumentName] = useState(COMMON_LACKING_REQUIREMENTS[0]);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubStudents = onSnapshot(
      query(collection(db, 'students'), orderBy('name', 'asc')),
      (snap) => {
        const list: StudentProfile[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              institutionId: String(data.institutionId ?? DEFAULT_INSTITUTION_ID),
              name: String(data.name ?? ''),
              studentId: String(data.studentId ?? ''),
              course: String(data.course ?? ''),
              yearLevel: String(data.yearLevel ?? ''),
              email: String(data.email ?? ''),
              verified: Boolean(data.verified),
              createdAt:
                data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null,
            };
          })
          .filter((s) => matchesInstitution(s.institutionId, institutionId));
        setStudents(list);
        if (list.length > 0 && !selectedStudentUid) {
          setSelectedStudentUid(list[0].uid);
        }
      }
    );

    const unsubLacking = onSnapshot(
      query(collection(db, 'lackingDocuments'), orderBy('createdAt', 'desc')),
      (snap) => {
        const list: LackingDocument[] = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              institutionId: String(data.institutionId ?? DEFAULT_INSTITUTION_ID),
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
          .filter((r) => matchesInstitution(r.institutionId, institutionId));
        setRecords(list);
        onPendingLackingCountChange?.(
          list.filter((r) => r.status === 'Submitted').length
        );
        setLoading(false);
      },
      (err) => {
        setError(`Failed to load lacking documents: ${err.message}`);
        setLoading(false);
      }
    );

    return () => {
      unsubStudents();
      unsubLacking();
    };
  }, [institutionId, onPendingLackingCountChange, selectedStudentUid]);

  async function handleFlagLacking(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const student = students.find((s) => s.uid === selectedStudentUid);
    if (!student) {
      setError('Select a student account to flag.');
      return;
    }
    const cleanDoc = documentName.trim();
    const cleanReason = reason.trim();
    if (!cleanDoc || !cleanReason) {
      setError('Enter both the lacking document name and reason.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'lackingDocuments'), {
        institutionId,
        studentUid: student.uid,
        studentName: student.name,
        studentIdNumber: student.studentId,
        documentName: cleanDoc,
        reason: cleanReason,
        status: 'Missing',
        flaggedBy: registrarEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReason('');
      setNotice(`Flagged "${cleanDoc}" as lacking for ${student.name}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to flag lacking document.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(id: string, status: LackingDocStatus) {
    setBusyId(id);
    setError(null);
    try {
      await updateDoc(doc(db, 'lackingDocuments', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    try {
      await deleteDoc(doc(db, 'lackingDocuments', id));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1C2024] tracking-tight">
          Lacking Documents
        </h1>
        <p className="mt-1 text-sm text-[#555E68]">
          Flag missing student requirements and review submitted documents before clearing records.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-sm border border-[#C97A2B]/40 bg-[#FDF6EE] text-sm text-[#7C4712] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-sm border border-[#2F6E4E]/30 bg-[#EEF5F1] text-sm text-[#24563C] flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-[#2F6E4E] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Flag Lacking Document Form */}
      <form
        onSubmit={handleFlagLacking}
        className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#1E3A5F] rounded-sm p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
          <FileWarning className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
          <span>Flag a Lacking Requirement</span>
        </div>

        <datalist id="lacking-doc-presets">
          {COMMON_LACKING_REQUIREMENTS.map((req) => (
            <option key={req} value={req} />
          ))}
        </datalist>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="lacking-student"
              className="block text-xs font-medium text-[#555E68] mb-1"
            >
              Student
            </label>
            <select
              id="lacking-student"
              required
              value={selectedStudentUid}
              onChange={(e) => setSelectedStudentUid(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
            >
              {students.length === 0 ? (
                <option value="">No registered students</option>
              ) : (
                students.map((st) => (
                  <option key={st.uid} value={st.uid}>
                    {st.name} ({st.studentId})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="lacking-doc-name"
              className="block text-xs font-medium text-[#555E68] mb-1"
            >
              Lacking document (select or type)
            </label>
            <input
              id="lacking-doc-name"
              type="text"
              list="lacking-doc-presets"
              required
              maxLength={120}
              value={documentName}
              onChange={(e) => setDocumentName(e.target.value)}
              placeholder="e.g., Form 137, PSA Birth Certificate"
              className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div>
            <label
              htmlFor="lacking-reason"
              className="block text-xs font-medium text-[#555E68] mb-1"
            >
              Reason / Instructions
            </label>
            <input
              id="lacking-reason"
              type="text"
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Required before TOR release"
              className="w-full px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || students.length === 0}
          className="px-4 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white rounded-md inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {submitting ? 'Flagging...' : 'Flag Lacking Document'}
        </button>
      </form>

      {/* Live Lacking Documents List */}
      {loading ? (
        <div className="bg-white border border-[#DCD9D0] rounded-sm p-6 text-sm text-[#555E68]">
          Loading lacking documents...
        </div>
      ) : records.length === 0 ? (
        <div className="bg-white border border-[#DCD9D0] rounded-sm p-6 text-sm text-[#555E68]">
          No lacking documents flagged yet.
        </div>
      ) : (
        <div className="bg-white border border-[#DCD9D0] rounded-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAF9F7] border-b border-[#E2E0DA] text-xs font-medium text-[#555E68]">
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Lacking Document &amp; Reason</th>
                  <th className="py-2.5 px-4">Student Submission</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E6E0]">
                {records.map((rec) => (
                  <tr
                    key={rec.id}
                    className={
                      rec.status === 'Missing'
                        ? 'bg-[#FDF6EE]/60'
                        : rec.status === 'Submitted'
                          ? 'bg-[#EEF3F8]/40'
                          : 'bg-white'
                    }
                  >
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-[#1C2024]">{rec.studentName}</div>
                      <div className="font-mono text-xs text-[#555E68]">
                        {rec.studentIdNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-[#1C2024]">{rec.documentName}</div>
                      <div className="text-xs text-[#555E68] mt-0.5">{rec.reason}</div>
                    </td>
                    <td className="py-3 px-4 align-top text-xs">
                      {rec.submittedFileUrl ? (
                        <a
                          href={rec.submittedFileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#1E3A5F] font-medium hover:underline inline-flex items-center gap-1"
                        >
                          <span>{rec.submittedFileName || 'View uploaded file'}</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      ) : rec.studentNote ? (
                        <span className="text-[#1C2024]">{rec.studentNote}</span>
                      ) : (
                        <span className="text-[#6B7280]">Not yet submitted</span>
                      )}
                      {rec.submittedFileUrl && rec.studentNote && (
                        <div className="text-[#555E68] mt-1">{rec.studentNote}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-sm text-xs font-medium ${
                          rec.status === 'Cleared'
                            ? 'bg-[#EEF5F1] text-[#2F6E4E]'
                            : rec.status === 'Submitted'
                              ? 'bg-[#EEF3F8] text-[#1E3A5F]'
                              : 'bg-[#FDF6EE] text-[#9A5B1A] border border-[#C97A2B]/30'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap space-x-2">
                      {rec.status !== 'Cleared' ? (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => handleUpdateStatus(rec.id, 'Cleared')}
                          className="px-2.5 py-1 text-xs font-medium bg-[#2F6E4E] hover:bg-[#24563C] text-white rounded-sm disabled:opacity-50"
                        >
                          Mark Cleared
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => handleUpdateStatus(rec.id, 'Missing')}
                          className="px-2.5 py-1 text-xs font-medium bg-white border border-[#C9C6BE] text-[#555E68] rounded-sm inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() => handleDelete(rec.id)}
                        aria-label={`Delete lacking requirement ${rec.documentName}`}
                        className="p-1.5 text-[#6B7280] hover:text-[#9A5B1A] rounded-sm align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
