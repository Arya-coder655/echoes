import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SUPPORTED_LANGUAGE_CODES } from '../src/i18n/languages.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.resolve(__dirname, '../src/i18n/locales');

function flattenKeys(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v)) {
      out[full] = { type: 'array', length: v.length, value: v };
    } else if (v && typeof v === 'object') {
      Object.assign(out, flattenKeys(v, full));
    } else {
      out[full] = { type: 'primitive', value: String(v ?? '') };
    }
  }
  return out;
}

function extractPlaceholders(str) {
  const matches = str.match(/\{\{[^}]+\}\}/g) || [];
  return [...new Set(matches)].sort();
}

const enPath = path.join(localesDir, 'en.json');
const enJson = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const enFlat = flattenKeys(enJson);
const enKeys = Object.keys(enFlat);

let hasFailure = false;
const report = [];

// Allowed identical values across languages (short tokens, brand names, standard tech terms)
const ALLOWED_IDENTICAL_KEYS = new Set([
  'brand.name',
  'brand.wordmark',
  'common.gif',
  'common.ok',
  'gif.tag',
  'gif.tags.lol',
  'gif.tags.bollywood',
  'gif.tags.hollywood',
  'gif.tags.anime',
  'gif.tags.gaming',
  'gif.tags.coffee',
  'gif.tags.food',
  'gif.tags.music',
  'gif.tags.sports',
  'moments.types.mood.icon',
  'moods.hopeful.emoji',
  'moods.reflective.emoji',
  'moods.healing.emoji',
  'moods.calm.emoji',
  'moods.grateful.emoji',
  'moods.melancholy.emoji',
  'moods.brave.emoji',
  'moods.warm.emoji',
  'nav.brandName',
  'settings.languageCodePreview',
  'install.iosStepShare',
  'about.creditsTech',
]);

for (const code of SUPPORTED_LANGUAGE_CODES) {
  const filePath = path.join(localesDir, `${code}.json`);
  if (!fs.existsSync(filePath)) {
    console.error(`[FAIL] Missing locale file: ${filePath}`);
    hasFailure = true;
    continue;
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(`[FAIL] Invalid JSON in ${code}.json: ${err.message}`);
    hasFailure = true;
    continue;
  }

  const flat = flattenKeys(parsed);
  const missingKeys = enKeys.filter((k) => !(k in flat));
  const extraKeys = Object.keys(flat).filter((k) => !(k in enFlat));
  const placeholderMismatches = [];
  const arrayLengthMismatches = [];
  const suspiciousEnglish = [];

  for (const k of enKeys) {
    if (!(k in flat)) continue;
    const enItem = enFlat[k];
    const locItem = flat[k];
    if (enItem.type !== locItem.type) {
      arrayLengthMismatches.push(`${k} (type ${enItem.type} vs ${locItem.type})`);
      continue;
    }
    if (enItem.type === 'array') {
      if (enItem.length !== locItem.length) {
        arrayLengthMismatches.push(`${k} (len ${enItem.length} vs ${locItem.length})`);
      }
      // Check placeholders inside array string items
      enItem.value.forEach((ev, idx) => {
        if (typeof ev === 'string' && typeof locItem.value[idx] === 'string') {
          const ep = extractPlaceholders(ev);
          const lp = extractPlaceholders(locItem.value[idx]);
          if (JSON.stringify(ep) !== JSON.stringify(lp)) {
            placeholderMismatches.push(`${k}[${idx}] (${ep.join(',')} vs ${lp.join(',')})`);
          }
        }
      });
    } else {
      const ep = extractPlaceholders(enItem.value);
      const lp = extractPlaceholders(locItem.value);
      if (JSON.stringify(ep) !== JSON.stringify(lp)) {
        placeholderMismatches.push(`${k} (${ep.join(',')} vs ${lp.join(',')})`);
      }
      if (
        code !== 'en' &&
        !ALLOWED_IDENTICAL_KEYS.has(k) &&
        enItem.value.length > 14 &&
        enItem.value === locItem.value
      ) {
        suspiciousEnglish.push(k);
      }
    }
  }

  const coveragePct = Math.round(((enKeys.length - missingKeys.length) / enKeys.length) * 1000) / 10;

  if (missingKeys.length > 0 || placeholderMismatches.length > 0 || arrayLengthMismatches.length > 0) {
    hasFailure = true;
  }

  report.push({
    code,
    totalKeys: enKeys.length,
    missing: missingKeys.length,
    extra: extraKeys.length,
    placeholders: placeholderMismatches.length,
    arrays: arrayLengthMismatches.length,
    identicalLong: suspiciousEnglish.length,
    coveragePct,
  });

  if (missingKeys.length) console.error(`[${code}] Missing keys (${missingKeys.length}):`, missingKeys.slice(0, 15));
  if (extraKeys.length) console.warn(`[${code}] Extra keys (${extraKeys.length}):`, extraKeys.slice(0, 10));
  if (placeholderMismatches.length) console.error(`[${code}] Placeholder mismatches:`, placeholderMismatches);
  if (arrayLengthMismatches.length) console.error(`[${code}] Array mismatches:`, arrayLengthMismatches);
  if (suspiciousEnglish.length) console.warn(`[${code}] Identical long strings (${suspiciousEnglish.length}):`, suspiciousEnglish.slice(0, 10));
}

console.table(report);

if (hasFailure) {
  console.error('❌ Locale validation FAILED');
  process.exit(1);
}
console.log(`✅ All ${SUPPORTED_LANGUAGE_CODES.length} locales validated (${enKeys.length} keys each, 100% parity)`);
