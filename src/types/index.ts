export type DocumentType = string;

export type RequestStatus =
  | 'Pending'
  | 'Processing'
  | 'Ready for Pickup'
  | 'Released';

export type DeliveryMethod = 'pickup' | 'representative';

export interface SupportingDocument {
  fileName: string;
  url: string;
  uploadedAt: string;
}

export interface InstitutionConfig {
  id: string;
  name: string;
  slug: string;
  emailDomain: string;
  logoUrl?: string;
  primaryColor: string;
  documentTypes: string[];
  createdAt?: Date | null;
}

export interface StudentProfile {
  uid: string;
  institutionId: string;
  name: string;
  studentId: string;
  course: string;
  yearLevel: string;
  email: string;
  verified: boolean;
  createdAt: Date | null;
}

export interface RosterRecord {
  institutionId?: string;
  studentId: string;
  name: string;
  course: string;
  yearLevel?: string;
}

export interface DocumentRequest {
  id: string;
  institutionId: string;
  studentUid: string;
  studentName: string;
  studentIdNumber: string;
  studentEmail?: string;
  documentType: DocumentType;
  purpose: string;
  copies: number;
  status: RequestStatus;
  delayed: boolean;
  queue?: string;
  notes?: string;
  contactNumber?: string;
  neededByDate?: Date | null;
  deliveryMethod?: DeliveryMethod;
  representativeName?: string;
  representativeIdNumber?: string;
  supportingDocuments?: SupportingDocument[];
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface FraudAssessment {
  requestId: string;
  riskLevel: 'low' | 'medium' | 'high';
  score: number;
  summary: string;
  signals: string[];
  source: 'gemini' | 'rules';
  dismissed: boolean;
  analyzedAt: Date | null;
}

export type LackingDocStatus = 'Missing' | 'Submitted' | 'Cleared';

export interface LackingDocument {
  id: string;
  institutionId?: string;
  studentUid: string;
  studentName: string;
  studentIdNumber: string;
  documentName: string;
  reason: string;
  status: LackingDocStatus;
  submittedFileName?: string;
  submittedFileUrl?: string;
  studentNote?: string;
  flaggedBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface StatusHistoryEntry {
  id: string;
  status: RequestStatus;
  timestamp: Date | null;
  updatedBy: string;
  note?: string;
}
