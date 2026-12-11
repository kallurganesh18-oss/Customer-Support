import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { getSampleCsvUrl, uploadTicketsCsv } from '../api';
import type { CSVUploadResponse, TicketRecord } from '../types';
import { priorityTextColor, sentimentTextColor } from '../utils/formatters';

interface CsvUploadViewProps {
  onBatchProcessed: (report: CSVUploadResponse) => void;
  onOpenTicket: (ticket: TicketRecord) => void;
}

const MAX_BYTES = 2 * 1024 * 1024;

export function CsvUploadView({ onBatchProcessed, onOpenTicket }: CsvUploadViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<CSVUploadResponse | null>(null);

  const validateAndSelect = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Invalid file type. Please select a .csv file.');
      setSelectedFile(null);
      return;
    }
    if (file.size === 0) {
      setError('The selected CSV file is empty.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('File exceeds the 2 MB maximum upload limit.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    validateAndSelect(e.target.files?.[0]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    validateAndSelect(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError(null);
    setReport(null);
    try {
      const result = await uploadTicketsCsv(selectedFile);
      setReport(result);
      onBatchProcessed(result);
      setSelectedFile(null);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process CSV upload.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Bulk CSV Upload</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a CSV spreadsheet of customer complaints to validate, classify via Gemini AI, and save to SQLite.
          </p>
        </div>

        <a
          href={getSampleCsvUrl()}
          download="sample_tickets_40.csv"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Download className="h-4 w-4" />
          Download 40-Ticket Sample CSV
        </a>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Upload Dropzone */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            <Upload className="h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900">
              Drop a CSV file here, or click to browse
            </p>
            <p className="mt-1 text-xs text-slate-500">
              UTF-8 .csv format · Maximum 2 MB · Up to 200 tickets per batch
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-blue-600" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{selectedFile.name}</p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleUpload}
                disabled={uploading}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing CSV...
                  </>
                ) : (
                  'Validate & Process Tickets'
                )}
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Column Specification */}
        <aside className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">CSV Format Requirements</h2>
          <p className="text-sm text-slate-600">
            Headers are case-insensitive. Every row is validated and sanitized against spreadsheet formula injection
            before being sent to Gemini AI.
          </p>

          <dl className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="font-mono text-xs font-semibold text-slate-900">message</dt>
              <dd className="text-right text-slate-700">Required · Customer complaint text</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="font-mono text-xs font-medium text-slate-700">customer</dt>
              <dd className="text-right text-slate-600">Optional · Customer full name</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="font-mono text-xs font-medium text-slate-700">email</dt>
              <dd className="text-right text-slate-600">Optional · Valid email address</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="font-mono text-xs font-medium text-slate-700">subject</dt>
              <dd className="text-right text-slate-600">Optional · Auto-derived if omitted</dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Batch Results Report */}
      {report && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Total Rows Read</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{report.total_rows}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Successfully Classified</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {report.processed_count}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Failed Rows</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-red-600 tabular-nums">{report.failed_count}</p>
            </div>
          </div>

          {report.errors.length > 0 && (
            <section className="rounded-xl border border-red-200 bg-white p-6">
              <h2 className="text-base font-semibold text-red-700">Processing Errors ({report.errors.length})</h2>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {report.errors.map((errItem, idx) => (
                  <li key={`${errItem.row_number}-${idx}`} className="flex items-start gap-3 py-2.5">
                    <span className="font-mono text-xs font-semibold text-red-600 whitespace-nowrap tabular-nums">
                      Row {errItem.row_number}
                    </span>
                    <span className="text-slate-700">{errItem.reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.tickets.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center gap-2 border-b border-slate-200 px-6 py-4">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  Classification Results ({report.tickets.length} saved)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="px-6 py-3">Ticket ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Sentiment</th>
                      <th className="px-6 py-3">Assigned Team</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.tickets.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => onOpenTicket(t)}
                        className="cursor-pointer transition-colors hover:bg-slate-50"
                      >
                        <td className="px-6 py-3 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                          {t.ticket_code}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{t.customer_name}</td>
                        <td className="max-w-xs truncate px-4 py-3 text-slate-800">{t.subject}</td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{t.category}</td>
                        <td className={`px-4 py-3 whitespace-nowrap ${priorityTextColor(t.priority)}`}>{t.priority}</td>
                        <td className={`px-4 py-3 whitespace-nowrap ${sentimentTextColor(t.sentiment)}`}>
                          {t.sentiment}
                        </td>
                        <td className="px-6 py-3 text-slate-700 whitespace-nowrap">{t.assigned_team}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
