import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen, Search } from 'lucide-react';
import type { ProjectFile } from '../utils/rokuEcp';

interface CodeExplorerProps {
  files: ProjectFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  onDownloadZip: () => void;
}

const GROUPS: ProjectFile['group'][] = [
  'Gradle & Root',
  'Manifest & Resources',
  'Data & Network',
  'ViewModel & Theme',
  'Compose UI',
];

function displayFileName(path: string): string {
  if (path === 'app/build.gradle.kts') return 'app/build.gradle.kts';
  if (path === '.github/workflows/build-android.yml') return 'build-android.yml';
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

function highlightLine(line: string, language: ProjectFile['language']): React.ReactNode {
  const trimmed = line.trimStart();
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('<!--') ||
    (language === 'toml' && trimmed.startsWith('#')) ||
    (language === 'proguard' && trimmed.startsWith('#')) ||
    (language === 'yaml' && trimmed.startsWith('#'))
  ) {
    return <span className="text-[#64748B]">{line}</span>;
  }

  if (language === 'yaml') {
    const match = /^(\s*-?\s*)([A-Za-z0-9_.-]+)(:)(.*)$/.exec(line);
    if (match) {
      return (
        <>
          <span>{match[1]}</span>
          <span className="text-[#C4B5FD]">{match[2]}</span>
          <span className="text-[#94A3B8]">{match[3]}</span>
          <span className="text-[#86EFAC]">{match[4]}</span>
        </>
      );
    }
    return line;
  }

  if (language === 'xml') {
    return line.split(/(<[^>]+>)/g).map((part, i) => {
      if (part.startsWith('<')) {
        return (
          <span key={i} className="text-[#93C5FD]">
            {part}
          </span>
        );
      }
      return <span key={i}>{part}</span>;
    });
  }

  if (language === 'kotlin' || language === 'gradle') {
    const tokenRegex =
      /("(?:[^"\\]|\\.)*"|(?<![.\w])(?:package|import|class|object|sealed|interface|enum|fun|val|var|private|override|suspend|return|if|else|when|try|catch|finally|for|while|is|as|null|true|false|companion|by|lazy|init|lateinit|const|data(?=\s+class)|plugins|dependencies|implementation|android|defaultConfig|buildTypes|compileOptions|kotlinOptions|buildFeatures|packaging)(?![.\w]))/g;
    const parts = line.split(tokenRegex);
    return parts.map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('"')) {
        return (
          <span key={idx} className="text-[#86EFAC]">
            {part}
          </span>
        );
      }
      if (idx % 2 === 1) {
        return (
          <span key={idx} className="text-[#C4B5FD]">
            {part}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  }

  return line;
}

export function CodeExplorer({
  files,
  selectedPath,
  onSelectPath,
  onDownloadZip,
}: CodeExplorerProps) {
  const [filter, setFilter] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.content.toLowerCase().includes(q)
    );
  }, [files, filter]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile.content]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <section
      aria-label="Android project source code explorer"
      className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5 min-h-[700px]"
    >
      {/* File Tree Sidebar */}
      <aside className="flex flex-col rounded-2xl bg-[#12151D] border border-white/[0.08] overflow-hidden">
        <div className="p-3.5 border-b border-white/[0.06]">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[13px] font-semibold text-[#F1F3F7]">
              RokuCompose Project
            </span>
            <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
              {files.length} files
            </span>
          </div>
          <label className="relative block">
            <span className="sr-only">Filter project files</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search files or symbols..."
              className="h-9 w-full rounded-lg bg-[#0A0B0F] border border-white/[0.08] pl-8 pr-2.5 text-[12px] text-[#F1F3F7] placeholder:text-[#64748B]"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-2 max-h-[620px]">
          {GROUPS.map((group) => {
            const groupFiles = filteredFiles.filter((f) => f.group === group);
            if (groupFiles.length === 0) return null;
            return (
              <div key={group} className="mb-3 last:mb-0">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#94A3B8]">
                  <FolderOpen className="w-3.5 h-3.5 text-[#64748B]" />
                  <span>{group}</span>
                </div>
                <ul className="space-y-0.5">
                  {groupFiles.map((file) => {
                    const active = file.path === activeFile.path;
                    return (
                      <li key={file.path}>
                        <button
                          type="button"
                          onClick={() => onSelectPath(file.path)}
                          aria-current={active ? 'true' : undefined}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                            active
                              ? 'bg-[#7C3AED]/20 text-white font-medium'
                              : 'text-[#CBD5E1] hover:bg-white/[0.04] hover:text-white'
                          }`}
                        >
                          <FileCode2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-[#A78BFA]' : 'text-[#64748B]'
                            }`}
                          />
                          <span className="truncate">{displayFileName(file.path)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {filteredFiles.length === 0 && (
            <p className="px-3 py-6 text-[12px] text-[#94A3B8]">
              No files match &ldquo;{filter}&rdquo;.
            </p>
          )}
        </div>
      </aside>

      {/* Code Viewer */}
      <div className="flex flex-col rounded-2xl bg-[#12151D] border border-white/[0.08] overflow-hidden min-w-0">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-mono text-[13px] font-medium text-[#F1F3F7] truncate">
              {activeFile.path}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#94A3B8] truncate">
              {activeFile.description} · {lines.length} lines
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1D212C] border border-white/[0.08] px-3 text-[12px] font-medium text-[#E2E8F0] hover:bg-[#252A38] transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy file'}
            </button>
            <button
              type="button"
              onClick={onDownloadZip}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 text-[12px] font-medium text-white hover:bg-[#6D28D9] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .zip
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#0D1017] p-4 max-h-[650px]">
          <pre className="font-mono text-[12.5px] leading-[1.65] text-[#E2E8F0]">
            <code>
              {lines.map((line, index) => (
                <div key={index} className="table-row hover:bg-white/[0.03]">
                  <span className="table-cell select-none pr-4 text-right text-[#475569] tabular-nums w-10">
                    {index + 1}
                  </span>
                  <span className="table-cell whitespace-pre">
                    {highlightLine(line, activeFile.language)}
                  </span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      </div>
    </section>
  );
}
