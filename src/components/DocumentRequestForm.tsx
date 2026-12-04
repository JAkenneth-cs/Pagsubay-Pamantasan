import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Paperclip,
  Phone,
  Plus,
  Send,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { addDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { DEFAULT_INSTITUTION_ID, DOCUMENT_TYPES } from '../lib/constants';
import { fetchDocumentEta, type EtaPredictionResult } from '../lib/aiClient';
import { triggerSilentFraudAnalysis } from '../lib/backendClient';
import { useInstitution } from '../context/InstitutionContext';
import type {
  DeliveryMethod,
  StudentProfile,
  SupportingDocument,
} from '../types';

interface UploadedFileItem {
  id: string;
  fileName: string;
  fileSize: number;
  isImage: boolean;
  previewUrl?: string;
  storagePath: string;
  url: string | null;
  progress: number;
  uploading: boolean;
  error?: string;
}

interface DocumentLineItem {
  id: string;
  documentType: string;
  copies: number;
}

interface SubmittedReceiptItem {
  requestId: string;
  requestCode: string;
  documentType: string;
  copies: number;
}

interface SubmittedReceipt {
  items: SubmittedReceiptItem[];
  deliveryMethod: DeliveryMethod;
  supportingCount: number;
}

function createDocItem(defaultType: string): DocumentLineItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    documentType: defaultType,
    copies: 1,
  };
}

