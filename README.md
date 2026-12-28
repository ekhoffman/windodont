# Windo or Windon't?

A mobile-first weather app that answers one question: should you open your windows tonight for fresh air?

Live at [windo.wyelark.com](https://windo.wyelark.com) · Deployed on Cloudflare Pages

---

## How the decision works

The core logic lives in [`src/lib/decision.js`](src/lib/decision.js) and is a single pure function: `decide(overnightLow, afternoonAvg, aqi, settings, currentTemp)`.

### Temperature rules

| Constant | Value | Meaning |
|---|---|---|
| `MIN_TEMP` | 50°F | Overnight low floor — at or below this it's too cold |
| `MAX_TEMP` | 75°F | Overnight low ceiling — above this it's too warm |
| `HOT_DAY_THRESHOLD` | 80°F | Afternoon average that triggers the "hot day" exception |
| `SCORCHING_DAY_THRESHOLD` | 95°F | Afternoon average that triggers the raised AQI cap |
| `COOLING_GAP_MIN` | 10°F | Minimum required drop from afternoon average to overnight low |

**Decision order** (first matching rule wins):

1. **AQI check** — if AQI exceeds the cap, always `no`, regardless of temperature
2. **Too warm** — overnight low above `MAX_TEMP` → `no`
3. **No cooling** — afternoon average above `MAX_TEMP` but overnight low doesn't drop at least `COOLING_GAP_MIN` below it → `no` (stuffy air won't be refreshing)
4. **Too cold** — overnight low at or below `MIN_TEMP`, *unless* it was a hot afternoon → `no`
5. **Cold afternoon + borderline overnight** — current temp within 5°F of `MIN_TEMP` and overnight low within 2°F above `MIN_TEMP` → `no` (already cold out, not worth opening up for a marginal overnight)
6. **Everything else** → `yes`

**Hot day exception:** if the 2pm–9pm afternoon average exceeds `HOT_DAY_THRESHOLD` (80°F), the too-cold check is skipped. A slightly cold overnight is still worth it after a hot afternoon.

**Afternoon average vs. daytime peak:** the app uses the average of the 2pm–9pm window (`afternoonAvg`) rather than the single-point daily high. This captures what the afternoon actually felt like — a cold front hitting at 4pm registers correctly even if the morning hit 80°F.

### AQI rules

| Constant | Value | Meaning |
|---|---|---|
| `AQI_CAP` | 100 | Normal AQI ceiling (Moderate or better) |
| `AQI_CAP_SCORCHING` | 125 | Raised cap when afternoon average exceeds 95°F — fresh air matters more on very hot days |

AQI is checked first because bad air quality is a hard no regardless of temperature comfort.

---

## How overnight values are calculated

Rather than using a single hour's reading, both temperature and AQI use a **worst-4 average** to represent the overnight:

- **Overnight low** — the average of the 4 coldest hours in the window (smooths out brief dips)
- **Forecast AQI** — the average of the 4 worst PM2.5 readings converted to AQI (smooths out spikes)

The overnight window is **10 PM – 6 AM** (hours 22, 23, 0–6), defined as `OVERNIGHT_HOURS` in [`src/lib/api.js`](src/lib/api.js). The window is collected by scanning the hourly forecast forward from the current time and stopping when the window exits (so mid-afternoon checks still find the upcoming overnight, not the previous one).

---

## AQI conversion

Open-Meteo provides raw PM2.5 readings (µg/m³). The app converts these to the US EPA AQI scale using the standard linear interpolation formula across seven breakpoint ranges, implemented in `pm25ToAQI()` in [`src/lib/api.js`](src/lib/api.js).

### PurpleAir calibration

Open-Meteo's air quality numbers come from a coarse-resolution regional model (CAMS), so the absolute PM2.5 value can drift noticeably from what a local sensor reads — it's smoothing over a wide area rather than reading the air right outside. PurpleAir sensors give accurate real-time local readings but, being a forecast-less point-in-time reading, can't project into tonight's overnight hours the way a model can.

