/**
 * Internet refresh service for the Government Schemes directory.
 *
 * On startup (and on a timer) each catalog entry's official source page is
 * fetched. If the page publishes a deadline near wording such as "last date",
 * "cut-off" or "valid up to", that date is used; otherwise the verified
 * snapshot date/note from server/data/schemeSources.json is kept. The result
 * is written back to SQLite so every user sees the schemes and their end dates.
 */

const { loadCatalog, parseDeadlineFromText, syncCatalog } = require('./schemeCatalog');

const REQUEST_TIMEOUT_MS = Number(process.env.SCHEME_FETCH_TIMEOUT_MS || 6000);
const REFRESH_INTERVAL_MS = Math.max(1, Number(process.env.SCHEME_REFRESH_INTERVAL_HOURS || 12)) * 60 * 60 * 1000;

let lastResult = {
  success: true,
  checked: 0,
  liveVerified: 0,
  snapshotUsed: 0,
  unreachable: 0,
  autoDates: 0,
  at: null
};
let inFlight = null;
let scheduler = null;

function fetchText(url, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  return Promise.resolve()
    .then(() => fetchImpl(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'UzhavarMutramSchemeDirectory/2.3 (+government scheme information refresh)',
        'Accept': 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8'
      }
    }))
    .then((res) => {
      if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 'no response'}`);
      return res.text();
    })
    .then((text) => String(text || '').slice(0, 400000))
    .finally(() => clearTimeout(timer));
}

async function refreshSchemes(db, { fetchImpl, force = false } = {}) {
  if (inFlight && !force) return inFlight;

  const fetcher = typeof fetchImpl === 'function' ? fetchImpl : global.fetch;
  inFlight = (async () => {
    const entries = loadCatalog();
    const checkedAt = new Date().toISOString();

    const results = await Promise.all(entries.map(async (entry) => {
      const url = entry.sourceUrl || entry.officialLink;
      const next = Object.assign({}, entry);

      if (typeof fetcher !== 'function' || !/^https?:\/\//i.test(String(url))) {
        next.sourceStatus = 'SNAPSHOT';
        return next;
      }

      try {
        const text = await fetchText(url, fetcher);
        const detected = parseDeadlineFromText(text);
        if (detected) {
          next.endDate = detected;
          next.endDateNote = `Deadline detected from the published source page on ${checkedAt.slice(0, 10)}. Please verify on the official portal before applying.`;
          next.sourceStatus = 'LIVE_DATE_FOUND';
        } else {
          next.sourceStatus = 'LIVE_VERIFIED';
        }
      } catch (err) {
        next.sourceStatus = 'SNAPSHOT';
        next.fetchError = err && err.message ? err.message.slice(0, 160) : 'Source unreachable';
      }
      return next;
    }));

    syncCatalog(db, results);

    lastResult = {
      success: true,
      checked: results.length,
      liveVerified: results.filter(r => r.sourceStatus === 'LIVE_VERIFIED').length,
      autoDates: results.filter(r => r.sourceStatus === 'LIVE_DATE_FOUND').length,
      snapshotUsed: results.filter(r => r.sourceStatus === 'SNAPSHOT').length,
      unreachable: results.filter(r => r.sourceStatus === 'SNAPSHOT').length,
      at: checkedAt
    };
    console.log(`🏛️ Government schemes refreshed from internet sources: ${lastResult.checked} schemes (${lastResult.liveVerified + lastResult.autoDates} live, ${lastResult.snapshotUsed} from verified snapshot).`);
    return lastResult;
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

function getLastRefreshResult() {
  return lastResult;
}

function startSchemeRefreshScheduler(db) {
  if (scheduler) return scheduler;

  const run = () => refreshSchemes(db).catch((err) => {
    console.error('Government scheme refresh failed:', err.message);
  });

  // Do not block server startup on the network.
  setTimeout(run, 1500);
  scheduler = setInterval(run, REFRESH_INTERVAL_MS);
  if (scheduler.unref) scheduler.unref();
  return scheduler;
}

module.exports = {
  REFRESH_INTERVAL_MS,
  refreshSchemes,
  getLastRefreshResult,
  startSchemeRefreshScheduler
};
