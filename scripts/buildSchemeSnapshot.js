/**
 * Regenerate the browser fallback snapshot from the server catalog.
 * Run: node scripts/buildSchemeSnapshot.js
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const catalogPath = path.join(root, 'server', 'data', 'schemeSources.json');
const outputPath = path.join(root, 'scheme-snapshot.js');

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

const snapshot = catalog.schemes.map(s => ({
  id: s.id,
  title: s.title,
  description: s.description,
  eligibility: s.eligibility,
  benefitAmount: s.benefitAmount,
  category: s.category,
  filterCategory: s.category,
  state: s.state,
  officialLink: s.officialLink,
  sourceUrl: s.sourceUrl || s.officialLink,
  endDate: s.endDate || null,
  endDateNote: s.endDateNote || '',
  sourceStatus: 'SNAPSHOT',
  lastUpdated: s.lastVerified || catalog.verifiedOn || null
}));

const contents = [
  '// AUTO-GENERATED from server/data/schemeSources.json by scripts/buildSchemeSnapshot.js',
  '// Browser fallback so the Govt. Schemes tab still shows schemes and end dates',
  '// even when the backend is not running.',
  `const GOVT_SCHEMES_SNAPSHOT = ${JSON.stringify(snapshot, null, 2)};`,
  ''
].join('\n');

fs.writeFileSync(outputPath, contents, 'utf8');
console.log(`Wrote ${snapshot.length} schemes to ${outputPath}`);