interface DocumentRequestFormProps {
  profile: StudentProfile;
  onSubmitted?: () => void;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_FILES = 3;
const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

export const SUPPORTING_DOC_GUIDANCE: Record<string, string> = {
  TOR: 'Valid school ID (front and back) and clearance slip if applicable.',
  COR: 'Valid school ID or current term enrollment assessment form.',
  Diploma:
    'Valid government or school ID plus graduation clearance form (or notarized Affidavit of Loss for re-issuance).',
  'Good Moral': 'Valid school ID and Student Affairs clearance if required.',
  'Honorable Dismissal': 'Valid school ID and completed university clearance form.',
  'Transfer Credentials': 'Valid school ID and completed university clearance form.',
  'Certificate of Enrollment': 'Valid school ID for the active academic term.',
  'Certificate of Graduation': 'Valid government or school ID.',
  'Certificate of Grades': 'Valid school ID.',
  CAV: 'Valid government ID plus photocopy of TOR/Diploma to be authenticated.',
  Certification: 'Valid school ID and any supporting letter specifying the certification.',
};

function getSupportingDocGuidance(docType: string): string {
  return (
    SUPPORTING_DOC_GUIDANCE[docType.trim()] ??
    'Valid school or government-issued ID (front and back) and any relevant supporting document.'
  );
}

function resolveQueue(docType: string): string {
  const normalized = docType.trim().toLowerCase();
  const preset = DOCUMENT_TYPES.find(
    (d) =>
      d.value.toLowerCase() === normalized || d.label.toLowerCase() === normalized
  );
  return preset?.queue ?? 'General Registrar Queue';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentRequestForm({
  profile,
  onSubmitted,
}: DocumentRequestFormProps) {
  const { institution } = useInstitution();
  const institutionDocTypes =
    institution.documentTypes.length > 0
      ? institution.documentTypes
      : ['TOR', 'COR', 'Diploma', 'Certification'];

  // Section 1: Editable Contact Number
  const [contactNumber, setContactNumber] = useState('');

  // Section 2: Request Details & Purpose (supports multiple documents + custom typing)
  const [docItems, setDocItems] = useState<DocumentLineItem[]>(() => [
    createDocItem(institutionDocTypes[0]),
  ]);
  const [purpose, setPurpose] = useState('');
  const [neededByDate, setNeededByDate] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('pickup');
  const [representativeName, setRepresentativeName] = useState('');
  const [representativeIdNumber, setRepresentativeIdNumber] = useState('');

  // Section 3: Supporting Documents
  const [uploads, setUploads] = useState<UploadedFileItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Touched state for inline field validation
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);

  const primaryDocType = docItems[0]?.documentType.trim() || institutionDocTypes[0];

  // Sync default documentType only when switching to a different institution
  useEffect(() => {
    setDocItems([createDocItem(institutionDocTypes[0])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [institution.slug]);

  // Live ETA estimate
  const [eta, setEta] = useState<EtaPredictionResult | null>(null);
  const [etaLoading, setEtaLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setEtaLoading(true);
      fetchDocumentEta(primaryDocType).then((result) => {
        if (!cancelled) {
          setEta(result);
          setEtaLoading(false);
        }
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [primaryDocType]);

  function updateDocItem(id: string, patch: Partial<DocumentLineItem>) {
    setDocItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }

  function addDocItem() {
    setDocItems((prev) => [...prev, createDocItem('')]);
  }

  function removeDocItem(id: string) {
    setDocItems((prev) => (prev.length > 1 ? prev.filter((i) => i.id !== id) : prev));
  }

  // Inline Validation Rules
  const contactClean = contactNumber.trim();
  const contactError = !contactClean
    ? 'Contact number is required.'
    : !/^[0-9+\-\s()]{7,20}$/.test(contactClean)
      ? 'Enter a valid mobile or phone number (7–20 digits).'
      : null;

  const docItemErrors = docItems.map((item) => {
    const clean = item.documentType.trim();
    const num = Math.floor(Number(item.copies));
    return {
      docType: !clean
        ? 'Select or type a document name.'
        : clean.length > 120
          ? 'Document name must be 120 characters or fewer.'
          : null,
      copies:
        !Number.isFinite(num) || num < 1 || num > 10
          ? 'Copies must be between 1 and 10.'
          : null,
    };
  });

  const hasDocItemErrors = docItemErrors.some((e) => e.docType || e.copies);

  const purposeClean = purpose.trim();
  const purposeError = !purposeClean
    ? 'Purpose is required.'
    : purposeClean.length < 5
      ? 'Provide a brief, specific purpose (at least 5 characters).'
      : null;

  const repNameError =
    deliveryMethod === 'representative' && !representativeName.trim()
      ? 'Representative full name is required.'
      : null;

  const repIdError =
    deliveryMethod === 'representative' && !representativeIdNumber.trim()
      ? 'Representative valid ID number is required.'
      : null;

  const anyUploading = uploads.some((u) => u.uploading);
  const hasUploadErrors = uploads.some((u) => Boolean(u.error));

  const isFormValid =
    !contactError &&
    !hasDocItemErrors &&
    !purposeError &&
    !repNameError &&
    !repIdError &&
    !anyUploading &&
    !hasUploadErrors;

  function markTouched(field: string) {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }

  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_FILES - uploads.length;
    if (remainingSlots <= 0) {
      setUploadError(`You can attach up to ${MAX_FILES} supporting files.`);
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    if (selectedFiles.length > remainingSlots) {
      setUploadError(`Only ${MAX_FILES} files maximum are allowed per request.`);
    }

    const instId = institution.slug || profile.institutionId || DEFAULT_INSTITUTION_ID;

    for (const file of filesToProcess) {
      if (!ACCEPTED_MIME_TYPES.has(file.type)) {
        setUploadError(
          `"${file.name}" is not supported. Upload .jpg, .png, or .pdf files only.`
        );
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 5MB per-file limit.`);
        continue;
      }

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const isImage = file.type.startsWith('image/');
      const previewUrl = isImage ? URL.createObjectURL(file) : undefined;
      const storagePath = `supportingDocuments/${instId}/${profile.uid}/${id}-${file.name}`;

      const newItem: UploadedFileItem = {
        id,
        fileName: file.name,
        fileSize: file.size,
        isImage,
        previewUrl,
        storagePath,
        url: null,
        progress: 0,
        uploading: true,
      };

      setUploads((prev) => [...prev, newItem]);

      const storageRef = ref(storage, storagePath);
      const task = uploadBytesResumable(storageRef, file);

      task.on(
        'state_changed',
        (snapshot) => {
          const pct = Math.round(
            (snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes)) * 100
          );
          setUploads((prev) =>
            prev.map((u) => (u.id === id ? { ...u, progress: pct } : u))
          );
        },
        (err) => {
          setUploads((prev) =>
            prev.map((u) =>
              u.id === id
                ? {
                    ...u,
                    uploading: false,
                    error: `Upload failed: ${err.message}. Remove and try again.`,
                  }
                : u
            )
          );
        },
        async () => {
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            setUploads((prev) =>
              prev.map((u) =>
                u.id === id
                  ? { ...u, url: downloadUrl, progress: 100, uploading: false }
                  : u
              )
            );
          } catch {
            setUploads((prev) =>
              prev.map((u) =>
                u.id === id
                  ? {
                      ...u,
                      uploading: false,
                      error: 'Could not retrieve file URL. Remove and re-upload.',
                    }
                  : u
              )
            );
          }
        }
      );
    }
  }

  async function handleRemoveUpload(item: UploadedFileItem) {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setUploads((prev) => prev.filter((u) => u.id !== item.id));
    if (item.url) {
      try {
        await deleteObject(ref(storage, item.storagePath));
      } catch {
        // Non-blocking cleanup
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({
      contactNumber: true,
      documentType: true,
      copies: true,
      purpose: true,
      representativeName: true,
      representativeIdNumber: true,
    });
    setSubmitError(null);

    if (!isFormValid) return;

    const supportingDocuments: SupportingDocument[] = uploads
      .filter((u) => Boolean(u.url))
      .map((u) => ({
        fileName: u.fileName,
        url: u.url!,
        uploadedAt: new Date().toISOString(),
      }));

    const neededByTimestamp = neededByDate
      ? Timestamp.fromDate(new Date(`${neededByDate}T00:00:00`))
      : null;

    const instId = institution.slug || profile.institutionId || DEFAULT_INSTITUTION_ID;

    setSubmitting(true);
    try {
      const submittedAtIso = new Date().toISOString();
      const createdEntries = await Promise.all(
        docItems.map(async (item) => {
          const cleanDoc = item.documentType.trim();
          const cleanCopies = Math.floor(Number(item.copies));
          const docRef = await addDoc(collection(db, 'requests'), {
            institutionId: instId,
            studentUid: profile.uid,
            studentName: profile.name,
            studentIdNumber: profile.studentId,
            studentEmail: profile.email,
            contactNumber: contactClean,
            documentType: cleanDoc,
            purpose: purposeClean,
            copies: cleanCopies,
            neededByDate: neededByTimestamp,
            deliveryMethod,
            ...(deliveryMethod === 'representative'
              ? {
                  representativeName: representativeName.trim(),
                  representativeIdNumber: representativeIdNumber.trim(),
                }
              : {}),
            supportingDocuments,
            status: 'Pending',
            delayed: false,
            queue: resolveQueue(cleanDoc),
            notes: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          // Silently trigger backend fraud/anomaly check (unchanged Part 3 flow)
          triggerSilentFraudAnalysis({
            requestId: docRef.id,
            studentUid: profile.uid,
            documentType: cleanDoc,
            copies: cleanCopies,
            purpose: purposeClean,
            submittedAtIso,
          });

          return {
            requestId: docRef.id,
            requestCode: `REQ-${docRef.id.slice(0, 6).toUpperCase()}`,
            documentType: cleanDoc,
            copies: cleanCopies,
          };
        })
      );

      setReceipt({
        items: createdEntries,
        deliveryMethod,
        supportingCount: supportingDocuments.length,
      });

      // Reset form fields for next request
      setDocItems([createDocItem(institutionDocTypes[0])]);
      setPurpose('');
      setNeededByDate('');
      setDeliveryMethod('pickup');
      setRepresentativeName('');
      setRepresentativeIdNumber('');
      setUploads([]);
      setTouched({});
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to submit request. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Step 10: Post-submission confirmation state
  if (receipt) {
    return (
      <section
        aria-labelledby="request-confirmed-heading"
        className="bg-white border border-[#DCD9D0] border-t-[3px] border-t-[#2F6E4E] rounded-md overflow-hidden"
      >
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="w-6 h-6 text-[#2F6E4E] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h1
                id="request-confirmed-heading"
                className="text-lg font-semibold text-[#1C2024]"
              >
                Document request submitted
              </h1>
              <p className="mt-1 text-sm text-[#555E68] leading-relaxed">
                Your request has been queued with the {institution.name} Registrar Office.
                Keep your reference number below for pickup.
              </p>
            </div>
          </div>

          <div className="p-4 bg-[#FAF9F7] border border-[#E2E0DA] rounded-sm space-y-3 text-sm">
            <div className="space-y-2">
              {receipt.items.map((item) => (
                <div
                  key={item.requestId}
                  className="flex items-center justify-between gap-2 pb-2 border-b border-[#E8E6E0] last:border-b-0 last:pb-0"
                >
                  <span className="font-medium text-[#1C2024]">
                    {item.documentType} ({item.copies}{' '}
                    {item.copies === 1 ? 'copy' : 'copies'})
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#1E3A5F]">
                    {item.requestCode}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[#E2E0DA] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#555E68]">
              <div>
                Claiming:{' '}
                <span className="text-[#1C2024] font-medium">
                  {receipt.deliveryMethod === 'representative'
                    ? 'Authorized representative pickup'
                    : 'Pick up in person'}
                </span>
              </div>
              <div>
                Supporting files:{' '}
                <span className="font-mono text-[#1C2024]">
                  {receipt.supportingCount} attached
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                onSubmitted?.();
              }}
              style={{ backgroundColor: institution.primaryColor }}
              className="px-4 py-2.5 text-white text-sm font-medium rounded-md inline-flex items-center gap-2 transition-opacity hover:opacity-95"
            >
              <span>View in My Requests</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="px-4 py-2.5 bg-white hover:bg-[#F7F6F3] text-[#1C2024] border border-[#C9C6BE] text-sm font-medium rounded-md transition-colors"
            >
              Submit another request
            </button>
          </div>
        </div>
      </section>
    );
  }

  const todayIso = new Date().toISOString().split('T')[0];

  return (
    <section
      aria-labelledby="request-form-heading"
      className="bg-white border border-[#DCD9D0] rounded-md overflow-hidden"
    >
      <div
        className="px-5 py-4 text-white flex items-center gap-2.5"
        style={{ backgroundColor: institution.primaryColor }}
      >
        <div className="w-8 h-8 rounded-sm bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
          <FileText className="w-4 h-4 text-white" aria-hidden="true" />
        </div>
        <div>
          <h1
            id="request-form-heading"
            className="text-base font-semibold tracking-tight leading-tight"
          >
            Request a Document
          </h1>
          <p className="text-xs text-white/80 mt-0.5">
            {institution.name} · Complete all three sections below.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="divide-y divide-[#E6E4DD]">
        {submitError && (
          <div className="px-5 pt-5">
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-sm border border-[#C97A2B]/40 bg-[#FDF6EE] text-sm text-[#7C4712]"
            >
              <AlertTriangle
                className="w-4 h-4 text-[#C97A2B] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          </div>
        )}

        {/* SECTION 1: Personal & Academic Details */}
        <fieldset className="p-5 sm:p-6 space-y-4">
          <legend className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
            <User className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
            <span>1. Personal &amp; Academic Details</span>
          </legend>
          <p className="text-xs text-[#555E68] -mt-2">
            Auto-filled from your verified student profile. Provide an active contact number for registrar follow-up.
          </p>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="req-full-name"
                className="block text-xs font-medium text-[#555E68] mb-1"
              >
                Full name
              </label>
              <input
                id="req-full-name"
                type="text"
                readOnly
                value={profile.name}
                className="w-full px-3 py-2 text-sm bg-[#F7F6F3] text-[#3C444D] border border-[#E2E0DA] rounded-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="req-student-id"
                className="block text-xs font-medium text-[#555E68] mb-1"
              >
                Student ID number
              </label>
              <input
                id="req-student-id"
                type="text"
                readOnly
                value={profile.studentId}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F7F6F3] text-[#3C444D] border border-[#E2E0DA] rounded-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="req-course"
                className="block text-xs font-medium text-[#555E68] mb-1"
              >
                Course / Program
              </label>
              <input
                id="req-course"
                type="text"
                readOnly
                value={profile.course}
                className="w-full px-3 py-2 text-sm bg-[#F7F6F3] text-[#3C444D] border border-[#E2E0DA] rounded-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="req-year-level"
                className="block text-xs font-medium text-[#555E68] mb-1"
              >
                Year level
              </label>
              <input
                id="req-year-level"
                type="text"
                readOnly
                value={profile.yearLevel}
                className="w-full px-3 py-2 text-sm bg-[#F7F6F3] text-[#3C444D] border border-[#E2E0DA] rounded-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="req-email"
                className="block text-xs font-medium text-[#555E68] mb-1"
              >
                Verified email
              </label>
              <input
                id="req-email"
                type="email"
                readOnly
                value={profile.email}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F7F6F3] text-[#3C444D] border border-[#E2E0DA] rounded-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="req-contact"
                className="block text-xs font-medium text-[#1C2024] mb-1 flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-[#555E68]" aria-hidden="true" />
                <span>Contact number *</span>
              </label>
              <input
                id="req-contact"
                type="tel"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                onBlur={() => markTouched('contactNumber')}
                placeholder="e.g. 0917 123 4567"
                className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                  touched.contactNumber && contactError
                    ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                    : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                }`}
              />
              {touched.contactNumber && contactError && (
                <p className="mt-1 text-xs text-[#9A5B1A]">{contactError}</p>
              )}
            </div>
          </div>
        </fieldset>

        {/* SECTION 2: Request Details & Purpose */}
        <fieldset className="p-5 sm:p-6 space-y-4">
          <legend className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
            <FileText className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
            <span>2. Request Details &amp; Purpose</span>
          </legend>

          <datalist id="institution-document-types">
            {institutionDocTypes.map((dt) => {
              const preset = DOCUMENT_TYPES.find((p) => p.value === dt);
              return (
                <option key={dt} value={dt}>
                  {preset ? preset.label : dt}
                </option>
              );
            })}
          </datalist>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#1C2024]">
                Documents requested ({docItems.length}) *
              </span>
              <button
                type="button"
                onClick={addDocItem}
                className="px-2.5 py-1 text-xs font-medium text-[#1E3A5F] bg-[#EEF3F8] hover:bg-[#DCE7F2] rounded-sm inline-flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add another document
              </button>
            </div>

            {docItems.map((item, idx) => {
              const itemErr = docItemErrors[idx];
              const docTouched = touched[`doc-${item.id}`] || touched.documentType;
              const copyTouched = touched[`copies-${item.id}`] || touched.copies;

              return (
                <div
                  key={item.id}
                  className="p-3.5 bg-[#FAF9F7] border border-[#E2E0DA] rounded-sm space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`req-doc-type-${item.id}`}
                      className="text-xs font-medium text-[#1C2024]"
                    >
                      Document #{idx + 1} (select or type custom document) *
                    </label>
                    {docItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDocItem(item.id)}
                        aria-label={`Remove document #${idx + 1}`}
                        className="p-1 text-[#6B7280] hover:text-[#9A5B1A] hover:bg-[#FDF6EE] rounded-sm transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <input
                    id={`req-doc-type-${item.id}`}
                    type="text"
                    list="institution-document-types"
                    required
                    maxLength={120}
                    value={item.documentType}
                    onChange={(e) =>
                      updateDocItem(item.id, { documentType: e.target.value })
                    }
                    onBlur={() => markTouched(`doc-${item.id}`)}
                    placeholder="Select from list or type any document (e.g. TOR, Honorable Dismissal...)"
                    className={`w-full px-3 py-2 text-sm bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                      docTouched && itemErr?.docType
                        ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                        : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                    }`}
                  />
                  {docTouched && itemErr?.docType && (
                    <p className="text-xs text-[#9A5B1A]">{itemErr.docType}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#6B7280] mr-0.5">
                      Quick select:
                    </span>
                    {institutionDocTypes.map((dt) => {
                      const selected =
                        item.documentType.trim().toLowerCase() === dt.toLowerCase();
                      return (
                        <button
                          key={dt}
                          type="button"
                          onClick={() => {
                            updateDocItem(item.id, { documentType: dt });
                            markTouched(`doc-${item.id}`);
                          }}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-sm border transition-colors ${
                            selected
                              ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                              : 'bg-white text-[#4A525A] border-[#D3D0C8] hover:border-[#1E3A5F]'
                          }`}
                        >
                          {dt}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor={`req-copies-${item.id}`}
                      className="block text-xs font-medium text-[#555E68] mb-1"
                    >
                      Number of copies (1–10) *
                    </label>
                    <input
                      id={`req-copies-${item.id}`}
                      type="number"
                      min={1}
                      max={10}
                      required
                      value={item.copies}
                      onChange={(e) =>
                        updateDocItem(item.id, { copies: Number(e.target.value) })
                      }
                      onBlur={() => markTouched(`copies-${item.id}`)}
                      className={`w-28 px-3 py-1.5 text-sm font-mono bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                        copyTouched && itemErr?.copies
                          ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                          : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                      }`}
                    />
                    {copyTouched && itemErr?.copies && (
                      <p className="mt-1 text-xs text-[#9A5B1A]">{itemErr.copies}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-3.5 py-2.5 rounded-sm bg-[#F7F6F3] border border-[#E2E0DA] border-l-[3px] border-l-[#1E3A5F] flex items-start gap-2.5 text-xs text-[#555E68]">
            <Clock className="w-4 h-4 text-[#1E3A5F] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="leading-relaxed">
              <span className="font-medium text-[#1C2024]">Estimated turnaround: </span>
              {etaLoading ? (
                <span>Calculating estimate for {primaryDocType}...</span>
              ) : (
                <span>{eta?.estimate ?? 'Estimate unavailable.'}</span>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="req-purpose"
              className="block text-xs font-medium text-[#1C2024] mb-1"
            >
              Purpose *
            </label>
            <textarea
              id="req-purpose"
              rows={3}
              required
              maxLength={500}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              onBlur={() => markTouched('purpose')}
              placeholder="e.g. Employment application at [Company], Board exam requirement, Transfer to another school"
              className={`w-full px-3 py-2 text-sm bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                touched.purpose && purposeError
                  ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                  : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
              }`}
            />
            {touched.purpose && purposeError && (
              <p className="mt-1 text-xs text-[#9A5B1A]">{purposeError}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="req-needed-by"
              className="block text-xs font-medium text-[#1C2024] mb-1 flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-[#555E68]" aria-hidden="true" />
              <span>Needed by date (optional)</span>
            </label>
            <input
              id="req-needed-by"
              type="date"
              min={todayIso}
              value={neededByDate}
              onChange={(e) => setNeededByDate(e.target.value)}
              className="w-full sm:w-56 px-3 py-2 text-sm font-mono bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          {/* Delivery / claiming method */}
          <div className="space-y-2.5 pt-1">
            <span className="block text-xs font-medium text-[#1C2024]">
              Delivery / claiming method *
            </span>
            <div className="space-y-2">
              <label
                className={`flex items-start gap-2.5 p-3 rounded-sm border cursor-pointer transition-colors ${
                  deliveryMethod === 'pickup'
                    ? 'bg-[#EEF3F8]/70 border-[#1E3A5F]/50'
                    : 'bg-white border-[#E2E0DA]'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value="pickup"
                  checked={deliveryMethod === 'pickup'}
                  onChange={() => setDeliveryMethod('pickup')}
                  className="mt-0.5 accent-[#1E3A5F]"
                />
                <div className="text-xs">
                  <div className="font-medium text-[#1C2024]">Pick up in person</div>
                  <div className="text-[#555E68] mt-0.5">
                    Claim directly at Registrar Windows 1–4 with your valid school or government ID.
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-sm border cursor-pointer transition-colors ${
                  deliveryMethod === 'representative'
                    ? 'bg-[#EEF3F8]/70 border-[#1E3A5F]/50'
                    : 'bg-white border-[#E2E0DA]'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value="representative"
                  checked={deliveryMethod === 'representative'}
                  onChange={() => setDeliveryMethod('representative')}
                  className="mt-0.5 accent-[#1E3A5F]"
                />
                <div className="text-xs">
                  <div className="font-medium text-[#1C2024]">
                    Authorized representative pickup
                  </div>
                  <div className="text-[#555E68] mt-0.5">
                    Representative must present a signed authorization letter, photocopy of your ID, and their own valid ID.
                  </div>
                </div>
              </label>
            </div>

            {deliveryMethod === 'representative' && (
              <div className="p-4 bg-[#FAF9F7] border border-[#E2E0DA] rounded-sm space-y-3">
                <div>
                  <label
                    htmlFor="rep-name"
                    className="block text-xs font-medium text-[#1C2024] mb-1"
                  >
                    Representative&apos;s full name *
                  </label>
                  <input
                    id="rep-name"
                    type="text"
                    required
                    maxLength={120}
                    value={representativeName}
                    onChange={(e) => setRepresentativeName(e.target.value)}
                    onBlur={() => markTouched('representativeName')}
                    placeholder="e.g. Juan Dela Cruz"
                    className={`w-full px-3 py-2 text-sm bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                      touched.representativeName && repNameError
                        ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                        : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                    }`}
                  />
                  {touched.representativeName && repNameError && (
                    <p className="mt-1 text-xs text-[#9A5B1A]">{repNameError}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="rep-id"
                    className="block text-xs font-medium text-[#1C2024] mb-1"
                  >
                    Representative&apos;s valid ID number *
                  </label>
                  <input
                    id="rep-id"
                    type="text"
                    required
                    maxLength={60}
                    value={representativeIdNumber}
                    onChange={(e) => setRepresentativeIdNumber(e.target.value)}
                    onBlur={() => markTouched('representativeIdNumber')}
                    placeholder="e.g. PhilSys / Driver's License / Passport No."
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-sm focus:outline-none focus:ring-1 ${
                      touched.representativeIdNumber && repIdError
                        ? 'border-[#C97A2B] focus:border-[#C97A2B] focus:ring-[#C97A2B]'
                        : 'border-[#C9C6BE] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]'
                    }`}
                  />
                  {touched.representativeIdNumber && repIdError && (
                    <p className="mt-1 text-xs text-[#9A5B1A]">{repIdError}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </fieldset>

        {/* SECTION 3: Supporting Documents */}
        <fieldset className="p-5 sm:p-6 space-y-4">
          <legend className="flex items-center gap-2 text-sm font-semibold text-[#1C2024]">
            <Paperclip className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
            <span>3. Supporting Documents</span>
          </legend>

          <p className="text-xs text-[#555E68] leading-relaxed -mt-2">
            <span className="font-medium text-[#1C2024]">
              Typically needed for {primaryDocType}:{' '}
            </span>
            {getSupportingDocGuidance(primaryDocType)}
          </p>

          <div>
            <label
              className={`flex flex-col items-center justify-center gap-1.5 px-4 py-5 border border-dashed rounded-sm text-center cursor-pointer transition-colors ${
                uploads.length >= MAX_FILES
                  ? 'border-[#E2E0DA] bg-[#F7F6F3] text-[#8C949E] cursor-not-allowed'
                  : 'border-[#C9C6BE] bg-[#FAF9F7] hover:border-[#1E3A5F] hover:bg-[#EEF3F8]/40 text-[#555E68]'
              }`}
            >
              <Upload className="w-5 h-5 text-[#1E3A5F]" aria-hidden="true" />
              <span className="text-xs font-medium text-[#1C2024]">
                {uploads.length >= MAX_FILES
                  ? `Maximum ${MAX_FILES} files attached`
                  : 'Click to upload supporting documents'}
              </span>
              <span className="text-[11px] text-[#6B7280]">
                JPG, PNG, or PDF · Max 5MB per file · Up to {MAX_FILES} files ({uploads.length}/
                {MAX_FILES})
              </span>
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.pdf"
                disabled={uploads.length >= MAX_FILES}
                onChange={handleFileSelect}
                className="sr-only"
              />
            </label>
            {uploadError && (
              <p className="mt-1.5 text-xs text-[#9A5B1A]">{uploadError}</p>
            )}
          </div>

          {uploads.length > 0 && (
            <ul className="space-y-2.5">
              {uploads.map((item) => (
                <li
                  key={item.id}
                  className="p-3 bg-[#FAF9F7] border border-[#E2E0DA] rounded-sm space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.isImage && item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.fileName}
                          className="w-10 h-10 rounded-sm object-cover border border-[#DCD9D0] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-sm bg-white border border-[#DCD9D0] flex items-center justify-center shrink-0">
                          <FileText
                            className="w-4 h-4 text-[#1E3A5F]"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#1C2024] truncate">
                          {item.fileName}
                        </div>
                        <div className="font-mono text-[11px] text-[#6B7280]">
                          {formatBytes(item.fileSize)}
                          {item.uploading
                            ? ` · Uploading ${item.progress}%`
                            : item.url
                              ? ' · Uploaded'
                              : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveUpload(item)}
                      aria-label={`Remove ${item.fileName}`}
                      className="p-1.5 text-[#6B7280] hover:text-[#9A5B1A] hover:bg-[#FDF6EE] rounded-sm transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {item.uploading && (
                    <div className="h-1.5 w-full bg-[#E2E0DA] rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A5F] transition-all duration-200"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}

                  {item.error && (
                    <p className="text-xs text-[#9A5B1A]">{item.error}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        {/* Submit Footer */}
        <div className="px-5 sm:px-6 py-4 bg-[#FAF9F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs text-[#6B7280]">
            {anyUploading
              ? 'Wait for file uploads to complete before submitting.'
              : !isFormValid
                ? 'Fill in all required fields (*) to enable submission.'
                : 'Ready to submit to the Registrar Office.'}
          </span>
          <button
            type="submit"
            disabled={submitting || !isFormValid}
            style={{ backgroundColor: institution.primaryColor }}
            className="w-full sm:w-auto px-5 py-2.5 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium rounded-md inline-flex items-center justify-center gap-2 transition-opacity shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            {submitting
              ? 'Submitting...'
              : docItems.length > 1
                ? `Submit ${docItems.length} Requests`
                : 'Submit Request'}
          </button>
        </div>
      </form>
    </section>
  );
}
