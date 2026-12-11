import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { Check, Loader2, Play, X } from 'lucide-react';
import { fetchEvaluationDataset, runAccuracyEvaluation } from '../api';
import type { EvaluationCase, EvaluationReport } from '../types';
import { ChartCanvas } from './ChartCanvas';

export function EvaluationView() {
  const [dataset, setDataset] = useState<EvaluationCase[]>([]);
  const [loadingDataset, setLoadingDataset] = useState(true);
  const [running, setRunning] = useState(false);
  const [limit, setLimit] = useState<number>(20);
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchEvaluationDataset()
      .then((data) => {
        if (!cancelled) setDataset(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load evaluation dataset.');
      })
      .finally(() => {
        if (!cancelled) setLoadingDataset(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRunEvaluation = async () => {
    setError(null);
    setRunning(true);
    try {
      const result = await runAccuracyEvaluation(limit);
      setReport(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Accuracy evaluation failed.');
    } finally {
      setRunning(false);
    }
  };

  const accuracyChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const scores = report
      ? [
          report.overall_accuracy,
          report.category_accuracy,
          report.priority_accuracy,
          report.sentiment_accuracy,
          report.team_accuracy,
        ]
      : [0, 0, 0, 0, 0];

    return {
      type: 'bar',
      data: {
        labels: ['Overall', 'Category', 'Priority', 'Sentiment', 'Assigned Team'],
        datasets: [
          {
            label: 'Accuracy (%)',
            data: scores,
            backgroundColor: ['#0F172A', '#2563EB', '#3B82F6', '#0284C7', '#1D4ED8'],
            borderRadius: 6,
            maxBarThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            callbacks: {
              label: (ctx) => `${ctx.parsed.y}%`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#334155', font: { size: 12 } },
          },
          y: {
            beginAtZero: true,
            max: 100,
            ticks: {
              color: '#64748B',
              callback: (v) => `${v}%`,
            },
            grid: { color: '#F1F5F9' },
          },
        },
      },
    };
  }, [report]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">AI Classification Accuracy Evaluation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Benchmark Gemini AI live against the 20 manually labelled ground-truth tickets in{' '}
            <code className="font-mono text-xs text-slate-800">data/test_dataset_20.json</code>. All percentages are
            calculated from live predictions—never hardcoded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Number of evaluation tickets"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            disabled={running}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value={5}>Quick Run (5 tickets)</option>
            <option value={10}>Half Set (10 tickets)</option>
            <option value={20}>Full Benchmark (20 tickets)</option>
          </select>

          <button
            type="button"
            onClick={handleRunEvaluation}
            disabled={running || loadingDataset}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Evaluating {limit} Tickets...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run Live Evaluation
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Overall Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.overall_accuracy.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {report.evaluated_count} evaluated · {report.failed_count} failed
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Category Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-600 tabular-nums">
                {report.category_accuracy.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Priority Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-600 tabular-nums">
                {report.priority_accuracy.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Sentiment Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-600 tabular-nums">
                {report.sentiment_accuracy.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Team Assignment</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-600 tabular-nums">
                {report.team_accuracy.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="mb-4 text-base font-semibold text-slate-900">Accuracy by Classification Dimension</h2>
              <ChartCanvas config={accuracyChartConfig} ariaLabel="AI accuracy metrics bar chart" />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="text-base font-semibold text-slate-900">Methodology &amp; Limitations</h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
                <p>
                  Each dimension (Category, Priority, Sentiment, and Team) is scored using exact-match accuracy across
                  successfully classified tickets. Overall accuracy averages all four dimensions equally.
                </p>
                <p>
                  Because Team Assignment is verified deterministically against the predicted Category, Team accuracy
                  directly mirrors Category accuracy and prevents routing drift.
                </p>
                <p>
                  <span className="font-medium text-slate-800">Known limitations:</span> Sentiment boundaries (such as
                  Angry vs. Frustrated) and borderline P2 vs. P3 priorities can be subjective even among human
                  annotators, and a 20-ticket test set has a ±5% step per item.
                </p>
              </div>
            </section>
          </div>

          {/* Prediction vs Expected Comparison Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Predicted vs. Expected Comparison</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Complaint Subject</th>
                    <th className="px-4 py-3">Category (Pred / Exp)</th>
                    <th className="px-4 py-3">Priority (Pred / Exp)</th>
                    <th className="px-4 py-3">Sentiment (Pred / Exp)</th>
                    <th className="px-4 py-3">Team (Pred / Exp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.results.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">{item.id}</td>
                      <td className="max-w-xs px-4 py-3 font-medium text-slate-900">
                        <p className="truncate">{item.subject}</p>
                        {item.error && <p className="text-red-600">{item.error}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={item.category_match ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                          {item.category_match ? <Check className="mr-1 inline h-3.5 w-3.5" /> : <X className="mr-1 inline h-3.5 w-3.5" />}
                          {item.predicted_category ?? 'Failed'}
                        </span>
                        {!item.category_match && <div className="text-slate-500">Exp: {item.expected_category}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={item.priority_match ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                          {item.priority_match ? <Check className="mr-1 inline h-3.5 w-3.5" /> : <X className="mr-1 inline h-3.5 w-3.5" />}
                          {item.predicted_priority ?? 'Failed'}
                        </span>
                        {!item.priority_match && <div className="text-slate-500">Exp: {item.expected_priority}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={item.sentiment_match ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                          {item.sentiment_match ? <Check className="mr-1 inline h-3.5 w-3.5" /> : <X className="mr-1 inline h-3.5 w-3.5" />}
                          {item.predicted_sentiment ?? 'Failed'}
                        </span>
                        {!item.sentiment_match && <div className="text-slate-500">Exp: {item.expected_sentiment}</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={item.team_match ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                          {item.team_match ? <Check className="mr-1 inline h-3.5 w-3.5" /> : <X className="mr-1 inline h-3.5 w-3.5" />}
                          {item.predicted_team ?? 'Failed'}
                        </span>
                        {!item.team_match && <div className="text-slate-500">Exp: {item.expected_team}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Ground-Truth Dataset Preview */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Manually Labelled Testing Dataset ({dataset.length} Tickets)
          </h2>
          <p className="text-xs text-slate-500">
            Ground-truth benchmark covering all 6 categories, P1–P4 priorities, and all 5 customer sentiments.
          </p>
        </div>

        {loadingDataset ? (
          <div className="p-6 text-sm text-slate-500">Loading test dataset...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Complaint</th>
                  <th className="px-4 py-3">Expected Category</th>
                  <th className="px-4 py-3">Expected Priority</th>
                  <th className="px-4 py-3">Expected Sentiment</th>
                  <th className="px-4 py-3">Expected Team</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">{row.id}</td>
                    <td className="max-w-md px-4 py-3">
                      <p className="font-medium text-slate-900">{row.subject}</p>
                      <p className="truncate text-slate-500">{row.message}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{row.expected_category}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{row.expected_priority}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{row.expected_sentiment}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{row.expected_team}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
