/**
 * Government scheme catalog helpers.
 *
 * The catalog in server/data/schemeSources.json is a curated snapshot gathered
 * from official Indian government portals. These helpers keep the SQLite table
 * in sync with that snapshot and normalise legacy categories into the four
 * filter groups shown in the UI.
 */

const fs = require('fs');
const path = require('path');

const CATALOG_PATH = path.join(__dirname, '..', 'data', 'schemeSources.json');

const FILTER_CATEGORIES = ['All Schemes', 'Income Support', 'Insurance', 'Credit/KCC'];

// Legacy / free-text categories written by older versions or by officers.
const CATEGORY_ALIASES = [
  [/income|kisan samman|direct income|dbt/i, 'Income Support'],
  [/insur|bima|insurance/i, 'Insurance'],
  [/credit|kcc|kisan credit|loan|financ/i, 'Credit/KCC']
];

function getFilterCategory(category) {
  const value = String(category || '').trim();
  if (FILTER_CATEGORIES.includes(value)) return value;
  for (const [pattern, mapped] of CATEGORY_ALIASES) {
    if (pattern.test(value)) return mapped;
  }
  // Everything else (Soil Health Card, e-NAM, subsidies, etc.) is still
  // visible under the "All Schemes" pill.
  return 'All Schemes';
}

function loadCatalog() {
  try {
    const parsed = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    return Array.isArray(parsed.schemes) ? parsed.schemes : [];
  } catch (err) {
    console.error('Unable to load government scheme catalog:', err.message);
    return [];
  }
}

function getCatalogMeta() {
  try {
    const parsed = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    return {
      catalogVersion: parsed.catalogVersion || null,
      verifiedOn: parsed.verifiedOn || null
    };
  } catch (err) {
    return { catalogVersion: null, verifiedOn: null };
  }
}

const MONTHS = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
  apr: '04', april: '04', may: '05', jun: '06', june: '06', jul: '07', july: '07',
  aug: '08', august: '08', sep: '09', sept: '09', september: '09', oct: '10',
  october: '10', nov: '11', november: '11', dec: '12', december: '12'
};

const DEADLINE_KEYWORDS = /last\s*date|deadline|cut[\s-]?off|clos(e|es|ing)|ends?|valid\s*(up\s*)?to|till|until|apply\s*by/i;

/**
 * Look for a published end date near deadline wording in a fetched page.
 * Returns an ISO yyyy-mm-dd string, or null when nothing trustworthy is found.
 */
function parseDeadlineFromText(text) {
  if (!text || typeof text !== 'string') return null;

  const flat = text.replace(/\s+/g, ' ');
  const nowYear = new Date().getUTCFullYear();
  const patterns = [
    /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s*,?\s*(20\d{2})\b/gi,
    /\b(20\d{2})-(\d{2})-(\d{2})\b/g,
    /\b(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2})\b/g
  ];

  const candidates = [];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(flat)) !== null) {
      let day, month, year;
      if (/^[A-Za-z]/.test(match[2] || '')) {
        day = match[1];
        month = MONTHS[match[2].toLowerCase().replace('.', '')];
        year = match[3];
      } else if (match[1].length === 4) {
        year = match[1];
        month = match[2];
        day = match[3];
      } else {
        day = match[1];
        month = match[2];
        year = match[3];
      }

      const dayNum = Number(day);
      const monthNum = Number(month);
      const yearNum = Number(year);
      if (!monthNum || dayNum < 1 || dayNum > 31 || monthNum < 1 || monthNum > 12) continue;
      if (yearNum < nowYear - 1 || yearNum > nowYear + 10) continue;

      const iso = `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const context = flat.slice(Math.max(0, match.index - 140), match.index + match[0].length + 140);
      if (DEADLINE_KEYWORDS.test(context)) {
        candidates.push({ iso, position: match.index });
      }
    }
  }

  if (candidates.length === 0) return null;
  // Prefer the latest date that is explicitly tied to a deadline phrase.
  return candidates.sort((a, b) => b.iso.localeCompare(a.iso))[0].iso;
}

function normaliseRecord(entry) {
  return {
    id: entry.id,
    title: entry.title,
    description: entry.description || '',
    eligibility: entry.eligibility || '',
    benefit_amount: entry.benefitAmount || '',
    category: entry.category || 'All Schemes',
    state: entry.state || 'All India',
    official_link: entry.officialLink || '',
    source_url: entry.sourceUrl || entry.officialLink || '',
    end_date: entry.endDate || null,
    end_date_note: entry.endDateNote || '',
    source_status: entry.sourceStatus || 'SNAPSHOT',
    last_updated: entry.lastUpdated || null
  };
}

/** Insert or update every catalog scheme. Officers' own schemes are untouched. */
function syncCatalog(db, entries = loadCatalog()) {
  const upsert = db.prepare(`
    INSERT INTO govt_schemes (
      id, title, description, eligibility, benefit_amount, category, state,
      official_link, source_url, end_date, end_date_note, source_status, last_updated
    ) VALUES (
      @id, @title, @description, @eligibility, @benefit_amount, @category, @state,
      @official_link, @source_url, @end_date, @end_date_note, @source_status,
      COALESCE(@last_updated, CURRENT_TIMESTAMP)
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      description = excluded.description,
      eligibility = excluded.eligibility,
      benefit_amount = excluded.benefit_amount,
      category = excluded.category,
      state = excluded.state,
      official_link = excluded.official_link,
      source_url = excluded.source_url,
      end_date = excluded.end_date,
      end_date_note = excluded.end_date_note,
      source_status = excluded.source_status,
      last_updated = CURRENT_TIMESTAMP
  `);

  // A plain loop keeps this compatible with both better-sqlite3 and the
  // lightweight node:sqlite wrapper used by some deployments.
  for (const entry of entries) {
    upsert.run(normaliseRecord(entry));
  }
  return entries.length;
}

module.exports = {
  CATALOG_PATH,
  FILTER_CATEGORIES,
  getFilterCategory,
  loadCatalog,
  getCatalogMeta,
  parseDeadlineFromText,
  normaliseRecord,
  syncCatalog
};
