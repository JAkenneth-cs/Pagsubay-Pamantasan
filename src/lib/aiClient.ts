import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import { DOCUMENT_TYPES } from './constants';
import { formatDurationHours, type AnalyticsSummary } from './analytics';
import { matchLocalFaqFallback } from '../data/registrarFaq';
import type { DocumentType } from '../types';

export interface EtaPredictionResult {
  estimate: string;
  pendingCount: number;
  avgCompletionHours: number | null;
  source: 'gemini' | 'baseline';
}

export interface InsightSummaryResult {
  summaryText: string;
  generatedAt: string;
  source: 'gemini' | 'baseline';
}

export async function fetchDocumentEta(
  documentType: DocumentType
): Promise<EtaPredictionResult> {
  try {
    const callable = httpsCallable<
      { documentType: DocumentType },
      {
        estimate: string;
        pendingCount: number;
        avgCompletionHours: number | null;
        source: 'gemini';
      }
    >(functions, 'predictDocumentEta');

    const response = await callable({ documentType });
    return response.data;
  } catch {
    const preset = DOCUMENT_TYPES.find(
      (d) => d.value.toLowerCase() === documentType.trim().toLowerCase()
    );
    const baseline = preset?.baselineTurnaround ?? '2 to 3 business days';
    return {
      estimate: `Standard turnaround for ${documentType} is ${baseline}.`,
      pendingCount: 0,
      avgCompletionHours: null,
      source: 'baseline',
    };
  }
}

export async function fetchWeeklyInsightSummary(
  summary: AnalyticsSummary
): Promise<InsightSummaryResult> {
  try {
    const callable = httpsCallable<
      { summary: AnalyticsSummary },
      { summaryText: string; generatedAt: string; source: 'gemini' }
    >(functions, 'generateWeeklyInsightSummary');

    const response = await callable({ summary });
    return response.data;
  } catch {
    // Deterministic fallback summary computed directly from live Firestore analytics
    const sortedByVolume = [...summary.byDocumentType].sort(
      (a, b) => b.totalCount - a.totalCount
    );
    const topDoc = sortedByVolume[0];
    const slowest = [...summary.byDocumentType]
      .filter((d) => d.avgCompletionHours !== null)
      .sort((a, b) => (b.avgCompletionHours ?? 0) - (a.avgCompletionHours ?? 0))[0];

    const sentences: string[] = [];
    if (summary.totalRequests === 0) {
      sentences.push(
        'No document requests have been recorded yet, so volume trends and turnaround bottlenecks are not yet available.'
      );
    } else {
      sentences.push(
        `A total of ${summary.totalRequests} requests are tracked (${summary.activeRequests} active, ${summary.completedRequests} completed), led by ${topDoc.documentType} with ${topDoc.totalCount} request${topDoc.totalCount === 1 ? '' : 's'}.`
      );
      if (slowest && slowest.avgCompletionHours !== null) {
        sentences.push(
          `${slowest.documentType} currently has the longest average completion time at ${formatDurationHours(slowest.avgCompletionHours)}.`
        );
      }
      if (summary.delayedRequests > 0) {
        sentences.push(
          `${summary.delayedRequests} active request${summary.delayedRequests === 1 ? ' is' : 's are'} flagged as delayed past 24 hours and should be prioritized.`
        );
      } else {
        sentences.push('No active requests are currently flagged as delayed past 24 hours.');
      }
    }

    return {
      summaryText: sentences.join(' '),
      generatedAt: new Date().toISOString(),
      source: 'baseline',
    };
  }
}

export interface FaqAnswerResult {
  answer: string;
  source: 'gemini' | 'baseline';
}

export async function askRegistrarFaq(question: string): Promise<FaqAnswerResult> {
  try {
    const callable = httpsCallable<
      { question: string },
      { answer: string; source: 'gemini' }
    >(functions, 'answerRegistrarFaq');

    const response = await callable({ question });
    return response.data;
  } catch {
    return {
      answer: matchLocalFaqFallback(question),
      source: 'baseline',
    };
  }
}

