import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileJson, FileText } from 'lucide-react';
import { EXTENSION_TEXT_FILES, type ExtensionFileEntry } from '../extensionFiles';

function getFileIcon(language: ExtensionFileEntry['language']) {
  if (language === 'json') return FileJson;
  if (language === 'javascript') return FileCode2;
  return FileText;
}

export function CodeInspector() {
  const [selectedPath, setSelectedPath] = useState<string>(EXTENSION_TEXT_FILES[0].path);
  const [contents, setContents] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all(
      EXTENSION_TEXT_FILES.map(async (file) => {
        const res = await fetch(`/extension/${file.path}`);
        if (!res.ok) throw new Error(`Could not load ${file.path}`);
        return [file.path, await res.text()] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        setContents(Object.fromEntries(entries));
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load source files.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentFile =
    EXTENSION_TEXT_FILES.find((f) => f.path === selectedPath) ?? EXTENSION_TEXT_FILES[0];
  const currentCode = contents[currentFile.path] ?? '';
  const lines = currentCode ? currentCode.split('\n') : [];

  async function handleCopy() {
    if (!currentCode) return;
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopiedPath(currentFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  function handleDownloadSingle() {
    if (!currentCode) return;
    const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFile.label.split('/').pop() ?? currentFile.label;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mx-auto w-full max-w-[1280px] px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f5f6fa]">
            Extension source files
          </h1>
          <p className="mt-1 text-sm text-[#9ca3b8]">
            All 8 Manifest V3 files served directly from the unpacked extension bundle, zero external CDNs.
          </p>
        </div>
        <div className="text-xs text-[#9ca3b8] tabular-nums">
          8 source files · 3 PNG icons · Strict CSP
        </div>
      </div>

      <div className="grid min-h-[580px] grid-cols-1 overflow-hidden rounded-xl border border-white/[0.08] bg-[#11131b] lg:grid-cols-[290px_1fr]">
        {/* File Tree */}
        <aside className="border-b border-white/[0.08] bg-[#0e1017] p-3 lg:border-b-0 lg:border-r">
          <div className="mb-2 px-2 text-xs font-semibold text-[#6b7285]">
            cineverse-extension/
          </div>
          <div className="flex flex-col gap-1">
            {EXTENSION_TEXT_FILES.map((file) => {
              const Icon = getFileIcon(file.language);
              const active = file.path === currentFile.path;
              const byteCount = contents[file.path]?.length ?? 0;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'bg-[#f5a623]/12 text-[#fcd34d]'
                      : 'text-[#c4cadb] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    <span className="truncate font-mono text-xs font-medium">{file.label}</span>
                  </span>
                  {byteCount > 0 && (
                    <span className="shrink-0 font-mono text-[10px] text-[#6b7285] tabular-nums">
                      {(byteCount / 1024).toFixed(1)}k
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-5 border-t border-white/[0.06] pt-3">
            <div className="mb-2 px-2 text-xs font-semibold text-[#6b7285]">icons/</div>
            <div className="flex items-center gap-2.5 px-2">
              {[16, 48, 128].map((sz) => (
                <div
                  key={sz}
                  className="flex flex-col items-center gap-1 rounded-lg border border-white/[0.06] bg-[#14161f] px-2.5 py-2"
                >
                  <img
                    src={`/extension/icons/icon${sz}.png`}
                    alt={`CineVerse ${sz}px extension icon`}
                    className="h-7 w-7 object-contain"
                  />
                  <span className="font-mono text-[10px] text-[#9ca3b8] tabular-nums">{sz}px</span>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Source Viewer */}
        <div className="flex min-w-0 flex-col bg-[#0b0c12]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#11131b] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#f5f6fa]">
                <span className="font-mono">{currentFile.label}</span>
                {lines.length > 0 && (
                  <span className="text-xs font-normal text-[#6b7285] tabular-nums">
                    · {lines.length} lines
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-[#9ca3b8]">{currentFile.role}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!currentCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#f5f6fa] transition-colors hover:border-[#f5a623]/50 hover:text-[#fcd34d] disabled:opacity-40 whitespace-nowrap"
              >
                {copiedPath === currentFile.path ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#10b981]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                disabled={!currentCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#f5f6fa] transition-colors hover:border-[#f5a623]/50 hover:text-[#fcd34d] disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Save File
              </button>
            </div>
          </div>

          <div className="studio-scrollbar max-h-[560px] flex-1 overflow-auto p-4 font-mono text-xs leading-6">
            {loading ? (
              <div className="space-y-2 py-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-4 w-3/4 animate-pulse rounded bg-white/[0.06]" />
                ))}
              </div>
            ) : error ? (
              <p className="text-sm text-[#fca5a5]">{error}</p>
            ) : (
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((line, i) => (
                    <tr key={i} className="hover:bg-white/[0.03]">
                      <td className="w-12 select-none pr-4 text-right align-top text-[#4b5266] tabular-nums">
                        {i + 1}
                      </td>
                      <td className="whitespace-pre text-[#dce1ef]">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
