import type { DocumentType, RequestStatus } from '../types';

export const DEFAULT_INSTITUTION_ID = 'usp-cebu';

export const ALLOWED_EMAIL_DOMAIN = '@uspf.edu.ph';

export const ALLOWED_EMAIL_DOMAINS = [
  '@uspf.edu.ph',
  '@university.edu.ph',
  '@gmail.com',
];

export const REGISTRAR_EMAILS = [
  'registrar@university.edu.ph',
  'admin@university.edu.ph',
  'registrar@uspf.edu.ph',
];

export const DOCUMENT_TYPES: {
  value: DocumentType;
  label: string;
  queue: string;
  baselineTurnaround: string;
}[] = [
  {
    value: 'TOR',
    label: 'Transcript of Records (TOR)',
    queue: 'Records & Transcripts',
    baselineTurnaround: '2 to 3 business days',
  },
  {
    value: 'COR',
    label: 'Certificate of Registration (COR)',
    queue: 'Enrollment Services',
    baselineTurnaround: '1 business day',
  },
  {
    value: 'Diploma',
    label: 'Diploma',
    queue: 'Graduation & Credentials',
    baselineTurnaround: '3 to 5 business days',
  },
  {
    value: 'Good Moral',
    label: 'Certificate of Good Moral Character',
    queue: 'Student Affairs & Certifications',
    baselineTurnaround: '1 to 2 business days',
  },
  {
    value: 'Honorable Dismissal',
    label: 'Honorable Dismissal / Transfer Credentials',
    queue: 'Records & Transcripts',
    baselineTurnaround: '2 to 4 business days',
  },
  {
    value: 'Certificate of Enrollment',
    label: 'Certificate of Enrollment',
    queue: 'Enrollment Services',
    baselineTurnaround: '1 business day',
  },
  {
    value: 'Certificate of Graduation',
    label: 'Certificate of Graduation',
    queue: 'Graduation & Credentials',
    baselineTurnaround: '2 to 3 business days',
  },
  {
    value: 'Certificate of Grades',
    label: 'Certificate of Grades / Units Earned',
    queue: 'Records & Transcripts',
    baselineTurnaround: '1 to 2 business days',
  },
  {
    value: 'CAV',
    label: 'Certification, Authentication & Verification (CAV)',
    queue: 'Graduation & Credentials',
    baselineTurnaround: '3 to 5 business days',
  },
  {
    value: 'Certification',
    label: 'General Certification (Other)',
    queue: 'General Certifications',
    baselineTurnaround: '1 to 2 business days',
  },
];

export const REQUEST_STATUSES: RequestStatus[] = [
  'Pending',
  'Processing',
  'Ready for Pickup',
  'Released',
];

export const YEAR_LEVELS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
  'Graduate',
  'Alumni',
];

export function isAllowedInstitutionalEmail(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return ALLOWED_EMAIL_DOMAINS.some((domain) => lower.endsWith(domain));
}

export function isRegistrarEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return REGISTRAR_EMAILS.includes(email.trim().toLowerCase());
}

/**
 * Matches a Firestore document's institutionId against the active institution.
 * Preserves backward compatibility for legacy documents created before multi-tenancy
 * by treating missing institutionId as DEFAULT_INSTITUTION_ID ('usp-cebu').
 */
export function matchesInstitution(
  recordInstitutionId: unknown,
  activeInstitutionId: string
): boolean {
  const normalized =
    typeof recordInstitutionId === 'string' && recordInstitutionId.trim().length > 0
      ? recordInstitutionId.trim()
      : DEFAULT_INSTITUTION_ID;
  return normalized === activeInstitutionId;
}