To get both, `fetchAQI()` in `src/lib/api.js` blends the two: it looks up the nearest PurpleAir sensor (via `fetchPurpleAirPM25()`), applies the same [US EPA correction formula](https://www.airnow.gov/sites/default/files/2021-05/purpleair-to-airnow-conversion-0521.pdf) used by PurpleAir/Paku's "US EPA" correction setting, and computes the offset between that corrected reading and Open-Meteo's current PM2.5. That offset is then applied uniformly to Open-Meteo's overnight forecast, so the forecast trend stays intact but is grounded in local conditions rather than the regional model's raw number.

The lookup goes through a small Cloudflare Pages Function ([`functions/api/purpleair`](functions/api/purpleair)), so the API key stays on the server. It needs a free PurpleAir API read key (`PURPLEAIR_KEY` — see [Development](#development) below). Without a key, or when no sensor is within range, the app falls back to Open-Meteo's numbers alone, exactly as before.

AQI color coding used throughout the UI:

| AQI range | Label | Color |
|---|---|---|
| 0–50 | Good | Green |
| 51–100 | Moderate | Yellow |
| 101–150 | Unhealthy for sensitive groups | Orange |
| 151+ | Unhealthy | Red |

---

## Data sources and API usage

Forecast data comes from [Open-Meteo](https://open-meteo.com), which is **free for non-commercial use** with no API key required.

Each page load makes **two parallel API calls**:
- `api.open-meteo.com/v1/forecast` — hourly temperature + current conditions
- `air-quality-api.open-meteo.com/v1/air-quality` — hourly PM2.5 + current reading

### Rate limits

Open-Meteo's free tier allows ~10,000 calls/day **per IP address**. Because the browser calls Open-Meteo directly, each user's device has its own rate limit — there is no shared server IP to exhaust.

Practical ceiling per user: the app caches results for 1 hour in `localStorage` and re-fetches only when the tab becomes visible after the cache has gone stale. A single user would need to reload ~5,000 times in a day to approach the limit — not a realistic concern.

**If the app ever grew to significant traffic:** Cloudflare Pages Analytics (already available in the dashboard) shows request volume and is a reasonable proxy for API call activity. Open-Meteo offers commercial plans (~$10/month) for high-volume or commercial use.

---

## Caching

Results are cached in `localStorage` under the keys `windont_location` (the selected location) and `windont_cache` (the last fetch result + timestamp).

- Cache is invalidated when the location changes
- On tab focus, if the cached result is older than **1 hour** (`STALE_MS`), a fresh fetch is triggered
- On first load with a valid warm cache, results are shown immediately without a loading state

---

## Project structure

```
src/
├── lib/
│   ├── decision.js          Core "windo or windon't" logic (pure function)
│   ├── decision.test.js     Decision logic tests
│   ├── api.js               Open-Meteo fetch + AQI conversion
│   └── api.test.js          API layer tests
├── components/
│   ├── LocationInput.jsx    Combobox location search with debounced suggestions
│   ├── LocationInput.test.jsx
│   ├── OvernightChart.jsx   SVG bar chart (temp or AQI by hour)
│   ├── OvernightChart.test.jsx
│   ├── SettingsPanel.jsx    Slide-out settings drawer (accordion)
│   ├── WindowIllustration.jsx  Animated SVG window (idle/yes/no states)
├── App.jsx                  Main component: orchestrates state, fetching, layout
├── main.jsx                 React entry point
└── index.css                Tailwind base styles
```

---

## Tech stack

| Layer | Tool |
|---|---|
| Framework | React 19 |
| Build | Vite |
| Styles | Tailwind CSS v3 |
| Testing | Vitest + @testing-library/react |
| Deployment | Cloudflare Pages |
| Weather data | Open-Meteo (forecast API) |
| Air quality data | Open-Meteo (air quality API) |
| Geocoding | Open-Meteo (geocoding API) |

---

## Development

```bash
npm install
npm run dev       # local dev server
npm test          # run tests in watch mode
npm test -- --run # run tests once
npm run build     # production build
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `PURPLEAIR_KEY` | No | Server-side only. Free PurpleAir API read key, used to calibrate AQI against the nearest local sensor (see [PurpleAir calibration](#purpleair-calibration)). Get one at [develop.purpleair.com](https://develop.purpleair.com). Without it, AQI falls back to Open-Meteo's model data alone. |
| `VITE_FIRMS_KEY` | No | NASA FIRMS API key, used for nearby wildfire detection. Without it, that feature is silently disabled. |
| `VITE_POSTHOG_KEY` / `VITE_POSTHOG_HOST` | No | PostHog analytics. Without a key, analytics are disabled. |

Set the `VITE_*` variables in a local `.env` file (untracked). Vite builds them into the public page, so never put a private key in one.

`PURPLEAIR_KEY` goes in a local `.dev.vars` file (untracked), and in production it's a Cloudflare Pages secret:

```bash
npx wrangler pages secret put PURPLEAIR_KEY --project-name windodont
```

To use PurpleAir locally, run `npm run dev:api` in a second terminal alongside `npm run dev`.

---

## License

[MIT](LICENSE)
