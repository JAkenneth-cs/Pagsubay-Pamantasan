import {
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  type QuerySnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  DEFAULT_INSTITUTION_ID,
  DOCUMENT_TYPES,
  matchesInstitution,
} from './constants';
import type { DocumentType, RequestStatus } from '../types';

export interface DocumentTypeMetric {
  documentType: DocumentType;
  label: string;
  totalCount: number;
  pendingCount: number;
  processingCount: number;
  completedCount: number;
  delayedCount: number;
  avgCompletionHours: number | null;
}

export interface AnalyticsSummary {
  totalRequests: number;
  activeRequests: number;
  completedRequests: number;
  delayedRequests: number;
  overallAvgHours: number | null;
  byDocumentType: DocumentTypeMetric[];
  updatedAt: Date;
}

export function formatDurationHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return 'No completed data';
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} min`;
  }
  if (hours < 48) {
    return `${hours.toFixed(1)} hrs`;
  }
  return `${(hours / 24).toFixed(1)} days`;
}

async function buildAnalyticsFromSnapshot(
  reqSnap: QuerySnapshot<DocumentData>,
  institutionId: string
): Promise<AnalyticsSummary> {
  const buckets = new Map<
    DocumentType,
    {
      totalCount: number;
      pendingCount: number;
      processingCount: number;
      completedCount: number;
      delayedCount: number;
      completionHours: number[];
    }
  >();

  // Seed core 4 types first so charts always show baseline rows
  for (const dt of DOCUMENT_TYPES.slice(0, 4)) {
    buckets.set(dt.value, {
      totalCount: 0,
      pendingCount: 0,
      processingCount: 0,
      completedCount: 0,
      delayedCount: 0,
      completionHours: [],
    });
  }

  const allCompletionHours: number[] = [];

  await Promise.all(
    reqSnap.docs.map(async (docSnap) => {
      const data = docSnap.data();
      if (!matchesInstitution(data.institutionId, institutionId)) return;
      const docType = String(data.documentType ?? 'TOR');
      const status = (data.status as RequestStatus) ?? 'Pending';
      const delayed = Boolean(data.delayed);
      const createdAt =
        data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
      const updatedAt =
        data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null;

      let bucket = buckets.get(docType);
      if (!bucket) {
        bucket = {
          totalCount: 0,
          pendingCount: 0,
          processingCount: 0,
          completedCount: 0,
          delayedCount: 0,
          completionHours: [],
        };
        buckets.set(docType, bucket);
      }

      bucket.totalCount++;
      if (status === 'Pending') bucket.pendingCount++;
      if (status === 'Processing') bucket.processingCount++;

      const isDelayed =
        status !== 'Released' &&
        (delayed ||
          (updatedAt !== null &&
            Date.now() - updatedAt.getTime() >= 24 * 60 * 60 * 1000));
      if (isDelayed) bucket.delayedCount++;

      const isCompleted = status === 'Ready for Pickup' || status === 'Released';
      if (isCompleted) {
        bucket.completedCount++;

        const historySnap = await getDocs(
          query(
            collection(db, 'requests', docSnap.id, 'statusHistory'),
            orderBy('timestamp', 'asc')
          )
        );

        let startTime: Date | null = createdAt;
        let endTime: Date | null = null;

        for (const hDoc of historySnap.docs) {
          const hData = hDoc.data();
          const hStatus = String(hData.status ?? '');
          const hTs =
            hData.timestamp instanceof Timestamp ? hData.timestamp.toDate() : null;
          if (!hTs) continue;

          if (hStatus === 'Pending' && (!startTime || hTs < startTime)) {
            startTime = hTs;
          }
          if (
            (hStatus === 'Ready for Pickup' || hStatus === 'Released') &&
            !endTime
          ) {
            endTime = hTs;
          }
        }

        if (!endTime && updatedAt) {
          endTime = updatedAt;
        }

        if (startTime && endTime && endTime.getTime() >= startTime.getTime()) {
          const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
          bucket.completionHours.push(hours);
          allCompletionHours.push(hours);
        }
      }
    })
  );

  const byDocumentType: DocumentTypeMetric[] = Array.from(buckets.entries()).map(
    ([docType, b]) => {
      const preset = DOCUMENT_TYPES.find((d) => d.value === docType);
      const avg =
        b.completionHours.length > 0
          ? b.completionHours.reduce((sum, h) => sum + h, 0) / b.completionHours.length
          : null;
      return {
        documentType: docType,
        label: preset?.label ?? docType,
        totalCount: b.totalCount,
        pendingCount: b.pendingCount,
        processingCount: b.processingCount,
        completedCount: b.completedCount,
        delayedCount: b.delayedCount,
        avgCompletionHours: avg,
      };
    }
  );

  const totalRequests = byDocumentType.reduce((s, m) => s + m.totalCount, 0);
  const completedRequests = byDocumentType.reduce((s, m) => s + m.completedCount, 0);
  const delayedRequests = byDocumentType.reduce((s, m) => s + m.delayedCount, 0);
  const activeRequests = totalRequests - completedRequests;
  const overallAvgHours =
    allCompletionHours.length > 0
      ? allCompletionHours.reduce((s, h) => s + h, 0) / allCompletionHours.length
      : null;

  return {
    totalRequests,
    activeRequests,
    completedRequests,
    delayedRequests,
    overallAvgHours,
    byDocumentType,
    updatedAt: new Date(),
  };
}

/**
 * Real-time subscription to Registrar Analytics via Firestore onSnapshot.
 */
export function subscribeRegistrarAnalytics(
  onUpdate: (summary: AnalyticsSummary) => void,
  onError: (err: Error) => void,
  institutionId = DEFAULT_INSTITUTION_ID
): () => void {
  let version = 0;
  const q = query(collection(db, 'requests'), orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const currentVersion = ++version;
      buildAnalyticsFromSnapshot(snapshot, institutionId)
        .then((summary) => {
          if (currentVersion === version) {
            onUpdate(summary);
          }
        })
        .catch((err) => {
          onError(err instanceof Error ? err : new Error('Failed to compute analytics.'));
        });
    },
    (err) => {
      onError(err);
    }
  );
}
