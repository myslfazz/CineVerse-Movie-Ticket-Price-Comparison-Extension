/**
 * CineVerse — All-India Popup Controller (Vanilla ES6+, Zero External Dependencies)
 * Strict Manifest V3 CSP compliant: no inline scripts, no eval, no innerHTML with untrusted data.
 */

(function () {
  "use strict";

  const STORAGE_KEY = "cineverse_prefs_v2";
  const OTHER_CITY_KEY = "Other";
  const hasChromeApi = typeof chrome !== "undefined" && Boolean(chrome.runtime && chrome.runtime.id);

  const DEFAULT_PREFS = {
    city: "Mumbai",
    area: "All",
    budget: 550,
    offerId: "none",
    tier: "matinee",
    tickets: 2,
    movieId: null,
    activeTab: "compare",
    graphScope: "area",
  };

  let dataset = null;
  let offersData = [];
  let prefs = { ...DEFAULT_PREFS };
  let tabContext = {
    source: "browse",
    label: "Browse Mode",
    movieTitle: null,
    format: null,
    city: null,
    scrapedCinemas: [],
  };
  let chartInstance = null;
  let filterTimer = null;

  const els = {};

  function cacheElements() {
    els.statusBadge = document.getElementById("statusBadge");
    els.statusText = document.getElementById("statusText");
    els.movieSourceLabel = document.getElementById("movieSourceLabel");
    els.movieTitle = document.getElementById("movieTitle");
    els.movieSelect = document.getElementById("movieSelect");
    els.movieFormat = document.getElementById("movieFormat");
    els.citySelect = document.getElementById("citySelect");
    els.areaSelect = document.getElementById("areaSelect");
    els.offerSelect = document.getElementById("offerSelect");
    els.offerHint = document.getElementById("offerHint");
    els.budgetSlider = document.getElementById("budgetSlider");
    els.budgetPill = document.getElementById("budgetPill");
    els.qtyDec = document.getElementById("qtyDec");
    els.qtyInc = document.getElementById("qtyInc");
    els.qtyValue = document.getElementById("qtyValue");
    els.tierButtons = Array.from(document.querySelectorAll(".cv-tier-btn"));
    els.tabCompare = document.getElementById("tabCompare");
    els.tabGraph = document.getElementById("tabGraph");
    els.tabSlider = document.getElementById("tabSlider");
    els.panelCompare = document.getElementById("panelCompare");
    els.panelGraph = document.getElementById("panelGraph");
    els.liveBanner = document.getElementById("liveBanner");
    els.liveBannerText = document.getElementById("liveBannerText");
    els.resultCount = document.getElementById("resultCount");
    els.dealsList = document.getElementById("dealsList");
    els.emptyState = document.getElementById("emptyState");
    els.resetFiltersBtn = document.getElementById("resetFiltersBtn");
    els.graphCinemaSelect = document.getElementById("graphCinemaSelect");
    els.graphScopeSubtitle = document.getElementById("graphScopeSubtitle");
    els.insightTitle = document.getElementById("insightTitle");
    els.insightCopy = document.getElementById("insightCopy");
    els.dayStatsGrid = document.getElementById("dayStatsGrid");
  }

  function formatINR(amount) {
    return `₹${Math.round(amount).toLocaleString("en-IN")}`;
  }

  function getPlatformClass(name) {
    const lower = String(name).toLowerCase();
    if (lower.includes("bookmyshow")) return "cv-plat-bms";
    if (lower.includes("district")) return "cv-plat-district";
    if (lower.includes("pvr")) return "cv-plat-pvr";
    if (lower.includes("cinepolis")) return "cv-plat-cinepolis";
    return "cv-plat-direct";
  }

  function getKnownCityNames() {
    if (!dataset) return [];
    if (Array.isArray(dataset.cityList) && dataset.cityList.length > 0) {
      return dataset.cityList;
    }
    return Object.keys(dataset.cities || {}).filter((k) => k !== "default");
  }

  function resolveKnownCity(rawCity) {
    if (!rawCity) return null;
    const lower = rawCity.toLowerCase().trim();
    const list = getKnownCityNames();
    const exact = list.find((c) => c.toLowerCase() === lower);
    if (exact) return exact;
    const partial = list.find(
      (c) => lower.includes(c.toLowerCase()) || c.toLowerCase().includes(lower)
    );
    return partial || null;
  }

  function getActiveCityLabel() {
    if (prefs.city === OTHER_CITY_KEY) {
      return tabContext.city || "Other Indian City";
    }
    return prefs.city;
  }

  function getCityDataset() {
    const cities = (dataset && dataset.cities) || {};
    if (prefs.city !== OTHER_CITY_KEY && cities[prefs.city]) {
      return {
        areas: cities[prefs.city].areas || [],
        cinemas: cities[prefs.city].cinemas || [],
        isLiveFallback: false,
      };
    }

    // Check if content.js scraped live cinemas on the active page
    const scraped = Array.isArray(tabContext.scrapedCinemas) ? tabContext.scrapedCinemas : [];
    if (scraped.length > 0) {
      const normalized = scraped.map((item, idx) => ({
        id: item.id || `live-${idx + 1}`,
        name: item.name,
        area: item.area || "Live Page",
        distanceKm: Number(item.distanceKm) || Number((1.2 + idx * 0.6).toFixed(1)),
        chain: item.chain || "Local Cinema",
        screenType: item.screenType || "Live Listing",
        isPeakHour: false,
        isLiveScraped: true,
        showtimes: {
          morning: { label: item.showtimeLabel || "10:00 AM", tier: "Morning", delta: -25 },
          matinee: { label: item.showtimeLabel || "02:00 PM", tier: "Matinee", delta: 0 },
          evening: { label: item.showtimeLabel || "07:15 PM", tier: "Evening", delta: 20 },
        },
        platforms: [
          {
            name: item.platformName || "BookMyShow",
            basePrice: Number(item.basePrice) || 180,
            convenienceFee: Number(item.convenienceFee) || 24,
            url: item.url || "https://in.bookmyshow.com",
          },
          {
            name: "Direct Site",
            basePrice: Math.max(90, Number(item.basePrice) - 5),
            convenienceFee: Math.max(10, Math.round((Number(item.convenienceFee) || 24) * 0.5)),
            url: item.url || "https://www.district.in/movies",
          },
        ],
        weeklyTrend: buildSyntheticWeeklyTrend(Number(item.basePrice) || 180),
      }));

      return {
        areas: ["Live Page"],
        cinemas: normalized,
        isLiveFallback: true,
      };
    }

    // Fallback to default pan-India template for tier-2/tier-3 cities
    const fallback = cities.default || { areas: ["City Center"], cinemas: [] };
    return {
      areas: fallback.areas || ["City Center"],
      cinemas: fallback.cinemas || [],
      isLiveFallback: false,
    };
  }

  function buildSyntheticWeeklyTrend(base) {
    const b = Math.max(100, Math.round(base));
    return [
      Math.round(b * 0.88),
      Math.round(b * 0.8),
      Math.round(b * 0.84),
      Math.round(b * 0.91),
      Math.round(b * 1.12),
      Math.round(b * 1.24),
      Math.round(b * 1.18),
    ];
  }

  function loadPrefs() {
    return new Promise((resolve) => {
      if (hasChromeApi && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([STORAGE_KEY], (result) => {
          if (result && result[STORAGE_KEY]) {
            resolve({ ...DEFAULT_PREFS, ...result[STORAGE_KEY] });
          } else {
            resolve({ ...DEFAULT_PREFS });
          }
        });
        return;
      }

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          resolve({ ...DEFAULT_PREFS, ...JSON.parse(raw) });
          return;
        }
      } catch (_err) {
        // Ignore storage errors
      }
      resolve({ ...DEFAULT_PREFS });
    });
  }

  function savePrefs() {
    if (hasChromeApi && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [STORAGE_KEY]: prefs });
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_err) {
      // Ignore storage errors
    }
  }

  async function loadLocalData() {
    const [cinemasRes, offersRes] = await Promise.all([
      fetch("data/cinemas.json"),
      fetch("data/offers.json"),
    ]);
    dataset = await cinemasRes.json();
    const offersJson = await offersRes.json();
    offersData = Array.isArray(offersJson.offers) ? offersJson.offers : [];
  }

  function parseMovieSlugFromUrl(rawUrl) {
    if (!rawUrl) return null;
    try {
      const pathname = new URL(rawUrl).pathname;
      const bmsMovie = pathname.match(/\/movies\/[^/]+\/([^/]+)\/ET\d+/i);
      if (bmsMovie && bmsMovie[1]) {
        return bmsMovie[1]
          .replace(/[-_]+/g, " ")
          .trim()
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
      }
      const bmsBuy = pathname.match(/\/buytickets\/([^/]+)\/movie-/i);
      if (bmsBuy && bmsBuy[1]) {
        return bmsBuy[1]
          .replace(/-(?:bengaluru|bangalore|mumbai|delhi|ncr|hyderabad|chennai|kolkata|pune|ahmedabad|jaipur|kochi|chandigarh|lucknow|indore|surat|nagpur|coimbatore)$/i, "")
          .replace(/[-_]+/g, " ")
          .trim()
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
      }
      const distMovie = pathname.match(/\/movies\/([a-z0-9-]+?)(?:-movie-tickets|\/|$)/i);
      if (
        distMovie &&
        distMovie[1] &&
        !["now-showing", "upcoming", "tickets", "bengaluru", "mumbai", "hyderabad", "chennai", "delhi", "pune", "kolkata"].includes(distMovie[1].toLowerCase())
      ) {
        return distMovie[1]
          .replace(/[-_]+/g, " ")
          .trim()
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  function updateMovieHeaderDisplay() {
    if (tabContext.source !== "browse" && tabContext.movieTitle) {
      els.movieTitle.textContent = tabContext.movieTitle;
      els.movieTitle.hidden = false;
      els.movieSelect.hidden = true;
      els.movieFormat.textContent = tabContext.format || "—";
      return;
    }
    if (tabContext.source !== "browse") {
      els.movieTitle.textContent = "Detecting movie...";
      els.movieTitle.hidden = false;
      els.movieSelect.hidden = true;
      els.movieFormat.textContent = tabContext.format || "—";
      return;
    }
    // Browse Mode: allow picking a movie from the dropdown
    els.movieTitle.hidden = true;
    els.movieSelect.hidden = false;
    els.movieFormat.textContent = getCurrentMovie().format || "—";
  }

  function getCurrentMovie() {
    if (!dataset || !Array.isArray(dataset.movies)) {
      return { id: "live", title: tabContext.movieTitle || "Movie", format: tabContext.format || "—", priceMultiplier: 1 };
    }
    if (tabContext.source !== "browse" && tabContext.movieTitle) {
      const normalized = tabContext.movieTitle.toLowerCase();
      const matched = dataset.movies.find((m) => {
        const cleanTitle = m.title.toLowerCase().split("(")[0].trim();
        return normalized.includes(cleanTitle) || cleanTitle.includes(normalized);
      });
      if (matched) return matched;
      return {
        id: "live",
        title: tabContext.movieTitle,
        format: tabContext.format || "—",
        priceMultiplier: 1,
      };
    }
    return (
      (prefs.movieId && dataset.movies.find((m) => m.id === prefs.movieId)) ||
      dataset.movies[0]
    );
  }

  function getCurrentOffer() {
    return (
      offersData.find((o) => o.id === prefs.offerId) ||
      offersData[0] || {
        id: "none",
        name: "No Card / Offer",
        type: "none",
        minTickets: 1,
        minOrderAmount: 0,
        platforms: [],
        waiveFee: false,
        maxCap: 0,
        percentOff: 0,
        flatOff: 0,
      }
    );
  }

  function applyDetectedContext(ctx) {
    if (!ctx) return;

    const detectedCity = ctx.city ? String(ctx.city).trim() : null;
    const matchedKnownCity = resolveKnownCity(detectedCity);
    const liveList = Array.isArray(ctx.livePrices)
      ? ctx.livePrices
      : Array.isArray(ctx.scrapedCinemas)
        ? ctx.scrapedCinemas
        : [];
    const nextMovieTitle = ctx.movieTitle ? String(ctx.movieTitle).trim() : null;
    const nextFormat = ctx.format ? String(ctx.format).trim() : null;

    tabContext = {
      source: ctx.source || "browse",
      label:
        ctx.source === "bms"
          ? detectedCity
            ? `BMS · ${detectedCity}`
            : "BMS Detected"
          : ctx.source === "district"
            ? detectedCity
              ? `District · ${detectedCity}`
              : "District Detected"
            : "Browse Mode",
      movieTitle: nextMovieTitle || (ctx.source !== "browse" ? tabContext.movieTitle : null),
      format: nextFormat || (ctx.source !== "browse" ? tabContext.format : null),
      city: detectedCity,
      scrapedCinemas: liveList,
    };

    // Update header badge
    els.statusBadge.className = "cv-status-badge";
    if (tabContext.source === "bms") {
      els.statusBadge.classList.add("cv-status-bms");
      els.movieSourceLabel.textContent = detectedCity
        ? `BookMyShow · ${detectedCity}`
        : "Detected on BookMyShow";
    } else if (tabContext.source === "district") {
      els.statusBadge.classList.add("cv-status-district");
      els.movieSourceLabel.textContent = detectedCity
        ? `District · ${detectedCity}`
        : "Detected on District";
    } else {
      els.statusBadge.classList.add("cv-status-browse");
      els.movieSourceLabel.textContent = `Now Showing · ${getActiveCityLabel()}`;
    }
    els.statusText.textContent = tabContext.label;

    // Auto-select detected city when browsing BookMyShow or District
    if (tabContext.source !== "browse" && detectedCity) {
      if (matchedKnownCity) {
        prefs.city = matchedKnownCity;
      } else {
        prefs.city = OTHER_CITY_KEY;
      }
      prefs.area = "All";
      prefs.graphScope = "area";
      populateCitySelect();
      populateAreaSelect();
      populateGraphCinemaSelect();
    }

    // Update top movie title & format directly
    updateMovieHeaderDisplay();
  }

  function detectActiveTab() {
    if (!hasChromeApi || !chrome.tabs) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const active = tabs && tabs[0];
      if (!active || !active.id) return;

      const url = active.url || "";
      if (!url.includes("bookmyshow.com") && !url.includes("district.in")) {
        applyDetectedContext({
          source: "browse",
          movieTitle: null,
          format: null,
          city: null,
          livePrices: [],
        });
        renderAll(false);
        return;
      }

      // Immediately show movie title parsed from tab.url before content.js responds
      const immediateSource = url.includes("bookmyshow.com") ? "bms" : "district";
      const slugTitle = parseMovieSlugFromUrl(url);
      if (slugTitle) {
        tabContext.source = immediateSource;
        tabContext.movieTitle = slugTitle;
        els.movieTitle.textContent = slugTitle;
        els.movieTitle.hidden = false;
        els.movieSelect.hidden = true;
      } else {
        els.movieTitle.textContent = "Detecting movie...";
        els.movieTitle.hidden = false;
        els.movieSelect.hidden = true;
      }

      chrome.tabs.sendMessage(active.id, { type: "CINEVERSE_GET_CONTEXT" }, (response) => {
        if (chrome.runtime.lastError || !response) {
          applyDetectedContext({
            source: immediateSource,
            movieTitle: slugTitle,
            format: null,
            city: null,
            livePrices: [],
          });
          renderAll(false);
          return;
        }
        applyDetectedContext({
          ...response,
          source: immediateSource,
          movieTitle: response.movieTitle || slugTitle,
        });
        renderAll(false);
      });
    });
  }

  function populateCitySelect() {
    els.citySelect.textContent = "";
    const cityNames = getKnownCityNames();
    cityNames.forEach((cityName) => {
      const opt = document.createElement("option");
      opt.value = cityName;
      opt.textContent = cityName;
      els.citySelect.appendChild(opt);
    });

    const otherOpt = document.createElement("option");
    otherOpt.value = OTHER_CITY_KEY;
    otherOpt.textContent = tabContext.city && !resolveKnownCity(tabContext.city)
      ? `Other (${tabContext.city})`
      : "Other / Auto-Detected";
    els.citySelect.appendChild(otherOpt);

    const validValues = new Set([...cityNames, OTHER_CITY_KEY]);
    if (!validValues.has(prefs.city)) {
      prefs.city = cityNames[0] || OTHER_CITY_KEY;
    }
    els.citySelect.value = prefs.city;
  }

  function populateAreaSelect() {
    const { areas } = getCityDataset();
    els.areaSelect.textContent = "";

    const allOpt = document.createElement("option");
    allOpt.value = "All";
    allOpt.textContent = `All ${getActiveCityLabel()}`;
    els.areaSelect.appendChild(allOpt);

    areas.forEach((area) => {
      const opt = document.createElement("option");
      opt.value = area;
      opt.textContent = area;
      els.areaSelect.appendChild(opt);
    });

    const isValid = prefs.area === "All" || areas.includes(prefs.area);
    prefs.area = isValid ? prefs.area : "All";
    els.areaSelect.value = prefs.area;
  }

  function populateSelects() {
    // Movies (used in Browse Mode when no active BMS/District movie is detected)
    els.movieSelect.textContent = "";
    dataset.movies.forEach((movie) => {
      const opt = document.createElement("option");
      opt.value = movie.id;
      opt.textContent = `${movie.title} (${movie.language})`;
      els.movieSelect.appendChild(opt);
    });
    if (prefs.movieId && dataset.movies.some((m) => m.id === prefs.movieId)) {
      els.movieSelect.value = prefs.movieId;
    }
    updateMovieHeaderDisplay();

    // Cities & Areas
    populateCitySelect();
    populateAreaSelect();

    // Offers
    els.offerSelect.textContent = "";
    offersData.forEach((offer) => {
      const opt = document.createElement("option");
      opt.value = offer.id;
      opt.textContent = offer.name;
      els.offerSelect.appendChild(opt);
    });
    const offerValid = offersData.some((o) => o.id === prefs.offerId);
    if (!offerValid) prefs.offerId = "none";
    els.offerSelect.value = prefs.offerId;

    // Budget & Tickets
    els.budgetSlider.value = String(prefs.budget);
    updateSliderVisual();
    els.qtyValue.textContent = String(prefs.tickets);

    // Showtime tier buttons
    els.tierButtons.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tier === prefs.tier);
    });

    populateGraphCinemaSelect();
  }

  function populateGraphCinemaSelect() {
    const prevValue = prefs.graphScope || "area";
    const { cinemas } = getCityDataset();
    els.graphCinemaSelect.textContent = "";

    const scopeOpt = document.createElement("option");
    scopeOpt.value = "area";
    scopeOpt.textContent =
      prefs.area === "All" ? `${getActiveCityLabel()} Avg` : `${prefs.area} Avg`;
    els.graphCinemaSelect.appendChild(scopeOpt);

    const matching = cinemas.filter((c) => prefs.area === "All" || c.area === prefs.area);
    matching.forEach((cinema) => {
      const opt = document.createElement("option");
      opt.value = cinema.id;
      opt.textContent = cinema.name;
      els.graphCinemaSelect.appendChild(opt);
    });

    const stillValid = Array.from(els.graphCinemaSelect.options).some(
      (opt) => opt.value === prevValue
    );
    prefs.graphScope = stillValid ? prevValue : "area";
    els.graphCinemaSelect.value = prefs.graphScope;
  }

  function updateSliderVisual() {
    const min = Number(els.budgetSlider.min);
    const max = Number(els.budgetSlider.max);
    const val = Number(els.budgetSlider.value);
    const pct = ((val - min) / (max - min)) * 100;
    els.budgetSlider.style.setProperty("--range-pct", `${pct}%`);
    els.budgetPill.textContent = formatINR(val);
  }

  function updateOfferHint() {
    const offer = getCurrentOffer();
    if (!offer || offer.id === "none") {
      els.offerHint.hidden = true;
      return;
    }

    if (prefs.tickets < offer.minTickets) {
      els.offerHint.textContent = `${offer.shortLabel} needs at least ${offer.minTickets} tickets to apply. Tap + to unlock.`;
      els.offerHint.hidden = false;
      return;
    }

    els.offerHint.textContent = offer.terms;
    els.offerHint.hidden = false;
  }

  function computePlatformDeal(cinema, platform, movie, offer) {
    const showtime = cinema.showtimes[prefs.tier] || cinema.showtimes.matinee;
    const gstRate = dataset.gstOnFeePercent || 18;
    const tickets = prefs.tickets;

    const basePerTicket = cinema.isLiveScraped
      ? Math.max(60, Math.round(platform.basePrice + showtime.delta))
      : Math.max(
          85,
          Math.round((platform.basePrice + showtime.delta) * movie.priceMultiplier)
        );
    const baseTotal = basePerTicket * tickets;

    const standardFeePerTicket = platform.convenienceFee;
    const standardGstPerTicket = Math.round((standardFeePerTicket * gstRate) / 100);
    const standardFeeTotal = (standardFeePerTicket + standardGstPerTicket) * tickets;

    const isPlatformEligible = offer.platforms.includes(platform.name);
    const feeWaived = Boolean(offer.waiveFee && isPlatformEligible);
    const appliedFeeTotal = feeWaived ? 0 : standardFeeTotal;

    const preDiscountTotal = baseTotal + appliedFeeTotal;
    let offerDiscount = 0;

    if (
      offer.id !== "none" &&
      isPlatformEligible &&
      tickets >= offer.minTickets &&
      baseTotal + standardFeeTotal >= (offer.minOrderAmount || 0)
    ) {
      if (offer.type === "bogo") {
        offerDiscount = Math.min(basePerTicket, offer.maxCap || basePerTicket);
      } else if (offer.type === "percent") {
        const raw = Math.round((baseTotal * offer.percentOff) / 100);
        offerDiscount = offer.maxCap ? Math.min(raw, offer.maxCap) : raw;
      } else if (offer.type === "flat") {
        offerDiscount = offer.flatOff || 0;
      }
    }

    const finalPayable = Math.max(0, preDiscountTotal - offerDiscount);
    const finalPerTicket = Math.round(finalPayable / tickets);
    const feeSavings = feeWaived ? standardFeeTotal : 0;

    return {
      cinemaId: cinema.id,
      cinemaName: cinema.name,
      area: cinema.area,
      distanceKm: cinema.distanceKm,
      chain: cinema.chain || "",
      screenType: cinema.screenType,
      isPeakHour: Boolean(cinema.isPeakHour && prefs.tier === "evening"),
      isLiveScraped: Boolean(cinema.isLiveScraped),
      showtimeLabel: showtime.label,
      platformName: platform.name,
      bookingUrl: platform.url,
      tickets,
      baseTotal,
      feeTotal: appliedFeeTotal,
      standardTotal: baseTotal + standardFeeTotal,
      offerDiscount,
      feeSavings,
      finalPayable,
      finalPerTicket,
    };
  }

  function buildDealsList() {
    const movie = getCurrentMovie();
    const offer = getCurrentOffer();
    const { cinemas, isLiveFallback } = getCityDataset();

    const filteredCinemas = cinemas.filter(
      (c) => prefs.area === "All" || c.area === prefs.area
    );

    const allDeals = [];
    filteredCinemas.forEach((cinema) => {
      const cinemaDeals = cinema.platforms.map((platform) =>
        computePlatformDeal(cinema, platform, movie, offer)
      );
      const maxStandardInCinema = Math.max(...cinemaDeals.map((d) => d.standardTotal));

      cinemaDeals.forEach((deal) => {
        deal.savings = Math.max(0, maxStandardInCinema - deal.finalPayable);
        if (deal.finalPerTicket <= prefs.budget) {
          allDeals.push(deal);
        }
      });
    });

    allDeals.sort((a, b) => a.finalPayable - b.finalPayable || a.distanceKm - b.distanceKm);
    return { deals: allDeals, isLiveFallback };
  }

  function renderDeals(withSkeleton) {
    if (withSkeleton) {
      els.dealsList.textContent = "";
      els.emptyState.hidden = true;
      for (let i = 0; i < 3; i += 1) {
        const sk = document.createElement("div");
        sk.className = "cv-skeleton";
        els.dealsList.appendChild(sk);
      }
      if (filterTimer) clearTimeout(filterTimer);
      filterTimer = setTimeout(() => renderDeals(false), 110);
      return;
    }

    const { deals, isLiveFallback } = buildDealsList();
    els.dealsList.textContent = "";

    if (isLiveFallback) {
      els.liveBanner.hidden = false;
      els.liveBannerText.textContent = `Live prices scraped from ${getActiveCityLabel()} (${tabContext.scrapedCinemas.length} venues)`;
    } else if (prefs.city === OTHER_CITY_KEY) {
      els.liveBanner.hidden = false;
      els.liveBannerText.textContent = `Showing typical tier-2/3 estimates for ${getActiveCityLabel()}`;
    } else {
      els.liveBanner.hidden = true;
    }

    const plural = deals.length === 1 ? "deal" : "deals";
    els.resultCount.textContent = `${deals.length} ${plural} in ${getActiveCityLabel()} ≤ ${formatINR(prefs.budget)}/ea`;

    if (deals.length === 0) {
      els.emptyState.hidden = false;
      return;
    }

    els.emptyState.hidden = true;

    deals.forEach((deal, idx) => {
      const card = document.createElement("a");
      card.className = idx === 0 ? "cv-card is-best" : "cv-card";
      card.href = deal.bookingUrl;
      card.target = "_blank";
      card.rel = "noopener noreferrer";
      card.setAttribute(
        "aria-label",
        `${deal.cinemaName} on ${deal.platformName}, final payable ${formatINR(deal.finalPayable)}`
      );

      if (idx === 0) {
        const ribbon = document.createElement("span");
        ribbon.className = "cv-best-ribbon";
        ribbon.textContent = "BEST DEAL";
        card.appendChild(ribbon);
      }

      const top = document.createElement("div");
      top.className = "cv-card-top";

      const info = document.createElement("div");
      info.className = "cv-cinema-info";

      const name = document.createElement("div");
      name.className = "cv-cinema-name";
      name.textContent = deal.cinemaName;

      const sub = document.createElement("div");
      sub.className = "cv-cinema-sub";
      sub.textContent = `${deal.area} · ${deal.distanceKm} km · ${deal.screenType}`;

      info.appendChild(name);
      info.appendChild(sub);

      const badges = document.createElement("div");
      badges.className = "cv-badges-right";

      const plat = document.createElement("span");
      plat.className = `cv-platform-badge ${getPlatformClass(deal.platformName)}`;
      plat.textContent = deal.platformName;
      badges.appendChild(plat);

      if (deal.isLiveScraped) {
        const liveTag = document.createElement("span");
        liveTag.className = "cv-live-tag";
        liveTag.textContent = "Live Page";
        badges.appendChild(liveTag);
      } else if (deal.isPeakHour) {
        const surge = document.createElement("span");
        surge.className = "cv-surge-tag";
        surge.textContent = "Peak Surge";
        badges.appendChild(surge);
      }

      top.appendChild(info);
      top.appendChild(badges);
      card.appendChild(top);

      const breakdown = document.createElement("div");
      breakdown.className = "cv-breakdown";
      const feeLabel = deal.feeSavings > 0 ? "₹0 (waived)" : formatINR(deal.feeTotal);
      breakdown.textContent =
        `Base ${formatINR(deal.baseTotal)} + Fee/GST ${feeLabel} − Offer ${formatINR(deal.offerDiscount)}`;
      card.appendChild(breakdown);

      const bottom = document.createElement("div");
      bottom.className = "cv-card-bottom";

      const priceGroup = document.createElement("div");
      priceGroup.className = "cv-price-group";

      const finalEl = document.createElement("span");
      finalEl.className = "cv-final-price";
      finalEl.textContent = formatINR(deal.finalPayable);
      priceGroup.appendChild(finalEl);

      const perEl = document.createElement("span");
      perEl.className = "cv-per-ticket";
      perEl.textContent =
        deal.tickets > 1 ? `(${formatINR(deal.finalPerTicket)}/ea)` : deal.showtimeLabel;
      priceGroup.appendChild(perEl);

      const ctaSide = document.createElement("div");
      ctaSide.className = "cv-card-cta-side";

      if (deal.tickets > 1) {
        const timeChip = document.createElement("span");
        timeChip.className = "cv-showtime-chip";
        timeChip.textContent = deal.showtimeLabel;
        ctaSide.appendChild(timeChip);
      }

      if (deal.savings > 0) {
        const saveEl = document.createElement("span");
        saveEl.className = "cv-save-badge";
        saveEl.textContent = `Save ${formatINR(deal.savings)}`;
        ctaSide.appendChild(saveEl);
      }

      bottom.appendChild(priceGroup);
      bottom.appendChild(ctaSide);
      card.appendChild(bottom);

      els.dealsList.appendChild(card);
    });
  }

  function computeWeeklySeries() {
    const movie = getCurrentMovie();
    const { cinemas } = getCityDataset();
    const tierOffset = prefs.tier === "morning" ? -42 : prefs.tier === "evening" ? 34 : 0;
    const days = dataset.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

    let targetCinemas = [];
    let scopeLabel = "";

    if (prefs.graphScope !== "area") {
      const found = cinemas.find((c) => c.id === prefs.graphScope);
      if (found) {
        targetCinemas = [found];
        scopeLabel = `${found.name} · ${getActiveCityLabel()}`;
      }
    }

    if (targetCinemas.length === 0) {
      targetCinemas = cinemas.filter((c) => prefs.area === "All" || c.area === prefs.area);
      scopeLabel =
        prefs.area === "All"
          ? `${getActiveCityLabel()} Avg`
          : `${prefs.area}, ${getActiveCityLabel()}`;
    }

    const values = days.map((_, dayIdx) => {
      const sum = targetCinemas.reduce((acc, c) => acc + (c.weeklyTrend[dayIdx] || 200), 0);
      const rawAvg = sum / Math.max(1, targetCinemas.length);
      return Math.max(85, Math.round((rawAvg + tierOffset) * movie.priceMultiplier));
    });

    return { days, values, scopeLabel };
  }

  function renderWeeklyGraph() {
    const { days, values, scopeLabel } = computeWeeklySeries();
    const showtimeLabel =
      prefs.tier === "morning" ? "Morning" : prefs.tier === "evening" ? "Evening" : "Matinee";
    els.graphScopeSubtitle.textContent = `${scopeLabel} · ${showtimeLabel} · per ticket`;

    if (!chartInstance && window.CineVerseChart) {
      chartInstance = new window.CineVerseChart("weeklyChart", "chartTooltip");
    }
    if (chartInstance) {
      chartInstance.setData(days, values);
    }

    let minIdx = 0;
    let maxIdx = 0;
    let sum = 0;
    for (let i = 0; i < values.length; i += 1) {
      sum += values[i];
      if (values[i] < values[minIdx]) minIdx = i;
      if (values[i] > values[maxIdx]) maxIdx = i;
    }

    const minVal = values[minIdx];
    const maxVal = values[maxIdx];
    const avgVal = Math.round(sum / values.length);
    const diff = maxVal - minVal;
    const pctSave = maxVal > 0 ? Math.round((diff / maxVal) * 100) : 0;

    const fullDayNames = {
      Mon: "Monday",
      Tue: "Tuesday",
      Wed: "Wednesday",
      Thu: "Thursday",
      Fri: "Friday",
      Sat: "Saturday",
      Sun: "Sunday",
    };

    const bestDayFull = fullDayNames[days[minIdx]] || days[minIdx];
    const peakDayFull = fullDayNames[days[maxIdx]] || days[maxIdx];

    els.insightTitle.textContent = `Best Time to Book: ${bestDayFull} Morning`;
    els.insightCopy.textContent = `Save ${formatINR(diff)} per ticket (${pctSave}% lower) vs ${peakDayFull} peak pricing in ${getActiveCityLabel()}.`;

    els.dayStatsGrid.textContent = "";
    const stats = [
      { label: `Lowest (${days[minIdx]})`, value: formatINR(minVal), cls: "is-emerald" },
      { label: "Weekly Avg", value: formatINR(avgVal), cls: "is-gold" },
      { label: `Peak (${days[maxIdx]})`, value: formatINR(maxVal), cls: "is-crimson" },
    ];
    stats.forEach((item) => {
      const box = document.createElement("div");
      box.className = "cv-stat-box";
      const lbl = document.createElement("div");
      lbl.className = "cv-stat-label";
      lbl.textContent = item.label;
      const val = document.createElement("div");
      val.className = `cv-stat-val ${item.cls}`;
      val.textContent = item.value;
      box.appendChild(lbl);
      box.appendChild(val);
      els.dayStatsGrid.appendChild(box);
    });
  }

  function setActiveTab(tab) {
    prefs.activeTab = tab;
    const isGraph = tab === "graph";

    els.tabCompare.classList.toggle("is-active", !isGraph);
    els.tabCompare.setAttribute("aria-selected", String(!isGraph));
    els.tabGraph.classList.toggle("is-active", isGraph);
    els.tabGraph.setAttribute("aria-selected", String(isGraph));
    els.tabSlider.classList.toggle("is-right", isGraph);

    els.panelCompare.hidden = isGraph;
    els.panelGraph.hidden = !isGraph;

    if (isGraph) {
      renderWeeklyGraph();
    }
    savePrefs();
  }

  function renderAll(withSkeleton = false) {
    updateMovieHeaderDisplay();
    if (tabContext.source === "browse") {
      els.movieSourceLabel.textContent = `Now Showing · ${getActiveCityLabel()}`;
    }
    updateOfferHint();
    renderDeals(withSkeleton);
    if (prefs.activeTab === "graph") {
      renderWeeklyGraph();
    }
  }

  function bindEvents() {
    els.movieSelect.addEventListener("change", () => {
      prefs.movieId = els.movieSelect.value;
      savePrefs();
      renderAll(true);
    });

    els.citySelect.addEventListener("change", () => {
      prefs.city = els.citySelect.value;
      prefs.area = "All";
      prefs.graphScope = "area";
      populateAreaSelect();
      populateGraphCinemaSelect();
      savePrefs();
      renderAll(true);
    });

    els.areaSelect.addEventListener("change", () => {
      prefs.area = els.areaSelect.value;
      prefs.graphScope = "area";
      populateGraphCinemaSelect();
      savePrefs();
      renderAll(true);
    });

    els.offerSelect.addEventListener("change", () => {
      prefs.offerId = els.offerSelect.value;
      savePrefs();
      renderAll(true);
    });

    els.budgetSlider.addEventListener("input", () => {
      prefs.budget = Number(els.budgetSlider.value);
      updateSliderVisual();
      savePrefs();
      renderDeals(false);
    });

    els.qtyDec.addEventListener("click", () => {
      if (prefs.tickets > 1) {
        prefs.tickets -= 1;
        els.qtyValue.textContent = String(prefs.tickets);
        savePrefs();
        renderAll(false);
      }
    });

    els.qtyInc.addEventListener("click", () => {
      if (prefs.tickets < 6) {
        prefs.tickets += 1;
        els.qtyValue.textContent = String(prefs.tickets);
        savePrefs();
        renderAll(false);
      }
    });

    els.tierButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        prefs.tier = btn.dataset.tier;
        els.tierButtons.forEach((b) => b.classList.toggle("is-active", b === btn));
        savePrefs();
        renderAll(true);
      });
    });

    els.tabCompare.addEventListener("click", () => setActiveTab("compare"));
    els.tabGraph.addEventListener("click", () => setActiveTab("graph"));

    els.graphCinemaSelect.addEventListener("change", () => {
      prefs.graphScope = els.graphCinemaSelect.value;
      savePrefs();
      renderWeeklyGraph();
    });

    els.resetFiltersBtn.addEventListener("click", () => {
      prefs.area = "All";
      prefs.budget = 700;
      prefs.offerId = "none";
      prefs.tier = "morning";
      savePrefs();
      populateSelects();
      renderAll(true);
    });

    // Live preview studio bridge when opened outside Chrome Extension runtime
    if (!hasChromeApi) {
      window.addEventListener("message", (event) => {
        const payload = event && event.data;
        if (payload && payload.type === "CINEVERSE_PREVIEW_CONTEXT") {
          applyDetectedContext(payload.context);
          if (payload.context && payload.context.movieId) {
            prefs.movieId = payload.context.movieId;
            els.movieSelect.value = prefs.movieId;
          }
          renderAll(false);
        }
      });
    }
  }

  async function init() {
    cacheElements();
    try {
      await loadLocalData();
      prefs = await loadPrefs();
      populateSelects();
      bindEvents();
      setActiveTab(prefs.activeTab || "compare");
      renderAll(false);
      detectActiveTab();

      if (!hasChromeApi && window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "CINEVERSE_POPUP_READY" }, "*");
      }
    } catch (err) {
      els.dealsList.textContent = "";
      const errorBox = document.createElement("div");
      errorBox.className = "cv-empty";
      const title = document.createElement("p");
      title.className = "cv-empty-title";
      title.textContent = "Unable to load cinema pricing";
      const sub = document.createElement("p");
      sub.className = "cv-empty-sub";
      sub.textContent = err && err.message ? err.message : "Verify data/cinemas.json exists.";
      errorBox.appendChild(title);
      errorBox.appendChild(sub);
      els.dealsList.appendChild(errorBox);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
