import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileJson, Search, Trash2 } from 'lucide-react';
import {
  downloadTextFile,
  filterLogs,
  formatDiagnosticsJson,
  formatDiagnosticsReport,
  getLogLevel,
  type DiagnosticsContext,
  type EcpLogEntry,
  type LogFilterKind,
} from '../utils/rokuEcp';

interface EcpConsoleProps {
  logs: EcpLogEntry[];
  onClear: () => void;
  diagnosticsContext?: Omit<DiagnosticsContext, 'logs'>;
  compact?: boolean;
}

export function EcpConsole({
  logs,
  onClear,
  diagnosticsContext,
  compact = false,
}: EcpConsoleProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<LogFilterKind>('ALL');
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const errorCount = useMemo(
    () => logs.filter((l) => getLogLevel(l) === 'ERROR').length,
    [logs]
  );

  const filteredLogs = useMemo(
    () => (compact ? logs.slice(0, 10) : filterLogs(logs, filter, query)),
    [compact, filter, logs, query]
  );

  const selected =
    filteredLogs.find((l) => l.id === selectedId) ?? filteredLogs[0] ?? null;

  const buildContext = (subset?: EcpLogEntry[]): DiagnosticsContext => ({
    activeDevice: diagnosticsContext?.activeDevice ?? null,
    savedCount: diagnosticsContext?.savedCount ?? 0,
    totalDiscoveredCount: diagnosticsContext?.totalDiscoveredCount ?? 0,
    preferences: diagnosticsContext?.preferences ?? {
      autoReconnect: true,
      autoScanOnLaunch: true,
      hapticsEnabled: true,
      keepScreenAwake: false,
      maxReconnectAttempts: 4,
    },
    activeErrorKind: diagnosticsContext?.activeErrorKind ?? null,
    logs: subset ?? logs,
  });

  const showFeedback = (label: string) => {
    setFeedback(label);
    window.setTimeout(() => setFeedback(null), 2000);
  };

  const handleCopyReport = async () => {
    const report = formatDiagnosticsReport(buildContext(compact ? logs : filteredLogs));
    try {
      await navigator.clipboard.writeText(report);
      showFeedback('Copied log');
      return;
    } catch {
      // Fallback for iframe or restricted clipboard contexts
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = report;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      showFeedback(copied ? 'Copied log' : 'Copy blocked');
    } catch {
      showFeedback('Copy blocked');
    }
  };

  const handleSaveTxt = () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const report = formatDiagnosticsReport(buildContext(compact ? logs : filteredLogs));
    downloadTextFile(report, `rokucompose-diagnostics-${stamp}.txt`, 'text/plain;charset=utf-8');
    showFeedback('Saved .txt');
  };

  const handleSaveJson = () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const json = formatDiagnosticsJson(buildContext(compact ? logs : filteredLogs));
    downloadTextFile(json, `rokucompose-diagnostics-${stamp}.json`, 'application/json;charset=utf-8');
    showFeedback('Saved .json');
  };

  return (
    <div className="rounded-2xl bg-[#12151D] border border-white/[0.08] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold text-[#F1F3F7]">
            {compact ? 'ECP wire inspector' : 'Diagnostics & ECP log'}
          </h3>
          <p className="text-[12px] text-[#94A3B8] tabular-nums">
            {logs.length} events ·{' '}
            <span className={errorCount > 0 ? 'text-[#FCA5A5] font-medium' : ''}>
              {errorCount} {errorCount === 1 ? 'error' : 'errors'}
            </span>
            {feedback && (
              <span className="ml-2 text-[#86EFAC] font-medium">{feedback}</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyReport}
            disabled={logs.length === 0}
            aria-label="Copy diagnostics log"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D212C] border border-white/[0.08] px-2.5 text-[12px] font-medium text-[#E2E8F0] hover:bg-[#252A38] disabled:opacity-40 whitespace-nowrap"
          >
            {feedback === 'Copied log' ? (
              <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={handleSaveTxt}
            disabled={logs.length === 0}
            aria-label="Save diagnostics report as TXT file"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D212C] border border-white/[0.08] px-2.5 text-[12px] font-medium text-[#E2E8F0] hover:bg-[#252A38] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.txt</span>
          </button>
          {!compact && (
            <button
              type="button"
              onClick={handleSaveJson}
              disabled={logs.length === 0}
              aria-label="Save diagnostics report as JSON file"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D212C] border border-white/[0.08] px-2.5 text-[12px] font-medium text-[#E2E8F0] hover:bg-[#252A38] disabled:opacity-40 whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>.json</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            disabled={logs.length === 0}
            aria-label="Clear diagnostics log"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D212C] border border-white/[0.08] px-2.5 text-[12px] font-medium text-[#CBD5E1] hover:bg-[#252A38] disabled:opacity-40 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {!compact && <span>Clear</span>}
          </button>
        </div>
      </div>

      {/* Filter & search bar (full console view) */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0F1219] px-4 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#161A24] p-1">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'ERRORS', label: `Errors (${errorCount})` },
                { id: 'HTTP', label: 'HTTP' },
                { id: 'UDP', label: 'SSDP' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="relative w-full sm:w-64">
            <span className="sr-only">Filter diagnostics logs</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search endpoint or error..."
              className="h-8 w-full rounded-lg bg-[#0A0B0F] border border-white/[0.08] pl-8 pr-2.5 text-[12px] text-[#F1F3F7] placeholder:text-[#64748B]"
            />
          </label>
        </div>
      )}

      {filteredLogs.length === 0 ? (
        <div className="px-4 py-10 text-center text-[13px] text-[#94A3B8]">
          {logs.length === 0
            ? 'Press any remote key, launch a channel, or trigger a connection fault to capture diagnostics.'
            : 'No log entries match the current filter.'}
        </div>
      ) : (
        <div
          className={
            compact
              ? 'divide-y divide-white/[0.05]'
              : 'grid grid-cols-1 lg:grid-cols-[1.35fr_1fr]'
          }
        >
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2 pl-4 pr-2">Time</th>
                  <th className="py-2 px-2">Method</th>
                  <th className="py-2 px-2">Endpoint</th>
                  <th className="py-2 px-2 text-right">Status</th>
                  {!compact && <th className="py-2 pl-2 pr-4 text-right">Latency</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] font-mono text-[12px]">
                {filteredLogs.map((entry) => {
                  const level = getLogLevel(entry);
                  const isSelected = !compact && selected?.id === entry.id;
                  const methodColor =
                    level === 'ERROR'
                      ? 'text-[#FCA5A5]'
                      : level === 'WARN'
                      ? 'text-[#FCD34D]'
                      : entry.method === 'POST'
                      ? 'text-[#C4B5FD]'
                      : entry.method === 'UDP'
                      ? 'text-[#FCD34D]'
                      : 'text-[#93C5FD]';
                  const statusColor =
                    entry.status === 'ERR' || level === 'ERROR'
                      ? 'text-[#FCA5A5]'
                      : level === 'WARN' || entry.status === 'SENT'
                      ? 'text-[#FCD34D]'
                      : 'text-[#86EFAC]';

                  return (
                    <tr
                      key={entry.id}
                      onClick={() => !compact && setSelectedId(entry.id)}
                      className={`transition-colors ${
                        !compact ? 'cursor-pointer hover:bg-white/[0.03]' : ''
                      } ${isSelected ? 'bg-[#7C3AED]/10' : ''}`}
                    >
                      <td className="py-2 pl-4 pr-2 text-[#64748B] tabular-nums whitespace-nowrap">
                        {entry.timestamp}
                      </td>
                      <td className={`py-2 px-2 font-semibold whitespace-nowrap ${methodColor}`}>
                        {entry.method}
                      </td>
                      <td className="py-2 px-2 text-[#E2E8F0] max-w-[260px] truncate" title={entry.url}>
                        {entry.url}
                      </td>
                      <td className={`py-2 px-2 text-right tabular-nums whitespace-nowrap ${statusColor}`}>
                        {entry.status === 200 ? '200 OK' : entry.status}
                      </td>
                      {!compact && (
                        <td className="py-2 pl-2 pr-4 text-right text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {entry.latencyMs} ms
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!compact && (
            <div className="border-t lg:border-t-0 lg:border-l border-white/[0.06] bg-[#0D1017] p-4">
              {selected ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#94A3B8]">
                      Selected entry ·{' '}
                      <span
                        className={
                          getLogLevel(selected) === 'ERROR'
                            ? 'text-[#FCA5A5] font-semibold'
                            : getLogLevel(selected) === 'WARN'
                            ? 'text-[#FCD34D] font-semibold'
                            : 'text-[#94A3B8]'
                        }
                      >
                        {getLogLevel(selected)}
                      </span>
                    </p>
                    <p className="mt-1 font-mono text-[13px] text-[#F1F3F7] break-all">
                      {selected.method} {selected.url}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#94A3B8]">Summary</p>
                    <p className="mt-1 text-[13px] text-[#CBD5E1]">{selected.summary}</p>
                  </div>
                  {selected.errorDetail && (
                    <div className="rounded-xl bg-[#1A1215] border border-[#EF4444]/30 p-3">
                      <p className="text-[11px] font-medium text-[#FCA5A5]">Diagnostic detail</p>
                      <p className="mt-1 font-mono text-[12px] text-[#FECACA] break-words">
                        {selected.errorDetail}
                      </p>
                    </div>
                  )}
                  {selected.responsePreview && (
                    <div>
                      <p className="text-[11px] font-medium text-[#94A3B8] mb-1.5">
                        Payload preview
                      </p>
                      <pre className="overflow-x-auto rounded-xl bg-[#12151D] border border-white/[0.06] p-3 font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                        {selected.responsePreview}
                      </pre>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
