import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import { CodeInspector } from './components/CodeInspector';
import { InstallGuide } from './components/InstallGuide';
import {
  downloadExtensionZip,
  MYSURU_LIVE_SCRAPED_VENUES,
  SIMULATED_CITIES,
  SIMULATED_MOVIES,
} from './extensionFiles';

type ViewMode = 'preview' | 'files' | 'install';
type SimSource = 'bms' | 'district' | 'browse';

const SOURCE_META: Record<SimSource, { label: string; pillColor: string }> = {
  bms: { label: 'BookMyShow', pillColor: '#ef4444' },
  district: { label: 'District', pillColor: '#10b981' },
  browse: { label: 'Browse Mode', pillColor: '#6b7285' },
};

export default function App() {
  const [view, setView] = useState<ViewMode>('preview');
  const [simSource, setSimSource] = useState<SimSource>('bms');
  const [simCityId, setSimCityId] = useState<string>('Mumbai');
  const [simMovieId, setSimMovieId] = useState<string>(SIMULATED_MOVIES[0].id);
  const [pillToastVisible, setPillToastVisible] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const selectedMovie =
    SIMULATED_MOVIES.find((m) => m.id === simMovieId) ?? SIMULATED_MOVIES[0];
  const selectedCity =
    SIMULATED_CITIES.find((c) => c.id === simCityId) ?? SIMULATED_CITIES[0];

  const pushPreviewContext = useCallback(
    (source: SimSource, cityId: string, movieId: string) => {
      const target = iframeRef.current?.contentWindow;
      if (!target) return;
      const movie = SIMULATED_MOVIES.find((m) => m.id === movieId) ?? SIMULATED_MOVIES[0];
      const city = SIMULATED_CITIES.find((c) => c.id === cityId) ?? SIMULATED_CITIES[0];
      const platformName = source === 'district' ? 'District' : 'BookMyShow';

      target.postMessage(
        {
          type: 'CINEVERSE_PREVIEW_CONTEXT',
          context: {
            source,
            movieId: movie.id,
            movieTitle: source === 'browse' ? null : movie.title,
            city: source === 'browse' ? null : city.id,
            scrapedCinemas:
              source !== 'browse' && city.isLiveScrapeDemo
                ? MYSURU_LIVE_SCRAPED_VENUES.map((v) => ({
                    ...v,
                    platformName,
                  }))
                : [],
          },
        },
        '*'
      );
    },
    []
  );

  useEffect(() => {
    pushPreviewContext(simSource, simCityId, simMovieId);
  }, [simSource, simCityId, simMovieId, pushPreviewContext]);

  useEffect(() => {
    function handleReady(event: MessageEvent) {
      if (event.data && event.data.type === 'CINEVERSE_POPUP_READY') {
        pushPreviewContext(simSource, simCityId, simMovieId);
      }
    }
    window.addEventListener('message', handleReady);
    return () => window.removeEventListener('message', handleReady);
  }, [simSource, simCityId, simMovieId, pushPreviewContext]);

  async function handleDownloadZip() {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadExtensionZip();
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to package extension archive.');
    } finally {
      setDownloading(false);
    }
  }

  function handleSimPillClick() {
    setPillToastVisible(true);
    window.setTimeout(() => setPillToastVisible(false), 4000);
  }

  const simulatedUrl =
    simSource === 'bms'
      ? `in.bookmyshow.com/explore/movies-${selectedCity.slug}`
      : simSource === 'district'
        ? `www.district.in/${selectedCity.slug}/movies/${selectedMovie.id}`
        : 'chrome://newtab';

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-[#f5f6fa]">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0a0b0f]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6">
          <button
            type="button"
            onClick={() => setView('preview')}
            className="text-lg font-bold tracking-tight text-[#f5f6fa] whitespace-nowrap shrink-0 cursor-pointer"
          >
            CineVerse
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['preview', 'Live Extension'],
                ['files', 'Source Files'],
                ['install', 'Install Guide'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors cursor-pointer ${
                  view === id
                    ? 'border-[#f5a623] text-[#f5f6fa]'
                    : 'border-transparent text-[#9ca3b8] hover:text-[#f5f6fa]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#f5a623] px-4 py-2 text-xs font-semibold text-[#0a0b0f] transition-colors hover:bg-[#fcd34d] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Packaging...' : 'Download .zip'}
          </button>
        </div>
      </header>

      {downloadError && (
        <div className="border-b border-[#ef4444]/30 bg-[#ef4444]/10 px-6 py-2 text-center text-xs text-[#fca5a5]">
          {downloadError}
        </div>
      )}

      {view === 'preview' && (
        <main className="mx-auto w-full max-w-[1280px] px-6 py-10">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[1fr_446px]">
            {/* Left Column: Context & Simulated Browser Tab Controls */}
            <div className="flex flex-col justify-between gap-7">
              <div>
                <h1 className="max-w-xl text-4xl font-bold leading-[1.12] tracking-tight text-[#f5f6fa] [text-wrap:balance] sm:text-5xl">
                  Compare movie ticket prices across India
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-[#9ca3b8]">
                  CineVerse v2.0 auto-detects your city on BookMyShow and District across 16 major
                  Indian metros, includes a live page scraper fallback for tier-2/3 cities, and
                  calculates convenience fees, 18% GST, and 8 pan-India card/UPI offers.
                </p>
              </div>

              {/* Active Browser Tab Simulator */}
              <div className="rounded-xl border border-white/[0.08] bg-[#11131b] p-5">
                <div>
                  <h2 className="text-sm font-semibold text-[#f5f6fa]">
                    Simulate active Chrome tab
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9ca3b8]">
                    Switch platform, city, or select Mysuru to preview{' '}
                    <span className="font-mono text-[#dce1ef]">content.js</span> live DOM scraping.
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-[#0a0b0f] p-1">
                  {(['bms', 'district', 'browse'] as const).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => {
                        setSimSource(src);
                        setPillToastVisible(false);
                      }}
                      className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        simSource === src
                          ? 'bg-[#1a1d29] text-[#fcd34d]'
                          : 'text-[#9ca3b8] hover:text-[#f5f6fa]'
                      }`}
                    >
                      {SOURCE_META[src].label}
                    </button>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="simCitySelect"
                      className="block text-xs font-medium text-[#9ca3b8]"
                    >
                      Detected city in URL / DOM
                    </label>
                    <select
                      id="simCitySelect"
                      value={simCityId}
                      onChange={(e) => {
                        setSimCityId(e.target.value);
                        setPillToastVisible(false);
                      }}
                      disabled={simSource === 'browse'}
                      className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#0a0b0f] px-3 text-sm text-[#f5f6fa] outline-none transition-colors focus:border-[#f5a623]/60 disabled:opacity-45"
                    >
                      {SIMULATED_CITIES.map((city) => (
                        <option key={city.id} value={city.id}>
                          {city.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="simMovieSelect"
                      className="block text-xs font-medium text-[#9ca3b8]"
                    >
                      Movie detected on page
                    </label>
                    <select
                      id="simMovieSelect"
                      value={simMovieId}
                      onChange={(e) => setSimMovieId(e.target.value)}
                      disabled={simSource === 'browse'}
                      className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.1] bg-[#0a0b0f] px-3 text-sm text-[#f5f6fa] outline-none transition-colors focus:border-[#f5a623]/60 disabled:opacity-45"
                    >
                      {SIMULATED_MOVIES.map((movie) => (
                        <option key={movie.id} value={movie.id}>
                          {movie.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Mini Simulated Booking Page showing content.js Floating Pill */}
                <div className="mt-5 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0b0c12]">
                  <div className="flex items-center gap-2 border-b border-white/[0.06] bg-[#14161f] px-3 py-2 font-mono text-[11px] text-[#9ca3b8]">
                    <ExternalLink className="h-3 w-3 shrink-0 text-[#6b7285]" />
                    <span className="truncate">{simulatedUrl}</span>
                  </div>
                  <div className="relative flex min-h-[112px] flex-col justify-between p-4">
                    <div>
                      <div className="text-xs text-[#6b7285]">
                        {simSource === 'browse'
                          ? 'No supported ticketing page detected on this tab.'
                          : selectedCity.isLiveScrapeDemo
                            ? `Unlisted city · 3 live venues scraped from page DOM`
                            : `Auto-detected ${selectedCity.id} · ${selectedMovie.format}`}
                      </div>
                      <div className="mt-1 text-base font-semibold text-[#f5f6fa]">
                        {simSource === 'browse'
                          ? 'Standard Browser Tab'
                          : `${selectedMovie.title} — ${selectedCity.id}`}
                      </div>
                    </div>

                    {simSource !== 'browse' && (
                      <div className="mt-4 flex flex-col items-end gap-2">
                        {pillToastVisible && (
                          <div className="max-w-[300px] rounded-lg border border-[#f5a623]/40 bg-[#0a0b0f] px-3 py-2 text-[11px] leading-relaxed text-[#e4e8f5] shadow-lg">
                            Detected &ldquo;{selectedMovie.title}&rdquo; in {selectedCity.id}
                            {selectedCity.isLiveScrapeDemo ? ' (3 live venues found)' : ''}. Click
                            the <strong className="text-[#fcd34d]">CineVerse</strong> popup to
                            compare final payable prices.
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleSimPillClick}
                          className="inline-flex items-center gap-2 rounded-full border border-[#f5a623]/60 bg-[#14161f] px-3.5 py-2 text-xs font-semibold text-[#f5f6fa] transition-transform hover:-translate-y-0.5 hover:border-[#fcd34d] cursor-pointer"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: SOURCE_META[simSource].pillColor }}
                            aria-hidden="true"
                          />
                          Compare on CineVerse
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sm">
                <button
                  type="button"
                  onClick={() => setView('files')}
                  className="font-medium text-[#fcd34d] underline-offset-4 hover:underline cursor-pointer"
                >
                  Inspect all 8 updated files
                </button>
                <span className="text-[#4b5266]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setView('install')}
                  className="font-medium text-[#9ca3b8] transition-colors hover:text-[#f5f6fa] cursor-pointer"
                >
                  Read Chrome unpacked install guide
                </button>
              </div>
            </div>

            {/* Right Column: Authentic 420×600 Chrome Extension Popup Frame */}
            <div className="flex flex-col items-center lg:items-end">
              <div className="w-[444px] max-w-full rounded-2xl border border-white/[0.1] bg-[#161923] p-3 shadow-[0_28px_80px_rgba(0,0,0,0.65)]">
                <div className="mb-2.5 flex items-center justify-between px-1.5 text-[11px] text-[#9ca3b8]">
                  <span className="font-medium text-[#dce1ef]">
                    popup.html · 420 × 600px
                  </span>
                  <div className="flex items-center gap-2">
                    <img
                      src="/extension/icons/icon16.png"
                      alt="CineVerse toolbar icon"
                      className="h-4 w-4 rounded-sm"
                    />
                    <span className="text-[#6b7285]">v2.0.0 · MV3</span>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a0b0f]">
                  <iframe
                    ref={iframeRef}
                    src="/extension/popup.html"
                    title="CineVerse Chrome Extension Popup Live Preview"
                    width={420}
                    height={600}
                    className="block h-[600px] w-full border-0 bg-[#0a0b0f]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Quantitative Strip */}
          <div className="mt-12 grid grid-cols-2 gap-6 border-t border-white/[0.08] pt-8 md:grid-cols-4">
            {[
              { value: '16+', label: 'Indian cities covered', sub: 'Plus live scrape & default fallback' },
              { value: '8', label: 'Pan-India cinema chains', sub: 'PVR INOX · Cinepolis · Miraj · SPI' },
              { value: '8', label: 'Card & UPI offer rules', sub: 'ICICI · Axis · HDFC · Kotak · SBI' },
              { value: '0', label: 'External CDN dependencies', sub: 'Strict MV3 CSP compliant' },
            ].map((item) => (
              <div key={item.label}>
                <div className="text-3xl font-bold tracking-tight text-[#f5f6fa] tabular-nums">
                  {item.value}
                </div>
                <div className="mt-1 text-sm font-medium text-[#dce1ef]">{item.label}</div>
                <div className="mt-0.5 text-xs text-[#6b7285]">{item.sub}</div>
              </div>
            ))}
          </div>
        </main>
      )}

      {view === 'files' && <CodeInspector />}

      {view === 'install' && (
        <InstallGuide onDownloadZip={handleDownloadZip} downloading={downloading} />
      )}
    </div>
  );
}
