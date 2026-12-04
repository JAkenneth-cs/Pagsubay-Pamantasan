import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Search,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_INSTITUTION_ID, matchesInstitution } from '../lib/constants';
import {
  parseRosterCsv,
  SAMPLE_ROSTER,
  SAMPLE_ROSTER_CSV,
  SAMPLE_STUDENTS,
} from '../data/sampleRoster';
import type { RosterRecord, StudentProfile } from '../types';

type VerificationFilter = 'all' | 'pending' | 'verified';

type RosterMatchStatus =
  | { kind: 'match'; roster: RosterRecord }
  | { kind: 'mismatch'; roster: RosterRecord; reasons: string[] }
  | { kind: 'missing' };

function evaluateRosterMatch(
  student: StudentProfile,
  rosterMap: Map<string, RosterRecord>
): RosterMatchStatus {
  const entry = rosterMap.get(student.studentId.trim().toUpperCase());
  if (!entry) return { kind: 'missing' };

  const reasons: string[] = [];
  if (entry.name.trim().toLowerCase() !== student.name.trim().toLowerCase()) {
    reasons.push(`Roster name: ${entry.name}`);
  }
  if (entry.course.trim().toLowerCase() !== student.course.trim().toLowerCase()) {
    reasons.push(`Roster course: ${entry.course}`);
  }

  if (reasons.length > 0) {
    return { kind: 'mismatch', roster: entry, reasons };
  }
  return { kind: 'match', roster: entry };
}

interface RegistrarVerificationViewProps {
  institutionId?: string;
  onPendingCountChange?: (count: number) => void;
}

