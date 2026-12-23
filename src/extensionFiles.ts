import JSZip from 'jszip';

export interface ExtensionFileEntry {
  path: string;
  label: string;
  role: string;
  language: 'json' | 'html' | 'css' | 'javascript' | 'binary';
}

export const EXTENSION_TEXT_FILES: ExtensionFileEntry[] = [
  {
    path: 'manifest.json',
    label: 'manifest.json',
    role: 'Manifest V3 v2.0.0 config, permissions, background worker, and content script',
    language: 'json',
  },
  {
    path: 'background.js',
    label: 'background.js',
    role: 'MV3 service worker opening the popup on floating pill click',
    language: 'javascript',
  },
  {
    path: 'popup.html',
    label: 'popup.html',
    role: 'Semantic popup markup (420×600px) with City & Area dropdowns and live banner',
    language: 'html',
  },
  {
    path: 'popup.css',
    label: 'popup.css',
    role: 'Obsidian & gold design system, compact All-India filter grid, and transitions',
    language: 'css',
  },
  {
    path: 'popup.js',
    label: 'popup.js',
    role: 'Multi-city filtering, live scrape fallback, fee/GST/offer engine, and storage sync',
    language: 'javascript',
  },
  {
    path: 'chart.js',
    label: 'chart.js',
    role: 'Self-contained HTML5 Canvas Mon–Sun bar+line chart with hover tooltips',
    language: 'javascript',
  },
  {
    path: 'content.js',
    label: 'content.js',
    role: 'Auto city & movie detection, live cinema/price scraper, and Shadow-DOM pill',
    language: 'javascript',
  },
  {
    path: 'data/cinemas.json',
    label: 'data/cinemas.json',
    role: 'City-keyed All-India dictionary (16 major cities + default tier-2/3 template)',
    language: 'json',
  },
  {
    path: 'data/offers.json',
    label: 'data/offers.json',
    role: '8 pan-India card & UPI offer rules (ICICI, Axis, HDFC, Kotak PVR, SBI, District, UPI)',
    language: 'json',
  },
];

export const EXTENSION_ICON_PATHS = [
  'icons/icon16.png',
  'icons/icon48.png',
  'icons/icon128.png',
];

export const SIMULATED_MOVIES = [
  { id: 'interstellar-imax', title: 'Interstellar (IMAX Re-Release)', format: 'IMAX 2D' },
  { id: 'kantara-chapter-1', title: 'Kantara: Chapter 1', format: 'Dolby Atmos' },
  { id: 'dune-messiah', title: 'Dune: Messiah', format: 'IMAX / 4DX' },
  { id: 'coolie-2d', title: 'Coolie', format: '2D' },
  { id: 'vikram-2', title: 'Kaithi 2', format: 'Dolby 7.1' },
];

export interface SimulatedCityOption {
  id: string;
  label: string;
  slug: string;
  isLiveScrapeDemo?: boolean;
}

export const SIMULATED_CITIES: SimulatedCityOption[] = [
  { id: 'Mumbai', label: 'Mumbai', slug: 'mumbai' },
  { id: 'Delhi NCR', label: 'Delhi NCR', slug: 'national-capital-region-ncr' },
  { id: 'Bengaluru', label: 'Bengaluru', slug: 'bengaluru' },
  { id: 'Hyderabad', label: 'Hyderabad', slug: 'hyderabad' },
  { id: 'Chennai', label: 'Chennai', slug: 'chennai' },
  { id: 'Kolkata', label: 'Kolkata', slug: 'kolkata' },
  { id: 'Pune', label: 'Pune', slug: 'pune' },
  { id: 'Kochi', label: 'Kochi', slug: 'kochi' },
  {
    id: 'Mysuru',
    label: 'Mysuru (Live Page Scrape Demo)',
    slug: 'mysuru',
    isLiveScrapeDemo: true,
  },
];

export const MYSURU_LIVE_SCRAPED_VENUES = [
  {
    id: 'live-1',
    name: 'PVR Garuda Mall Mysuru',
    area: 'Live Page',
    distanceKm: 1.4,
    chain: 'PVR INOX',
    screenType: '4K Atmos · Live',
    showtimeLabel: '07:10 PM',
    platformName: 'BookMyShow',
    basePrice: 210,
    convenienceFee: 26,
    url: 'https://in.bookmyshow.com/explore/movies-mysuru',
    isLiveScraped: true,
  },
  {
    id: 'live-2',
    name: 'DRC Cinemas BM Habitat',
    area: 'Live Page',
    distanceKm: 2.2,
    chain: 'Local Cinema',
    screenType: 'Dolby Atmos · Live',
    showtimeLabel: '06:45 PM',
    platformName: 'BookMyShow',
    basePrice: 175,
    convenienceFee: 21,
    url: 'https://in.bookmyshow.com/explore/movies-mysuru',
    isLiveScraped: true,
  },
  {
    id: 'live-3',
    name: 'INOX Mall of Mysore',
    area: 'Live Page',
    distanceKm: 2.8,
    chain: 'PVR INOX',
    screenType: 'Laser 2D · Live',
    showtimeLabel: '07:35 PM',
    platformName: 'BookMyShow',
    basePrice: 225,
    convenienceFee: 27,
    url: 'https://in.bookmyshow.com/explore/movies-mysuru',
    isLiveScraped: true,
  },
];

export async function downloadExtensionZip(): Promise<void> {
  const zip = new JSZip();

  await Promise.all([
    ...EXTENSION_TEXT_FILES.map(async (entry) => {
      const response = await fetch(`/extension/${entry.path}`);
      if (!response.ok) {
        throw new Error(`Failed to read ${entry.path}`);
      }
      const text = await response.text();
      zip.file(entry.path, text);
    }),
    ...EXTENSION_ICON_PATHS.map(async (iconPath) => {
      const response = await fetch(`/extension/${iconPath}`);
      if (!response.ok) {
        throw new Error(`Failed to read ${iconPath}`);
      }
      const blob = await response.blob();
      zip.file(iconPath, blob);
    }),
  ]);

  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'cineverse-extension-v2.0.0.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
