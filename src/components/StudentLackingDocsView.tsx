import { useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Send,
  Upload,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import type { LackingDocument, StudentProfile } from '../types';

interface StudentLackingDocsViewProps {
  profile: StudentProfile;
  items: LackingDocument[];
  loading: boolean;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB

export function StudentLackingDocsView({
  profile,
  items,
  loading,
}: StudentLackingDocsViewProps) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleFileChange(docId: string, e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setFiles((prev) => ({ ...prev, [docId]: null }));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('File size must be 5MB or smaller.');
      return;
    }
    setFiles((prev) => ({ ...prev, [docId]: file }));
  }

  async function handleSubmitLacking(item: LackingDocument) {
    setError(null);
    setNotice(null);

    const file = files[item.id] ?? null;
    const note = (notes[item.id] ?? '').trim();

    if (!file && !note) {
      setError('Upload a file (PDF/JPG/PNG) or enter a submission note before submitting.');
      return;
    }

    setBusyId(item.id);
    try {
      let submittedFileName = item.submittedFileName ?? '';
      let submittedFileUrl = item.submittedFileUrl ?? '';

      if (file) {
        try {
          const storageRef = ref(
            storage,
            `lackingDocuments/${profile.uid}/${item.id}/${Date.now()}-${file.name}`
          );
          await uploadBytes(storageRef, file);
          submittedFileUrl = await getDownloadURL(storageRef);
          submittedFileName = file.name;
        } catch {
          // If Firebase Storage is not enabled on the project yet, fall back to filename + note
          submittedFileName = file.name;
          if (!note) {
            setError(
              'File upload storage is not enabled yet. Enter a short submission note (e.g. "Submitted at Window 2") to mark it submitted.'
            );
            setBusyId(null);
            return;
          }
        }
      }

      await updateDoc(doc(db, 'lackingDocuments', item.id), {
        status: 'Submitted',
        ...(submittedFileName ? { submittedFileName } : {}),
        ...(submittedFileUrl ? { submittedFileUrl } : {}),
        studentNote: note || `Uploaded ${submittedFileName}`,
        updatedAt: serverTimestamp(),
      });

      setFiles((prev) => ({ ...prev, [item.id]: null }));
      setNotes((prev) => ({ ...prev, [item.id]: '' }));
      setNotice(`Submitted "${item.documentName}" for registrar review.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit lacking document.'
      );
    } finally {
      setBusyId(null);
    }
  }

  const missingCount = items.filter((i) => i.status === 'Missing').length;

  return (
    <section aria-labelledby="lacking-docs-heading" className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h2
            id="lacking-docs-heading"
            className="text-base font-semibold text-[#1C2024]"
          >
            Lacking Documents
          </h2>
          <p className="text-xs text-[#555E68] mt-0.5">
            Missing requirements flagged by the Office of the University Registrar.
          </p>
        </div>
        <span className="font-mono text-xs text-[#6B7280]">
          {missingCount} missing
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-sm border border-[#C97A2B]/40 bg-[#FDF6EE] text-xs text-[#7C4712] flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-sm border border-[#2F6E4E]/30 bg-[#EEF5F1] text-xs text-[#24563C] flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#2F6E4E] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#DCD9D0] rounded-sm p-6 text-sm text-[#555E68]">
          Loading lacking requirements...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#DCD9D0] border-l-[3px] border-l-[#2F6E4E] rounded-sm p-5 flex items-start gap-3">
          <CheckCircle2
            className="w-5 h-5 text-[#2F6E4E] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <div className="text-sm font-semibold text-[#1C2024]">
              No lacking documents on your record
            </div>
            <p className="text-xs text-[#555E68] mt-0.5">
              If the Registrar flags a missing requirement (such as Form 137, PSA Birth Certificate, or Clearance), it will appear here for you to upload.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => {
            const isMissing = item.status === 'Missing';
            const selectedFile = files[item.id] ?? null;

            return (
              <article
                key={item.id}
                className={`bg-white border border-[#DCD9D0] border-l-[3px] rounded-sm p-5 space-y-3 ${
                  isMissing
                    ? 'border-l-[#C97A2B]'
                    : item.status === 'Cleared'
                      ? 'border-l-[#2F6E4E]'
                      : 'border-l-[#1E3A5F]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {isMissing ? (
                      <FileWarning
                        className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="w-4 h-4 text-[#2F6E4E] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <h3 className="text-sm font-semibold text-[#1C2024]">
                        {item.documentName}
                      </h3>
                      <p className="text-xs text-[#555E68] mt-0.5">{item.reason}</p>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs px-2 py-0.5 rounded-sm font-medium shrink-0 ${
                      item.status === 'Cleared'
                        ? 'bg-[#EEF5F1] text-[#2F6E4E]'
                        : item.status === 'Submitted'
                          ? 'bg-[#EEF3F8] text-[#1E3A5F]'
                          : 'bg-[#FDF6EE] text-[#9A5B1A]'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                {isMissing ? (
                  <div className="pt-3 border-t border-[#E8E6E0] space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-[#555E68] mb-1">
                        Upload document (.pdf, .jpg, .png — max 5MB)
                      </label>
                      <label className="flex items-center justify-between gap-2 px-3 py-2 border border-dashed border-[#C9C6BE] hover:border-[#1E3A5F] rounded-sm bg-[#FAF9F7] cursor-pointer text-xs">
                        <span className="inline-flex items-center gap-2 text-[#1C2024] truncate">
                          <Upload className="w-3.5 h-3.5 text-[#1E3A5F] shrink-0" aria-hidden="true" />
                          <span>
                            {selectedFile ? selectedFile.name : 'Choose file to upload'}
                          </span>
                        </span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png"
                          onChange={(e) => handleFileChange(item.id, e)}
                          className="sr-only"
                        />
                      </label>
                    </div>

                    <div>
                      <label
                        htmlFor={`lacking-note-${item.id}`}
                        className="block text-xs font-medium text-[#555E68] mb-1"
                      >
                        Note for registrar (optional)
                      </label>
                      <input
                        id={`lacking-note-${item.id}`}
                        type="text"
                        maxLength={500}
                        value={notes[item.id] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="e.g., Scanned copy attached or submitted hard copy at Window 1"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleSubmitLacking(item)}
                      className="px-4 py-2 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white rounded-md inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      {busyId === item.id ? 'Submitting...' : 'Submit Document'}
                    </button>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-[#E8E6E0] text-xs text-[#555E68] space-y-1">
                    {item.submittedFileUrl && (
                      <a
                        href={item.submittedFileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#1E3A5F] font-medium hover:underline inline-flex items-center gap-1"
                      >
                        <span>{item.submittedFileName || 'Submitted file'}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                    {item.studentNote && <div>Your note: {item.studentNote}</div>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
