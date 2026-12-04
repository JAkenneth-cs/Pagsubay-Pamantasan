import { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Clock, FileText } from 'lucide-react';
import { DEFAULT_INSTITUTION_ID } from '../lib/constants';
import {
  formatDurationHours,
  subscribeRegistrarAnalytics,
  type AnalyticsSummary,
} from '../lib/analytics';
import {
  fetchWeeklyInsightSummary,
  type InsightSummaryResult,
} from '../lib/aiClient';

function formatLiveTime(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function RegistrarAnalyticsView({
  institutionId = DEFAULT_INSTITUTION_ID,
}: {
  institutionId?: string;
}) {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [insight, setInsight] = useState<InsightSummaryResult | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeRegistrarAnalytics(
      (data) => {
        setSummary(data);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
      institutionId
    );
    return () => unsubscribe();
  }, [institutionId]);

  async function handleGenerateInsight() {
    if (!summary) return;
    setInsightLoading(true);
    try {
      const result = await fetchWeeklyInsightSummary(summary);
      setInsight(result);
    } finally {
      setInsightLoading(false);
    }
  }

  const maxCount = Math.max(
    1,
    ...(summary?.byDocumentType.map((d) => d.totalCount) ?? [1])
  );

  const maxHours = Math.max(
    1,
    ...(summary?.byDocumentType.map((d) => d.avgCompletionHours ?? 0) ?? [1])
  );

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1C2024] tracking-tight">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-[#555E68]">
            Real-time request volume and average completion times computed from status history records.
          </p>
        </div>

        <div className="self-start sm:self-auto px-3 py-1.5 text-xs bg-white border border-[#DCD9D0] rounded-sm inline-flex items-center gap-2 text-[#555E68]">
          <span
            className="w-2 h-2 rounded-full bg-[#2F6E4E]"
            aria-hidden="true"
          />
          <span className="font-medium text-[#2F6E4E]">Live</span>
          {summary && (
            <span className="font-mono text-[11px] text-[#6B7280]">
              Updated {formatLiveTime(summary.updatedAt)}
            </span>
          )}
        </div>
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

      {loading && !summary ? (
        <div className="bg-white border border-[#DCD9D0] rounded-sm p-8 text-sm text-[#555E68]">
          Connecting to live Firestore analytics...
        </div>
      ) : summary ? (
        <>
          {/* Summary KPI strip */}
          <div className="bg-white border border-[#DCD9D0] rounded-sm grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E8E6E0]">
            <div className="px-4 py-3.5 border-t-[3px] border-t-[#1C2024]/20">
              <div className="text-xs text-[#555E68]">Total requests</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1C2024]">
                {summary.totalRequests}
              </div>
            </div>
            <div className="px-4 py-3.5 border-t-[3px] border-t-[#1E3A5F]">
              <div className="text-xs text-[#555E68]">In queue (Pending / Processing)</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1E3A5F]">
                {summary.activeRequests}
              </div>
            </div>
            <div className="px-4 py-3.5 border-t-[3px] border-t-[#2F6E4E]">
              <div className="text-xs text-[#555E68]">Completed (Ready / Released)</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#2F6E4E]">
                {summary.completedRequests}
              </div>
            </div>
            <div className="px-4 py-3.5 border-t-[3px] border-t-[#6B7280]/50">
              <div className="text-xs text-[#555E68]">Overall avg time-to-complete</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#1C2024]">
                {formatDurationHours(summary.overallAvgHours)}
              </div>
            </div>
          </div>

          {/* Weekly Insight Summary */}
          <section
            aria-labelledby="weekly-insight-heading"
            className="bg-white border border-[#DCD9D0] border-l-4 border-l-[#1E3A5F] rounded-sm p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                <h2
                  id="weekly-insight-heading"
                  className="text-sm font-semibold text-[#1C2024]"
                >
                  Weekly Insight Summary
                </h2>
              </div>
              <button
                type="button"
                onClick={handleGenerateInsight}
                disabled={insightLoading}
                className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white rounded-sm transition-colors"
              >
                {insightLoading ? 'Generating summary...' : 'Generate weekly insight'}
              </button>
            </div>

            {insight ? (
              <div className="space-y-1.5">
                <p className="text-sm text-[#1C2024] leading-relaxed">
                  {insight.summaryText}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {insight.source === 'gemini'
                    ? 'Generated via Gemini.'
                    : 'Computed from live Firestore metrics.'}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#555E68]">
                Generate a 2 to 3 sentence operational summary highlighting request trends and processing bottlenecks.
              </p>
            )}
          </section>

          {/* Two side-by-side muted charts on desktop, stacked on mobile */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chart 1: Request count by document type */}
            <section
              aria-labelledby="chart-volume-heading"
              className="bg-white border border-[#DCD9D0] rounded-sm p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#1E3A5F]" aria-hidden="true" />
                  <h2 id="chart-volume-heading" className="text-sm font-semibold text-[#1C2024]">
                    Request count by document type
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#6B7280]">Live count</span>
              </div>

              {summary.totalRequests === 0 ? (
                <p className="text-sm text-[#555E68] py-6">
                  No requests recorded yet.
                </p>
              ) : (
                <div className="space-y-3.5 pt-1">
                  {summary.byDocumentType.map((item) => {
                    const widthPct = Math.round((item.totalCount / maxCount) * 100);
                    return (
                      <div key={item.documentType} className="space-y-1">
                        <div className="flex items-baseline justify-between text-xs gap-2">
                          <span className="font-medium text-[#1C2024] truncate">
                            {item.documentType}
                          </span>
                          <span className="font-mono font-medium text-[#1C2024] shrink-0">
                            {item.totalCount}
                          </span>
                        </div>
                        <div className="h-6 w-full bg-[#F7F6F3] border border-[#E2E0DA] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-[#1E3A5F] transition-all duration-300"
                            style={{
                              width: item.totalCount > 0 ? `${Math.max(4, widthPct)}%` : '0%',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Chart 2: Average time-to-complete per document type */}
            <section
              aria-labelledby="chart-duration-heading"
              className="bg-white border border-[#DCD9D0] rounded-sm p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#2F6E4E]" aria-hidden="true" />
                  <h2 id="chart-duration-heading" className="text-sm font-semibold text-[#1C2024]">
                    Average time-to-complete by document type
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#6B7280]">From statusHistory</span>
              </div>

              {summary.completedRequests === 0 ? (
                <p className="text-sm text-[#555E68] py-6">
                  No completed requests yet. Advance requests to Ready for Pickup or Released to populate completion times.
                </p>
              ) : (
                <div className="space-y-3.5 pt-1">
                  {summary.byDocumentType.map((item) => {
                    const hrs = item.avgCompletionHours;
                    const widthPct =
                      hrs !== null ? Math.round((hrs / maxHours) * 100) : 0;
                    const isSlow = hrs !== null && hrs >= 24;
                    return (
                      <div key={item.documentType} className="space-y-1">
                        <div className="flex items-baseline justify-between text-xs gap-2">
                          <span className="font-medium text-[#1C2024] truncate">
                            {item.documentType}
                          </span>
                          <span className="font-mono text-[#1C2024] shrink-0">
                            {formatDurationHours(hrs)}
                          </span>
                        </div>
                        <div className="h-6 w-full bg-[#F7F6F3] border border-[#E2E0DA] rounded-sm overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              isSlow ? 'bg-[#C97A2B]' : 'bg-[#2F6E4E]'
                            }`}
                            style={{
                              width: hrs !== null ? `${Math.max(4, widthPct)}%` : '0%',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Breakdown table */}
          <section className="bg-white border border-[#DCD9D0] rounded-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E0DA] bg-[#FAF9F7]">
              <h2 className="text-xs font-semibold text-[#1C2024]">
                Breakdown by document type
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E0DA] text-xs font-medium text-[#555E68]">
                    <th className="py-2.5 px-4">Document Type</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Pending</th>
                    <th className="py-2.5 px-4 text-right">Processing</th>
                    <th className="py-2.5 px-4 text-right">Completed</th>
                    <th className="py-2.5 px-4 text-right">Delayed</th>
                    <th className="py-2.5 px-4 text-right">Avg Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E6E0]">
                  {summary.byDocumentType.map((row) => (
                    <tr key={row.documentType} className="hover:bg-[#FAF9F7]">
                      <td className="py-2.5 px-4 font-medium text-[#1C2024]">
                        {row.documentType}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        {row.totalCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-[#6B7280]">
                        {row.pendingCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-[#1E3A5F]">
                        {row.processingCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-[#2F6E4E]">
                        {row.completedCount}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono text-xs tabular-nums ${
                          row.delayedCount > 0 ? 'text-[#C97A2B] font-medium' : 'text-[#6B7280]'
                        }`}
                      >
                        {row.delayedCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-[#1C2024]">
                        {formatDurationHours(row.avgCompletionHours)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
