import { Download, ShieldCheck } from 'lucide-react';

interface InstallGuideProps {
  onDownloadZip: () => void;
  downloading: boolean;
}

const STEPS = [
  {
    num: '01',
    title: 'Download and unzip the extension folder',
    body: 'Save cineverse-extension-v2.0.0.zip using the button below and extract it so manifest.json sits directly at the root of the unzipped folder (or overwrite your existing cineverse-extension folder and hit Refresh).',
  },
  {
    num: '02',
    title: 'Open Chrome Extensions management',
    body: 'Visit chrome://extensions in Google Chrome (or any Chromium browser such as Edge, Brave, or Arc) and toggle Developer mode on in the top-right corner.',
  },
  {
    num: '03',
    title: 'Load unpacked',
    body: 'Click Load unpacked, choose the extracted folder containing manifest.json, and confirm. CineVerse registers cleanly with zero console warnings.',
  },
  {
    num: '04',
    title: 'Pin and browse BookMyShow or District',
    body: 'Pin CineVerse from the toolbar puzzle icon. Open any movie page on bookmyshow.com or district.in to see the floating comparison pill and live detected movie inside the popup.',
  },
];

const CSP_ROWS = [
  { rule: 'External CDNs', status: 'None', detail: 'Zero Tailwind, Chart.js, or Google Fonts network requests.' },
  { rule: 'Inline scripts & handlers', status: 'None', detail: 'All listeners bound in popup.js and content.js via addEventListener.' },
  { rule: 'Chart rendering', status: 'HTML5 Canvas', detail: 'Self-contained Hi-DPI canvas chart inside chart.js with hover tooltips.' },
  { rule: 'Page injection safety', status: 'Closed Shadow DOM', detail: 'Floating pill cannot clash with BookMyShow or District CSS.' },
  { rule: 'Permissions scope', status: 'Minimal', detail: 'Only activeTab, storage, and host access for bookmyshow.com and district.in.' },
];

export function InstallGuide({ onDownloadZip, downloading }: InstallGuideProps) {
  return (
    <section className="mx-auto w-full max-w-[1040px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f5f6fa]">
            Install unpacked in Chrome
          </h1>
          <p className="mt-1.5 text-sm text-[#9ca3b8]">
            Load the complete Manifest V3 extension locally in under a minute.
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-lg bg-[#f5a623] px-4 py-2 text-sm font-semibold text-[#0a0b0f] transition-colors hover:bg-[#fcd34d] disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          {downloading ? 'Packaging...' : 'Download .zip'}
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
        {STEPS.map((step) => (
          <div key={step.num} className="border-t border-white/[0.08] pt-5">
            <div className="font-mono text-xs font-semibold text-[#f5a623] tabular-nums">
              Step {step.num}
            </div>
            <h2 className="mt-1.5 text-base font-semibold text-[#f5f6fa]">{step.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#9ca3b8]">{step.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 overflow-hidden rounded-xl border border-white/[0.08] bg-[#11131b]">
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-5 py-3.5">
          <ShieldCheck className="h-4 w-4 text-[#10b981]" />
          <h2 className="text-sm font-semibold text-[#f5f6fa]">
            Manifest V3 compliance summary
          </h2>
        </div>
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-white/[0.06] bg-[#0e1017] text-xs font-medium text-[#6b7285]">
            <tr>
              <th className="px-5 py-3">Check</th>
              <th className="px-5 py-3">Implementation</th>
              <th className="px-5 py-3">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {CSP_ROWS.map((row) => (
              <tr key={row.rule}>
                <td className="px-5 py-3.5 font-medium text-[#f5f6fa] whitespace-nowrap">{row.rule}</td>
                <td className="px-5 py-3.5 font-mono text-xs text-[#6ee7b7] whitespace-nowrap">{row.status}</td>
                <td className="px-5 py-3.5 text-[#9ca3b8]">{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