export function RegistrarVerificationView({
  institutionId = DEFAULT_INSTITUTION_ID,
  onPendingCountChange,
}: RegistrarVerificationViewProps) {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [rosterMap, setRosterMap] = useState<Map<string, RosterRecord>>(new Map());
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<VerificationFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error'; message: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'students'), orderBy('createdAt', 'desc'));
    const unsubStudents = onSnapshot(
      q,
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
        onPendingCountChange?.(list.filter((s) => !s.verified).length);
        setLoading(false);
      },
      (err) => {
        setFeedback({ type: 'error', message: `Failed to load student accounts: ${err.message}` });
        setLoading(false);
      }
    );

    const unsubRoster = onSnapshot(
      collection(db, 'roster'),
      (snap) => {
        const map = new Map<string, RosterRecord>();
        snap.docs.forEach((d) => {
          const data = d.data();
          if (!matchesInstitution(data.institutionId, institutionId)) return;
          const sid = d.id.includes('__')
            ? d.id.split('__').slice(1).join('__').toUpperCase()
            : d.id.toUpperCase();
          map.set(sid, {
            institutionId: String(data.institutionId ?? DEFAULT_INSTITUTION_ID),
            studentId: sid,
            name: String(data.name ?? ''),
            course: String(data.course ?? ''),
            yearLevel: data.yearLevel ? String(data.yearLevel) : undefined,
          });
        });
        setRosterMap(map);
      },
      (err) => {
        setFeedback({ type: 'error', message: `Failed to load roster: ${err.message}` });
      }
    );

    return () => {
      unsubStudents();
      unsubRoster();
    };
  }, [institutionId, onPendingCountChange]);

  const filteredStudents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (filter === 'pending' && s.verified) return false;
      if (filter === 'verified' && !s.verified) return false;
      if (!term) return true;
      return (
        s.name.toLowerCase().includes(term) ||
        s.studentId.toLowerCase().includes(term) ||
        s.email.toLowerCase().includes(term) ||
        s.course.toLowerCase().includes(term)
      );
    });
  }, [students, filter, searchTerm]);

  const pendingCount = students.filter((s) => !s.verified).length;
  const verifiedCount = students.length - pendingCount;

  async function handleToggleVerify(student: StudentProfile, nextVerified: boolean) {
    setBusyUid(student.uid);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'students', student.uid), {
        verified: nextVerified,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to update student verification status.',
      });
    } finally {
      setBusyUid(null);
    }
  }

  async function handleAddToRosterAndVerify(student: StudentProfile) {
    setBusyUid(student.uid);
    setFeedback(null);
    try {
      const sid = student.studentId.trim().toUpperCase();
      const docKey =
        institutionId === DEFAULT_INSTITUTION_ID ? sid : `${institutionId}__${sid}`;

      await setDoc(doc(db, 'roster', docKey), {
        institutionId,
        name: student.name,
        course: student.course,
        ...(student.yearLevel ? { yearLevel: student.yearLevel } : {}),
      });

      await updateDoc(doc(db, 'students', student.uid), {
        verified: true,
      });

      setFeedback({
        type: 'info',
        message: `Added ${student.name} (${sid}) to the official roster and verified account.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to add student to roster.',
      });
    } finally {
      setBusyUid(null);
    }
  }

  async function handleCsvUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCsv(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = parseRosterCsv(text);
      if (parsed.length === 0) {
        setFeedback({
          type: 'error',
          message:
            'No valid rows found. Expected CSV columns: studentId,name,course,yearLevel.',
        });
        return;
      }

      const batch = writeBatch(db);
      for (const rec of parsed) {
        const docKey =
          institutionId === DEFAULT_INSTITUTION_ID
            ? rec.studentId
            : `${institutionId}__${rec.studentId}`;
        const ref = doc(db, 'roster', docKey);
        batch.set(ref, {
          institutionId,
          name: rec.name,
          course: rec.course,
          ...(rec.yearLevel ? { yearLevel: rec.yearLevel } : {}),
        });
      }
      await batch.commit();
      setFeedback({
        type: 'info',
        message: `Imported ${parsed.length} official roster records from ${file.name}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to import roster CSV.',
      });
    } finally {
      setUploadingCsv(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSeedDemoData() {
    setSeeding(true);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      for (const rec of SAMPLE_ROSTER) {
        const docKey =
          institutionId === DEFAULT_INSTITUTION_ID
            ? rec.studentId
            : `${institutionId}__${rec.studentId}`;
        batch.set(doc(db, 'roster', docKey), {
          institutionId,
          name: rec.name,
          course: rec.course,
          ...(rec.yearLevel ? { yearLevel: rec.yearLevel } : {}),
        });
      }
      for (const st of SAMPLE_STUDENTS) {
        const stUid =
          institutionId === DEFAULT_INSTITUTION_ID
            ? st.uid
            : `${institutionId}-${st.uid}`;
        batch.set(doc(db, 'students', stUid), {
          institutionId,
          name: st.name,
          studentId: st.studentId,
          course: st.course,
          yearLevel: st.yearLevel,
          email: st.email,
          verified: st.verified,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setFeedback({
        type: 'info',
        message: `Seeded ${SAMPLE_ROSTER.length} official roster entries and ${SAMPLE_STUDENTS.length} sample student accounts (including 2 mismatch cases for verification review).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to seed sample records.',
      });
    } finally {
      setSeeding(false);
    }
  }

  function handleDownloadSampleCsv() {
    const blob = new Blob([SAMPLE_ROSTER_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample-university-roster.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1C2024] tracking-tight">
            Student Verification
          </h1>
          <p className="mt-1 text-sm text-[#555E68]">
            Cross-check registered student accounts against the official enrollment roster
            before enabling document requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingCsv}
            className="px-3.5 py-2 text-sm font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white rounded-md flex items-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {uploadingCsv ? 'Importing CSV...' : 'Import Roster CSV'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="px-3 py-2 text-sm font-medium bg-white hover:bg-[#F7F6F3] text-[#1C2024] border border-[#C9C6BE] rounded-md flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4 text-[#555E68]" aria-hidden="true" />
            Sample CSV
          </button>
          <button
            type="button"
            onClick={handleSeedDemoData}
            disabled={seeding}
            className="px-3 py-2 text-sm font-medium bg-white hover:bg-[#F7F6F3] disabled:opacity-50 text-[#1E3A5F] border border-[#1E3A5F]/40 rounded-md flex items-center gap-1.5 transition-colors"
          >
            <Database className="w-4 h-4" aria-hidden="true" />
            {seeding ? 'Seeding...' : 'Seed demo records'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded border text-sm flex items-start gap-2.5 ${
            feedback.type === 'error'
              ? 'bg-[#FDF6EE] border-[#C97A2B]/40 text-[#7C4712]'
              : 'bg-[#EEF3F8] border-[#1E3A5F]/20 text-[#1E3A5F]'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Compact institutional summary bar */}
      <div className="bg-white border border-[#DCD9D0] rounded-sm grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E8E6E0]">
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#1E3A5F]">
          <div className="text-xs text-[#555E68]">Official roster records</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1C2024]">
            {rosterMap.size}
          </div>
        </div>
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#C97A2B]">
          <div className="text-xs text-[#555E68]">Pending verification</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#C97A2B]">
            {pendingCount}
          </div>
        </div>
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#2F6E4E]">
          <div className="text-xs text-[#555E68]">Verified students</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#2F6E4E]">
            {verifiedCount}
          </div>
        </div>
        <div className="px-4 py-3.5 border-t-[3px] border-t-[#6B7280]/40">
          <div className="text-xs text-[#555E68]">Total registered</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1C2024]">
            {students.length}
          </div>
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex border border-[#C9C6BE] rounded bg-white overflow-hidden self-start">
          {(
            [
              { id: 'all', label: `All (${students.length})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'verified', label: `Verified (${verifiedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-[#1E3A5F] text-white'
                  : 'text-[#555E68] hover:text-[#1C2024] hover:bg-[#F7F6F3]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search name, student ID, or course"
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#C9C6BE] rounded focus:outline-none focus:border-[#1E3A5F] focus:ring-1 focus:ring-[#1E3A5F]"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#E2E0DA] rounded p-8 text-sm text-[#555E68]">
          Loading student accounts...
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="bg-white border border-[#E2E0DA] rounded p-8 text-sm text-[#555E68]">
          No student accounts match the current filter. Use &ldquo;Seed demo records&rdquo;
          above to populate sample students and roster entries.
        </div>
      ) : (
        <>
          {/* Desktop data table */}
          <div className="hidden md:block bg-white border border-[#E2E0DA] rounded overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#E2E0DA] text-xs font-medium text-[#555E68]">
                  <th className="py-2.5 px-4">Student ID</th>
                  <th className="py-2.5 px-4">Student Details</th>
                  <th className="py-2.5 px-4">Roster Cross-Check</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0DA]">
                {filteredStudents.map((student) => {
                  const match = evaluateRosterMatch(student, rosterMap);
                  const isAttention = !student.verified && match.kind !== 'match';
                  return (
                    <tr
                      key={student.uid}
                      className={isAttention ? 'bg-[#FDF6EE]/60' : 'bg-white'}
                    >
                      <td className="py-3 px-4 font-mono text-xs text-[#1C2024] whitespace-nowrap align-top">
                        {student.studentId}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="font-medium text-[#1C2024]">{student.name}</div>
                        <div className="text-xs text-[#555E68] mt-0.5">
                          {student.course} · {student.yearLevel}
                        </div>
                        <div className="text-xs font-mono text-[#6B7280] mt-0.5">
                          {student.email}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        {match.kind === 'match' && (
                          <div className="flex items-start gap-1.5 text-xs text-[#2F6E4E]">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>Matches official roster</span>
                          </div>
                        )}
                        {match.kind === 'mismatch' && (
                          <div className="text-xs text-[#9A5B1A] space-y-0.5">
                            <div className="flex items-center gap-1.5 font-medium">
                              <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0" aria-hidden="true" />
                              <span>Details differ from roster</span>
                            </div>
                            {match.reasons.map((reason) => (
                              <div key={reason} className="pl-5 text-[#7C4712]">
                                {reason}
                              </div>
                            ))}
                          </div>
                        )}
                        {match.kind === 'missing' && (
                          <div className="flex items-start gap-1.5 text-xs text-[#9A5B1A]">
                            <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5" aria-hidden="true" />
                            <span>
                              {rosterMap.size === 0
                                ? 'No roster uploaded yet'
                                : 'Student ID not found in roster'}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        {student.verified ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2F6E4E]">
                            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280]">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                        {student.verified ? (
                          <div className="inline-flex items-center gap-1.5">
                            {match.kind !== 'match' && (
                              <button
                                type="button"
                                disabled={busyUid === student.uid}
                                onClick={() => handleAddToRosterAndVerify(student)}
                                className="px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] bg-[#EEF3F8] hover:bg-[#DCE7F2] disabled:opacity-50 rounded-sm inline-flex items-center gap-1"
                              >
                                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                                Add to roster
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyUid === student.uid}
                              onClick={() => handleToggleVerify(student, false)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#555E68] hover:text-[#1C2024] border border-[#C9C6BE] rounded-sm bg-white hover:bg-[#F7F6F3] disabled:opacity-50 inline-flex items-center gap-1.5"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              Revoke
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {match.kind !== 'match' && (
                              <button
                                type="button"
                                disabled={busyUid === student.uid}
                                onClick={() => handleAddToRosterAndVerify(student)}
                                className="px-2.5 py-1.5 text-xs font-medium text-[#1E3A5F] bg-[#EEF3F8] hover:bg-[#DCE7F2] disabled:opacity-50 rounded-sm inline-flex items-center gap-1"
                              >
                                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                                Add to roster &amp; verify
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyUid === student.uid}
                              onClick={() => handleToggleVerify(student, true)}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 rounded-sm inline-flex items-center gap-1.5"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              {busyUid === student.uid
                                ? 'Saving...'
                                : match.kind !== 'match'
                                  ? 'Manual verify'
                                  : 'Verify student'}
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

          {/* Mobile stacked card-per-row view */}
          <div className="md:hidden space-y-3">
            {filteredStudents.map((student) => {
              const match = evaluateRosterMatch(student, rosterMap);
              const isAttention = !student.verified && match.kind !== 'match';
              return (
                <div
                  key={student.uid}
                  className={`border rounded p-4 space-y-3 ${
                    isAttention
                      ? 'bg-[#FDF6EE]/70 border-[#C97A2B]/40'
                      : 'bg-white border-[#E2E0DA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs text-[#555E68]">
                        {student.studentId}
                      </div>
                      <div className="font-medium text-sm text-[#1C2024] mt-0.5">
                        {student.name}
                      </div>
                      <div className="text-xs text-[#555E68]">
                        {student.course} · {student.yearLevel}
                      </div>
                    </div>
                    {student.verified ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2F6E4E]">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        Verified
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-[#6B7280]">Pending</span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E2E0DA]/80 text-xs">
                    {match.kind === 'match' && (
                      <div className="flex items-center gap-1.5 text-[#2F6E4E]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Matches official roster</span>
                      </div>
                    )}
                    {match.kind === 'mismatch' && (
                      <div className="text-[#9A5B1A] space-y-0.5">
                        <div className="flex items-center gap-1.5 font-medium">
                          <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0" aria-hidden="true" />
                          <span>Details differ from roster</span>
                        </div>
                        {match.reasons.map((r) => (
                          <div key={r} className="pl-5 text-[#7C4712]">
                            {r}
                          </div>
                        ))}
                      </div>
                    )}
                    {match.kind === 'missing' && (
                      <div className="flex items-center gap-1.5 text-[#9A5B1A]">
                        <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0" aria-hidden="true" />
                        <span>Student ID not found in roster</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-1 space-y-2">
                    {match.kind !== 'match' && (
                      <button
                        type="button"
                        disabled={busyUid === student.uid}
                        onClick={() => handleAddToRosterAndVerify(student)}
                        className="w-full py-2 text-xs font-medium text-[#1E3A5F] bg-[#EEF3F8] border border-[#1E3A5F]/25 rounded-sm flex items-center justify-center gap-1.5"
                      >
                        <Database className="w-3.5 h-3.5" aria-hidden="true" />
                        {student.verified
                          ? 'Add to official roster'
                          : 'Add to roster & verify'}
                      </button>
                    )}
                    {student.verified ? (
                      <button
                        type="button"
                        disabled={busyUid === student.uid}
                        onClick={() => handleToggleVerify(student, false)}
                        className="w-full py-2 text-xs font-medium text-[#555E68] border border-[#C9C6BE] rounded-sm bg-white flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Revoke verification
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyUid === student.uid}
                        onClick={() => handleToggleVerify(student, true)}
                        className="w-full py-2 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-sm flex items-center justify-center gap-1.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        {busyUid === student.uid
                          ? 'Saving...'
                          : match.kind !== 'match'
                            ? 'Manual verify'
                            : 'Verify student'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
