/**
 * CineVerse — All-India Content Script for BookMyShow & District
 * Auto-detects active city & movie title, scrapes visible cinema venues/prices
 * as a live fallback for smaller Indian cities, responds to popup.js requests,
 * and injects a Shadow-DOM isolated floating "Compare on CineVerse" pill.
 */

(function () {
  "use strict";

  const HOST = window.location.hostname.toLowerCase();
  const SOURCE = HOST.includes("bookmyshow.com")
    ? "bms"
    : HOST.includes("district.in")
      ? "district"
      : null;

  if (!SOURCE) return;

  const PILL_HOST_ID = "cineverse-floating-root";

  const CITY_ALIASES = [
    { canonical: "Mumbai", patterns: ["mumbai", "bombay", "navi-mumbai", "thane"] },
    {
      canonical: "Delhi NCR",
      patterns: [
        "national-capital-region-ncr",
        "delhi-ncr",
        "new-delhi",
        "delhi",
        "ncr",
        "gurgaon",
        "gurugram",
        "noida",
        "faridabad",
        "ghaziabad",
      ],
    },
    { canonical: "Bengaluru", patterns: ["bengaluru", "bangalore", "blr"] },
    { canonical: "Hyderabad", patterns: ["hyderabad", "secunderabad", "hyd"] },
    { canonical: "Chennai", patterns: ["chennai", "madras", "maa"] },
    { canonical: "Kolkata", patterns: ["kolkata", "calcutta", "howrah"] },
    { canonical: "Pune", patterns: ["pune", "pimpri"] },
    { canonical: "Ahmedabad", patterns: ["ahmedabad", "gandhinagar"] },
    { canonical: "Jaipur", patterns: ["jaipur"] },
    { canonical: "Kochi", patterns: ["kochi", "cochin", "ernakulam"] },
    { canonical: "Chandigarh", patterns: ["chandigarh", "mohali", "panchkula"] },
    { canonical: "Lucknow", patterns: ["lucknow"] },
    { canonical: "Indore", patterns: ["indore"] },
    { canonical: "Surat", patterns: ["surat"] },
    { canonical: "Nagpur", patterns: ["nagpur"] },
    { canonical: "Coimbatore", patterns: ["coimbatore"] },
  ];

  function toTitleCase(slug) {
    return slug
      .replace(/[-_]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  }

  function matchCanonicalCity(rawText) {
    if (!rawText) return null;
    const lower = rawText.toLowerCase().trim();
    for (const entry of CITY_ALIASES) {
      for (const pat of entry.patterns) {
        if (lower === pat || lower.includes(pat)) {
          return entry.canonical;
        }
      }
    }
    return null;
  }

  function detectCity() {
    const pathname = window.location.pathname.toLowerCase();

    // 1. Check known city aliases directly inside URL path
    const fromKnownUrl = matchCanonicalCity(pathname);
    if (fromKnownUrl) return fromKnownUrl;

    // 2. BookMyShow URL pattern: /explore/movies-{city} or /buytickets/.../{city}
    const bmsSlug = pathname.match(/\/(?:explore\/)?movies-([a-z-]+)/i);
    if (bmsSlug && bmsSlug[1]) {
      const slug = bmsSlug[1].split("/")[0];
      return matchCanonicalCity(slug) || toTitleCase(slug);
    }

    // 3. District URL pattern: /{city}/movies or /movies/{city}
    const distMatch = pathname.match(/^\/([a-z-]+)\/(?:movies|events|dining)/i);
    if (distMatch && distMatch[1] && distMatch[1] !== "explore") {
      return matchCanonicalCity(distMatch[1]) || toTitleCase(distMatch[1]);
    }
    const distMoviesMatch = pathname.match(/^\/movies\/([a-z-]+)/i);
    if (distMoviesMatch && distMoviesMatch[1] && distMoviesMatch[1] !== "tickets") {
      const seg = distMoviesMatch[1];
      if (!["now-showing", "upcoming", "imax", "hindi", "english"].includes(seg)) {
        return matchCanonicalCity(seg) || toTitleCase(seg);
      }
    }

    // 4. DOM location selector text in header
    const citySelectors = [
      'span[id="city-name"]',
      '[data-testid="city-selector"]',
      'header [class*="city"]',
      'header [class*="City"]',
      'header [class*="location"]',
      'header [class*="Location"]',
      'nav [class*="city"]',
      '[class*="sc-"] > span[class*="ellipsis"]',
    ];
    for (const sel of citySelectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent) {
        const text = el.textContent.trim();
        if (text.length >= 3 && text.length <= 28 && /^[a-zA-Z\s()-]+$/.test(text)) {
          return matchCanonicalCity(text) || text;
        }
      }
    }

    // 5. Fallback scan in document.title ("... in Mysuru | BookMyShow")
    const titleCity = document.title.match(/\bin\s+([A-Za-z][A-Za-z\s]{2,22}?)(?:\s*[|\-]|$)/i);
    if (titleCity && titleCity[1]) {
      const cleaned = titleCity[1].trim();
      if (!/^(hd|2d|3d|imax|4dx|hindi|english|tamil|telugu)$/i.test(cleaned)) {
        return matchCanonicalCity(cleaned) || cleaned;
      }
    }

    return null;
  }

  function cleanMovieTitle(raw) {
    if (!raw) return null;
    const cleaned = raw
      .split("|")[0]
      .split("(")[0]
      .replace(/\bMovie Tickets\b/gi, "")
      .replace(/\bBookMyShow\b/gi, "")
      .replace(/\bDistrict\b/gi, "")
      .replace(/\bOnline Booking\b/gi, "")
      .replace(/\bShowtimes\b/gi, "")
      .replace(/\b\d(?:\.\d)?\s*\/\s*10\b/g, "")
      .replace(/\b\d{1,3}%\s*(?:liked|rating)?\b/gi, "")
      .replace(/\b(UA|U\/A|U|A|S)\s*\d*\+?\b(?=\s*$)/g, "")
      .replace(/\s+in\s+[A-Za-z\s]+$/i, "")
      .replace(/[\s\-–—:]+$/g, "")
      .trim();
    return cleaned.length >= 2 ? cleaned : null;
  }

  function extractMovieTitleFromUrl() {
    const pathname = window.location.pathname || "";
    // BookMyShow: /movies/<city>/<movie-slug>/ET00439706
    const bmsMovie = pathname.match(/\/movies\/[^/]+\/([^/]+)\/ET\d+/i);
    if (bmsMovie && bmsMovie[1]) {
      return toTitleCase(bmsMovie[1]);
    }
    // BookMyShow buytickets: /buytickets/<movie-slug>-<city>/movie-...
    const bmsBuy = pathname.match(/\/buytickets\/([^/]+)\/movie-/i);
    if (bmsBuy && bmsBuy[1]) {
      const slug = bmsBuy[1].replace(/-(?:bengaluru|bangalore|mumbai|delhi|ncr|hyderabad|chennai|kolkata|pune|ahmedabad|jaipur|kochi|chandigarh|lucknow|indore|surat|nagpur|coimbatore)$/i, "");
      return toTitleCase(slug);
    }
    // District: /movies/<movie-slug>-movie-tickets or /<city>/movies/<movie-slug>
    const distMovie = pathname.match(/\/movies\/([a-z0-9-]+?)(?:-movie-tickets|\/|$)/i);
    if (
      distMovie &&
      distMovie[1] &&
      !["now-showing", "upcoming", "tickets", "bengaluru", "mumbai", "hyderabad", "chennai", "delhi", "pune", "kolkata"].includes(distMovie[1].toLowerCase())
    ) {
      return toTitleCase(distMovie[1]);
    }
    return null;
  }

  function detectMovieTitle() {
    // a) First h1 text
    const h1Text = document.querySelector("h1")?.textContent?.trim();
    if (h1Text) {
      const cleaned = cleanMovieTitle(h1Text);
      if (cleaned) return cleaned;
    }

    // b) OpenGraph title meta tag
    const ogContent = document.querySelector('meta[property="og:title"]')?.content;
    if (ogContent) {
      const cleaned = cleanMovieTitle(ogContent);
      if (cleaned) return cleaned;
    }

    // c) document.title split on | or ( with cleanup
    if (document.title) {
      const cleaned = cleanMovieTitle(document.title);
      if (cleaned) return cleaned;
    }

    // d) URL slug fallback (/movies/<city>/<movie-slug>/ET...)
    return extractMovieTitleFromUrl();
  }

  function detectFormat() {
    const scopeEl = document.querySelector("main") || document.body;
    const text = (
      (document.querySelector('meta[property="og:title"]')?.content || "") +
      " " +
      (scopeEl ? scopeEl.innerText.slice(0, 2500) : "")
    );
    const patterns = [
      /\bIMAX\s*3D\b/i,
      /\bIMAX\s*2D\b/i,
      /\b4DX\s*3D\b/i,
      /\b4DX\b/i,
      /\bDolby\s*Atmos\b/i,
      /\bHDR\b/i,
      /\bICE\b/i,
      /\b3D\b/,
      /\b2D\b/,
      /\bIMAX\b/i,
    ];
    for (const pat of patterns) {
      const m = text.match(pat);
      if (m) return m[0].replace(/\s+/g, " ").toUpperCase();
    }
    return null;
  }

  function extractLowestPrice(text) {
    if (!text) return null;
    const matches = [];
    const regex = /(?:₹|Rs\.?\s*|INR\s*)(\d{2,4})/gi;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const num = Number(m[1]);
      if (num >= 60 && num <= 2500) {
        matches.push(num);
      }
    }
    return matches.length > 0 ? Math.min(...matches) : null;
  }

  function extractFirstShowtime(text) {
    if (!text) return "07:00 PM";
    const m = text.match(/\b(0?[1-9]|1[0-2]):[0-5]\d\s*(?:AM|PM)\b/i);
    return m ? m[0].toUpperCase() : "07:00 PM";
  }

  /**
   * Live DOM fallback scraper for smaller Indian cities not yet in data/cinemas.json.
   * Reads visible cinema/venue names and ₹ prices directly from BookMyShow or District.
   */
  function scrapeVisibleCinemas() {
    const seen = new Set();
    const results = [];
    const platformName = SOURCE === "bms" ? "BookMyShow" : "District";

    const venueContainers = document.querySelectorAll(
      'li[data-venue-code], li[class*="list"], [data-testid*="venue"], [data-testid*="cinema"], [class*="venue-card"], [class*="CinemaCard"], [class*="cinema-item"]'
    );

    venueContainers.forEach((container) => {
      if (results.length >= 12) return;
      const nameEl = container.querySelector(
        'a.__venue-name, .__venue-name, [data-testid*="venue-name"], h2, h3, h4, a[href*="cinemas"], a[href*="venue"]'
      );
      const rawName = nameEl && nameEl.textContent ? nameEl.textContent.trim() : "";
      if (!rawName || rawName.length < 4 || rawName.length > 72) return;

      const key = rawName.toLowerCase();
      if (seen.has(key)) return;

      const blockText = container.textContent || "";
      const price = extractLowestPrice(blockText);
      const dataCat = container.getAttribute("data-price") || container.getAttribute("data-min-price");
      const attrPrice = dataCat ? Number(dataCat) : null;
      const finalBase = price || (attrPrice && attrPrice >= 60 ? attrPrice : null);

      if (!finalBase) return;

      seen.add(key);
      results.push({
        id: `live-${results.length + 1}`,
        name: rawName,
        area: "Live Page",
        distanceKm: Number((1.2 + results.length * 0.7).toFixed(1)),
        chain: /pvr|inox/i.test(rawName)
          ? "PVR INOX"
          : /cinepolis/i.test(rawName)
            ? "Cinepolis"
            : /miraj/i.test(rawName)
              ? "Miraj Cinemas"
              : /mukta/i.test(rawName)
                ? "Mukta A2"
                : "Local Cinema",
        screenType: /imax/i.test(blockText)
          ? "IMAX · Live"
          : /atmos/i.test(blockText)
            ? "Dolby Atmos · Live"
            : /4dx/i.test(blockText)
              ? "4DX · Live"
              : "Live Listing",
        showtimeLabel: extractFirstShowtime(blockText),
        platformName,
        basePrice: finalBase,
        convenienceFee: Math.max(18, Math.round(finalBase * 0.12)),
        url: window.location.href,
        isLiveScraped: true,
      });
    });

    return results;
  }

  function getContextPayload() {
    const city = detectCity();
    const movieTitle = detectMovieTitle();
    const format = detectFormat();
    const livePrices = scrapeVisibleCinemas();

    return {
      source: SOURCE,
      movieTitle,
      city,
      format,
      livePrices,
      scrapedCinemas: livePrices,
      url: window.location.href,
      detectedAt: Date.now(),
    };
  }

  // Respond to popup.js requests
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === "CINEVERSE_GET_CONTEXT") {
        sendResponse(getContextPayload());
      }
      return true;
    });
  }

  // Inject isolated floating "Compare on CineVerse" pill
  function injectFloatingPill() {
    if (document.getElementById(PILL_HOST_ID)) return;

    const host = document.createElement("div");
    host.id = PILL_HOST_ID;
    host.style.position = "fixed";
    host.style.right = "20px";
    host.style.bottom = "20px";
    host.style.zIndex = "2147483640";
    host.style.fontFamily = '"SF Pro Display", "Segoe UI", system-ui, sans-serif';

    const shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      .cv-float-wrap {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 8px;
      }
      .cv-float-toast {
        max-width: 265px;
        padding: 9px 12px;
        border-radius: 10px;
        background: rgba(10, 11, 15, 0.96);
        border: 1px solid rgba(245, 166, 35, 0.45);
        color: #f5f6fa;
        font-size: 11.5px;
        line-height: 1.45;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
      }
      .cv-float-toast strong {
        color: #fcd34d;
      }
      .cv-float-pill {
        display: inline-flex;
        align-items: center;
        border-radius: 999px;
        background: linear-gradient(135deg, #14161f 0%, #0a0b0f 100%);
        border: 1px solid rgba(245, 166, 35, 0.62);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55), 0 0 16px rgba(245, 166, 35, 0.18);
        transition: transform 160ms cubic-bezier(0.16, 1, 0.3, 1), border-color 160ms ease, box-shadow 160ms ease;
        overflow: hidden;
      }
      .cv-float-pill:hover {
        transform: translateY(-2px);
        border-color: #fcd34d;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65), 0 0 22px rgba(245, 166, 35, 0.3);
      }
      .cv-float-trigger {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 9px 6px 9px 12px;
        border: none;
        background: transparent;
        color: #f5f6fa;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: -0.01em;
        cursor: pointer;
      }
      .cv-float-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        margin-right: 6px;
        border: none;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.08);
        color: #9ca3b8;
        font-size: 12px;
        line-height: 1;
        cursor: pointer;
      }
      .cv-float-close:hover {
        background: rgba(239, 68, 68, 0.25);
        color: #fca5a5;
      }
      .cv-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: ${SOURCE === "bms" ? "#ef4444" : "#10b981"};
        box-shadow: 0 0 8px ${SOURCE === "bms" ? "#ef4444" : "#10b981"};
      }
    `;

    const wrap = document.createElement("div");
    wrap.className = "cv-float-wrap";

    const toast = document.createElement("div");
    toast.className = "cv-float-toast";
    toast.hidden = true;

    const pill = document.createElement("div");
    pill.className = "cv-float-pill";

    const triggerBtn = document.createElement("button");
    triggerBtn.type = "button";
    triggerBtn.className = "cv-float-trigger";

    const dot = document.createElement("span");
    dot.className = "cv-dot";

    const label = document.createElement("span");
    label.textContent = "Compare on CineVerse";

    triggerBtn.appendChild(dot);
    triggerBtn.appendChild(label);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "cv-float-close";
    closeBtn.setAttribute("aria-label", "Hide CineVerse button");
    closeBtn.textContent = "×";

    pill.appendChild(triggerBtn);
    pill.appendChild(closeBtn);

    let toastTimer = null;
    function showFallbackToast() {
      const ctx = getContextPayload();
      const movieLabel = ctx.movieTitle ? `"${ctx.movieTitle}"` : "this movie";
      const cityLabel = ctx.city ? ` in ${ctx.city}` : "";
      const scrapedNote =
        ctx.scrapedCinemas.length > 0
          ? ` (${ctx.scrapedCinemas.length} live venues found)`
          : "";

      toast.textContent = "";
      toast.appendChild(document.createTextNode(`Detected ${movieLabel}${cityLabel}${scrapedNote}. Open the `));
      const bold = document.createElement("strong");
      bold.textContent = "CineVerse";
      toast.appendChild(bold);
      toast.appendChild(
        document.createTextNode(" toolbar icon to compare final payable prices & card offers.")
      );
      toast.hidden = false;

      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.hidden = true;
      }, 4800);
    }

    triggerBtn.addEventListener("click", () => {
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({ action: "OPEN_CINEVERSE_POPUP" }, (response) => {
          if (chrome.runtime.lastError || !response || !response.ok) {
            showFallbackToast();
          }
        });
        return;
      }
      showFallbackToast();
    });

    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      host.remove();
    });

    wrap.appendChild(toast);
    wrap.appendChild(pill);
    shadow.appendChild(style);
    shadow.appendChild(wrap);
    document.body.appendChild(host);
  }

  if (document.body) {
    injectFloatingPill();
  } else {
    document.addEventListener("DOMContentLoaded", injectFloatingPill);
  }
})();
