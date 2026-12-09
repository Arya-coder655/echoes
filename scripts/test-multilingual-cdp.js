import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import assert from 'node:assert';
import {
  initDatabase,
  pool,
  createEcho,
  deleteEchoPermanently
} from '../server/db.js';
import app from '../server/index.js';
import { SUPPORTED_LANGUAGE_CODES, RTL_LANGUAGES } from '../src/i18n/languages.js';

const API_PORT = 3104;
const UI_PORT = 5207;
const CDP_PORT = 9254;
const distDir = path.resolve('dist');
const artifactsDir = 'C:\\Users\\DELL\\.gemini\\antigravity\\brain\\e905dacb-20cf-4846-aed4-7bc34f7151d8';

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg'
};

async function run() {
  console.log('🌍 Starting Global 15-Language Multilingual + RTL + Mobile Chrome CDP Verification...\n');
  await initDatabase();

  const apiServer = await new Promise((resolve) => {
    const s = app.listen(API_PORT, () => resolve(s));
  });

  // Seed temporary Echo with distinctive verbatim UGC string
  const ugcSampleText = 'Keep your unspoken hope alive tonight — UGC verbatim guard 123.';
  const testEchoId = `ECHO-I18N-${Date.now().toString().slice(-6)}`;
  await createEcho({
    id: testEchoId,
    name: 'To: Wandering Starlight',
    category: 'healing-corner',
    message: ugcSampleText,
    themeId: 'emerald-peace',
    timestamp: Date.now(),
    authorId: null
  });

  // Pre-warm TiDB /api/echoes before launching Chrome
  const warmCheck = await fetch(`http://127.0.0.1:${API_PORT}/api/echoes`).then((r) => r.json());
  console.log(`✓ Pre-warmed /api/echoes (${Array.isArray(warmCheck) ? warmCheck.length : 0} echoes, seeded present=${Array.isArray(warmCheck) && warmCheck.some(e => e.id === testEchoId)})`);

  const uiServer = http.createServer(async (req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/api/')) {
      try {
        const bodyChunks = [];
        for await (const chunk of req) bodyChunks.push(chunk);
        const bodyBuf = Buffer.concat(bodyChunks);

        const headers = { ...req.headers };
        delete headers.host;
        delete headers['content-length'];

        const proxyRes = await fetch(`http://127.0.0.1:${API_PORT}${reqUrl}`, {
          method: req.method,
          headers,
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : bodyBuf
        });
        const respBuf = Buffer.from(await proxyRes.arrayBuffer());
        res.writeHead(proxyRes.status, {
          'Content-Type': proxyRes.headers.get('content-type') || 'application/json',
          'Cache-Control': 'no-store'
        });
        return res.end(respBuf);
      } catch (proxyErr) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: proxyErr.message }));
      }
    }

    const urlPath = reqUrl.split('?')[0];
    let relPath = urlPath === '/' ? '/index.html' : urlPath;
    if (relPath.startsWith('/echoes')) relPath = relPath.replace(/^\/echoes/, '') || '/index.html';
    const filePath = path.join(distDir, relPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      fs.createReadStream(path.join(distDir, 'index.html')).pipe(res);
    }
  });

  await new Promise((resolve) => uiServer.listen(UI_PORT, resolve));

  const userDataDir = path.join(os.tmpdir(), `echoes-i18n-cdp-${Date.now()}`);
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-sandbox',
    '--disable-gpu',
    '--lang=en-US',
    `http://localhost:${UI_PORT}/echoes/`
  ]);

  let exitCode = 0;
  try {
    let targets = [];
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 400));
      try {
        targets = await fetch(`http://127.0.0.1:${CDP_PORT}/json`).then((r) => r.json());
        if (targets.some((t) => t.type === 'page')) break;
      } catch {}
    }
    const pageTarget = targets.find((t) => t.type === 'page');
    assert.ok(pageTarget, 'Chrome CDP page target required');

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    let msgId = 1;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    });
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evalJs(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        throw new Error(`JS Eval Error: ${JSON.stringify(r.exceptionDetails)}`);
      }
      return r.result?.value;
    }
    async function saveShot(filename) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      const outPath = path.join(artifactsDir, filename);
      fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
      console.log(`  📸 Saved ${filename}`);
    }

    if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

    // Wait for feed & seeded Echo
    let ready = false;
    for (let i = 0; i < 65; i++) {
      await new Promise((r) => setTimeout(r, 400));
      ready = await evalJs(`Boolean(document.getElementById(${JSON.stringify(testEchoId)}) && !document.querySelector('.echoes-splash-screen'))`);
      if (ready) break;
    }
    assert.strictEqual(ready, true, 'App feed and seeded Echo must mount cleanly');
    console.log('✓ Sanctuary loaded with seeded UGC Echo');

    // Helper: open My Echo -> Settings -> Language tab
    async function openLanguageTab() {
      const opened = await evalJs(`(() => {
        const myEchoBtn = document.querySelector('.my-echo-nav-btn');
        if (myEchoBtn) myEchoBtn.click();
        return Boolean(myEchoBtn);
      })()`);
      assert.strictEqual(opened, true);
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 300));
        const hasSettings = await evalJs(`(() => {
          const btn = document.querySelector('.myecho-topbar-icon-btn[aria-label]') || Array.from(document.querySelectorAll('.myecho-topbar-icon-btn'))[1];
          const gear = document.querySelectorAll('.myecho-topbar-icon-btn');
          if (gear.length >= 2) { gear[1].click(); return true; }
          return false;
        })()`);
        if (hasSettings) break;
      }
      await new Promise((r) => setTimeout(r, 350));
      const langTabClicked = await evalJs(`(() => {
        const tab = document.querySelector('[data-settings-tab="language"]');
        if (tab) { tab.click(); return true; }
        return false;
      })()`);
      assert.strictEqual(langTabClicked, true, 'Language tab in Profile Settings must exist');
      await new Promise((r) => setTimeout(r, 300));
    }

    await openLanguageTab();

    // Verify all 15 language cards appear
    const langCodesFound = await evalJs(`Array.from(document.querySelectorAll('.lang-option-card')).map(el => el.getAttribute('data-lang-code'))`);
    assert.strictEqual(langCodesFound.length, 15, `Expected 15 language options, found ${langCodesFound.length}`);
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      assert.ok(langCodesFound.includes(code), `Missing language card for ${code}`);
    }
    console.log('✓ All 15 supported languages rendered in My Echo -> Settings -> Language');

    // Screenshot Language selector
    await saveShot('i18n-language-selector.png');

    // Search filter test inside selector
    await evalJs(`(() => {
      const inp = document.querySelector('.lang-search-input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'العربية');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 150));
    const filteredCount = await evalJs(`document.querySelectorAll('.lang-option-card').length`);
    assert.strictEqual(filteredCount, 1, `Expected searching 'العربية' to match 1 card, got ${filteredCount}`);

    // Clear search
    await evalJs(`(() => {
      const inp = document.querySelector('.lang-search-input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, '');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 150));

    // Switch to Hindi (hi) and verify instant switch + untouched UGC
    await evalJs(`document.querySelector('.lang-option-card[data-lang-code="hi"]')?.click()`);
    await new Promise((r) => setTimeout(r, 700));
    const hiState = await evalJs(`(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      ls: localStorage.getItem('echoes_language_v1'),
      hero: document.querySelector('.hero-title')?.textContent?.trim(),
      feedTitle: document.querySelector('.feed-title')?.textContent?.trim(),
      ugc: document.getElementById(${JSON.stringify(testEchoId)})?.querySelector('.echo-message-text')?.textContent?.trim()
    }))()`);
    assert.strictEqual(hiState.lang, 'hi');
    assert.strictEqual(hiState.dir, 'ltr');
    assert.strictEqual(hiState.ls, 'hi');
    assert.ok(hiState.hero && !hiState.hero.includes('Where Unspoken Words'), `Hero should translate to Hindi, got: ${hiState.hero}`);
    assert.strictEqual(hiState.ugc, ugcSampleText, 'UGC message must NEVER be altered by language switch!');
    console.log(`✓ Instant switch to Hindi verified (Hero="${hiState.hero}", UGC preserved intact)`);

    // Close modals & screenshot Hindi feed
    await evalJs(`document.querySelector('.submodal-close-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 200));
    await evalJs(`document.querySelector('.myecho-topbar-icon-btn.close-x')?.click()`);
    await new Promise((r) => setTimeout(r, 250));
    await saveShot('i18n-hindi-feed.png');

    // Refresh persistence test
    await send('Page.reload', { ignoreCache: true });
    for (let i = 0; i < 35; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const ok = await evalJs(`Boolean(document.getElementById(${JSON.stringify(testEchoId)}) && !document.querySelector('.echoes-splash-screen'))`);
      if (ok) break;
    }
    const postReloadLang = await evalJs(`document.documentElement.lang`);
    assert.strictEqual(postReloadLang, 'hi', 'Selected language must persist across full page refresh');
    console.log('✓ Language persistence across full page reload verified (hi preserved)');

    // Switch to Arabic (ar) -> RTL verification on Desktop
    await openLanguageTab();
    await evalJs(`document.querySelector('.lang-option-card[data-lang-code="ar"]')?.click()`);
    await new Promise((r) => setTimeout(r, 700));
    const arState = await evalJs(`(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      bodyDir: document.body.dir,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      hero: document.querySelector('.hero-title')?.textContent?.trim(),
      ugc: document.getElementById(${JSON.stringify(testEchoId)})?.querySelector('.echo-message-text')?.textContent?.trim()
    }))()`);
    assert.strictEqual(arState.lang, 'ar');
    assert.strictEqual(arState.dir, 'rtl');
    assert.strictEqual(arState.bodyDir, 'rtl');
    assert.ok(arState.overflow <= 2, `Arabic Desktop RTL horizontal overflow detected: ${arState.overflow}px`);
    assert.strictEqual(arState.ugc, ugcSampleText, 'UGC must remain untouched in Arabic RTL');

    // Close modals & screenshot Arabic RTL desktop feed
    await evalJs(`document.querySelector('.submodal-close-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 200));
    await evalJs(`document.querySelector('.myecho-topbar-icon-btn.close-x')?.click()`);
    await new Promise((r) => setTimeout(r, 300));
    await saveShot('i18n-arabic-rtl-desktop.png');
    console.log(`✓ Arabic RTL Desktop verified (dir=rtl, overflow=${arState.overflow}px, Hero="${arState.hero}")`);

    // Cycle all remaining languages quickly + test RTL switch-back to LTR
    await openLanguageTab();
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      await evalJs(`(() => {
        const el = document.querySelector('.lang-option-card[data-lang-code="' + ${JSON.stringify(code)} + '"]');
        el?.scrollIntoView({ block: 'nearest' });
        el?.click();
      })()`);
      let check = null;
      for (let w = 0; w < 25; w++) {
        await new Promise((r) => setTimeout(r, 120));
        check = await evalJs(`(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          checked: document.querySelector('.lang-option-card[data-lang-code="' + ${JSON.stringify(code)} + '"]')?.getAttribute('aria-checked'),
          hero: document.querySelector('.hero-title')?.textContent?.trim()
        }))()`);
        if (check.lang === code && check.checked === 'true') break;
      }
      const expectedDir = RTL_LANGUAGES.has(code) ? 'rtl' : 'ltr';
      assert.strictEqual(check.lang, code, `html.lang mismatch for ${code}`);
      assert.strictEqual(check.dir, expectedDir, `html.dir mismatch for ${code}`);
      assert.strictEqual(check.checked, 'true', `Selected checkmark aria-checked mismatch for ${code}`);
      assert.ok(check.hero && check.hero.length > 4, `Hero title missing for ${code}`);
    }
    console.log('✓ Cycled through all 15 languages (instant bundle loading, LTR/RTL toggle & checkmark verified)');

    // Test Urdu (ur) RTL + Responsive Mobile on Samsung Galaxy A33 (360x800), iPhone (390x844), small (320x568)
    await evalJs(`document.querySelector('.lang-option-card[data-lang-code="ur"]')?.click()`);
    await new Promise((r) => setTimeout(r, 700));
    await evalJs(`document.querySelector('.submodal-close-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 200));
    await evalJs(`document.querySelector('.myecho-topbar-icon-btn.close-x')?.click()`);
    await new Promise((r) => setTimeout(r, 200));

    for (const vp of [
      { name: 'Samsung Galaxy A33', width: 360, height: 800, expectedCols: 2, shot: 'i18n-urdu-mobile-a33.png' },
      { name: 'iPhone 14/15/16', width: 390, height: 844, expectedCols: 2 },
      { name: 'Small Mobile SE', width: 320, height: 568, expectedCols: 1 }
    ]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        mobile: true
      });
      await new Promise((r) => setTimeout(r, 350));
      const mobCheck = await evalJs(`(() => ({
        dir: document.documentElement.dir,
        lang: document.documentElement.lang,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        masonryCols: document.querySelectorAll('.echoes-masonry-column').length
      }))()`);
      assert.strictEqual(mobCheck.dir, 'rtl');
      assert.strictEqual(mobCheck.lang, 'ur');
      assert.strictEqual(mobCheck.masonryCols, vp.expectedCols, `${vp.name} must preserve ${vp.expectedCols}-column Pinterest masonry`);
      assert.ok(mobCheck.scrollW <= mobCheck.innerW + 1, `${vp.name} RTL horizontal overflow: ${mobCheck.scrollW} > ${mobCheck.innerW}`);
      if (vp.shot) await saveShot(vp.shot);
      console.log(`✓ Urdu RTL Mobile ${vp.name} (${vp.width}x${vp.height}): 0 overflow (${mobCheck.scrollW}/${mobCheck.innerW}), masonry cols=${mobCheck.masonryCols}`);
    }

    // Back to Desktop & switch to Japanese (ja) -> open CommentsDrawer + GIF picker
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await openLanguageTab();
    await evalJs(`document.querySelector('.lang-option-card[data-lang-code="ja"]')?.click()`);
    await new Promise((r) => setTimeout(r, 700));
    await evalJs(`document.querySelector('.submodal-close-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 200));
    await evalJs(`document.querySelector('.myecho-topbar-icon-btn.close-x')?.click()`);
    await new Promise((r) => setTimeout(r, 250));

    await evalJs(`(() => {
      const card = document.getElementById(${JSON.stringify(testEchoId)});
      card?.querySelector('.comment-pill')?.click();
    })()`);
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 300));
      const hasDrawer = await evalJs(`Boolean(document.querySelector('.drawer-title'))`);
      if (hasDrawer) break;
    }
    await evalJs(`document.querySelectorAll('.composer-tool-btn')[1]?.click()`);
    await new Promise((r) => setTimeout(r, 500));

    const jaDrawer = await evalJs(`(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      drawerTitle: document.querySelector('.drawer-title')?.textContent?.trim(),
      ugcSummary: document.querySelector('.summary-message')?.textContent?.trim()
    }))()`);
    assert.strictEqual(jaDrawer.lang, 'ja');
    assert.strictEqual(jaDrawer.dir, 'ltr', 'Switching from RTL to LTR language must restore dir="ltr" immediately');
    assert.ok(jaDrawer.drawerTitle && jaDrawer.drawerTitle !== 'Stranger Reflections', `Expected Japanese drawer title, got: ${jaDrawer.drawerTitle}`);
    assert.ok(jaDrawer.ugcSummary?.includes(ugcSampleText), 'UGC inside CommentsDrawer summary must remain untouched');
    await saveShot('i18n-japanese-drawer.png');
    console.log(`✓ Japanese drawer + LTR restoration verified (title="${jaDrawer.drawerTitle}", dir=ltr)`);

    // Verify Identity Recovery cross-device language restore (backend preferred_language persistence)
    const savedIdentity = await evalJs(`JSON.parse(localStorage.getItem('echoes_anonymous_identity_v1'))`);
    const recoveryKey = savedIdentity
      ? `ECHO-REC-${Buffer.from(JSON.stringify({ id: savedIdentity.identityId, secret: savedIdentity.identitySecret })).toString('base64')}`
      : null;
    assert.ok(recoveryKey, 'Anonymous identity must exist');

    // Confirm profile DB stored preferredLanguage = 'ja' (wait briefly for fire-and-forget PATCH)
    let profileRes = null;
    for (let i = 0; i < 12; i++) {
      profileRes = await fetch(`http://127.0.0.1:${API_PORT}/api/my-echo/profile`, {
        headers: {
          'x-echo-identity-id': savedIdentity.identityId,
          'x-echo-identity-secret': savedIdentity.identitySecret
        }
      }).then((r) => r.json());
      if (profileRes.profile?.preferredLanguage === 'ja') break;
      await new Promise((r) => setTimeout(r, 350));
    }
    assert.strictEqual(profileRes.profile?.preferredLanguage, 'ja', 'DB must persist owner preferredLanguage');
    // Confirm public profile API does NOT leak preferredLanguage
    const pubProfileRes = await fetch(`http://127.0.0.1:${API_PORT}/api/profiles/${encodeURIComponent(profileRes.profile.username)}`).then((r) => r.json());
    assert.strictEqual(pubProfileRes.profile?.preferredLanguage, undefined, 'Public profile API must never expose private preferredLanguage setting');

    // Simulate restoring on a fresh device (clear localStorage -> reload as English -> restore recoveryKey -> auto-switches to ja!)
    await evalJs(`localStorage.clear()`);
    await send('Page.reload', { ignoreCache: true });
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 350));
      const ok = await evalJs(`Boolean(document.querySelector('.hero-title') && !document.querySelector('.echoes-splash-screen'))`);
      if (ok) break;
    }
    const freshDeviceLang = await evalJs(`document.documentElement.lang`);
    assert.strictEqual(freshDeviceLang, 'en', 'Cleared device must default back to browser English');

    await evalJs(`document.querySelector('.my-echo-nav-btn')?.click()`);
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 300));
      const clicked = await evalJs(`(() => {
        const gear = document.querySelectorAll('.myecho-topbar-icon-btn');
        if (gear.length >= 2) { gear[1].click(); return true; }
        return false;
      })()`);
      if (clicked) break;
    }
    await new Promise((r) => setTimeout(r, 350));
    await evalJs(`(() => {
      const inp = document.querySelector('.settings-restore-form input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, ${JSON.stringify(recoveryKey)});
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('.settings-restore-form button[type="submit"]')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 1200));
    const restoredLang = await evalJs(`document.documentElement.lang`);
    assert.strictEqual(restoredLang, 'ja', 'Restoring anonymous identity must restore saved preferredLanguage across devices');
    console.log('✓ Server-side preferredLanguage sync, cross-device identity restore (ja), & public privacy check verified');

    console.log('\n✅ ALL 15-LANGUAGE MULTILINGUAL, RTL & MOBILE CDP TESTS PASSED!');
  } catch (err) {
    console.error('\n❌ MULTILINGUAL CDP TEST FAILED:', err);
    exitCode = 1;
  } finally {
    try { await deleteEchoPermanently(testEchoId); } catch {}
    try { chrome.kill(); } catch {}
    try { uiServer.close(); } catch {}
    try { apiServer.close(); } catch {}
    try { await pool.end(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    process.exit(exitCode);
  }
}

run();
