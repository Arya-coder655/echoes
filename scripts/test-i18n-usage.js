import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const en = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/i18n/locales/en.json'), 'utf8'));

function resolveKey(obj, key) {
  const parts = key.split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = cur[p];
    } else {
      // Check plural suffixes _one / _other
      if (cur && typeof cur === 'object' && (`${p}_one` in cur || `${p}_other` in cur)) {
        return true;
      }
      return false;
    }
  }
  return cur !== undefined;
}

const srcFiles = [];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\.(js|jsx)$/.test(ent.name)) srcFiles.push(p);
  }
}
walk(path.join(rootDir, 'src'));

const missingStaticKeys = [];
for (const file of srcFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  // Match literal t('some.key') or i18n.t('some.key')
  const re = /\b(?:i18n\.)?t\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
  let m;
  while ((m = re.exec(txt)) !== null) {
    const key = m[1];
    if (!resolveKey(en, key)) {
      missingStaticKeys.push({ file: path.relative(rootDir, file), key });
    }
  }
}

if (missingStaticKeys.length > 0) {
  console.error('❌ Missing static i18n keys referenced in source:');
  console.table(missingStaticKeys);
  process.exit(1);
}
console.log(`✅ All literal t('...') references across ${srcFiles.length} source files resolve in en.json!`);
