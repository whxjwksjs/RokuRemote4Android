import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { EcpLogEntry } from '../utils/rokuEcp';

interface EcpConsoleProps {
  logs: EcpLogEntry[];
  onClear: () => void;
  compact?: boolean;
}

export function EcpConsole({ logs, onClear, compact = false }: EcpConsoleProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = logs.find((l) => l.id === selectedId) ?? logs[0] ?? null;

  const visibleLogs = compact ? logs.slice(0, 10) : logs;

  return (
    <div className="rounded-2xl bg-[#12151D] border border-white/[0.08] overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <div>
          <h3 className="text-[14px] font-semibold text-[#F1F3F7]">
            ECP wire inspector
          </h3>
          <p className="text-[12px] text-[#94A3B8]">
            {compact
              ? 'Live HTTP and SSDP packets mirrored from the remote'
              : 'Every GET, POST, and UDP M-SEARCH emitted by the Roku ECP protocol layer'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          disabled={logs.length === 0}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D212C] border border-white/[0.08] px-2.5 text-[12px] font-medium text-[#CBD5E1] hover:bg-[#252A38] disabled:opacity-40 whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      {visibleLogs.length === 0 ? (
        <div className="px-4 py-10 text-center text-[13px] text-[#94A3B8]">
          Press any remote key, launch a channel, or scan Wi-Fi to inspect ECP packets.
        </div>
      ) : (
        <div className={compact ? 'divide-y divide-white/[0.05]' : 'grid grid-cols-1 lg:grid-cols-[1.35fr_1fr]'}>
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
                {visibleLogs.map((entry) => {
                  const isSelected = !compact && selected?.id === entry.id;
                  const methodColor =
                    entry.method === 'POST'
                      ? 'text-[#C4B5FD]'
                      : entry.method === 'UDP'
                      ? 'text-[#FCD34D]'
                      : 'text-[#93C5FD]';
                  const statusColor =
                    entry.status === 'ERR'
                      ? 'text-[#FCA5A5]'
                      : entry.status === 'SENT'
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
                    <p className="text-[11px] font-medium text-[#94A3B8]">Selected packet</p>
                    <p className="mt-1 font-mono text-[13px] text-[#F1F3F7] break-all">
                      {selected.method} {selected.url}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#94A3B8]">Action</p>
                    <p className="mt-1 text-[13px] text-[#CBD5E1]">{selected.summary}</p>
                  </div>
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
