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

const API_PORT = 3103;
const UI_PORT = 5206;
const CDP_PORT = 9253;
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
  console.log('🎬 Starting Global GIF Library & Animated Video-Style Picker Verification Suite...\n');
  await initDatabase();

  const apiServer = await new Promise((resolve) => {
    const s = app.listen(API_PORT, () => resolve(s));
  });

  const apiBase = `http://127.0.0.1:${API_PORT}/api`;

  // 1. Direct Backend GIPHY Provider Checks
  const trendP1 = await fetch(`${apiBase}/gifs/trending?limit=24`).then((r) => r.json());
  assert.strictEqual(trendP1.success, true);
  assert.strictEqual(trendP1.source, 'giphy', 'Must fetch live GIPHY trending GIFs');
  assert.ok(trendP1.results.length >= 20, `Expected >= 20 trending GIFs, got ${trendP1.results.length}`);
  assert.ok(trendP1.results.some((g) => Boolean(g.previewMp4)), 'Trending results must include MP4 looping renditions');
  assert.strictEqual(trendP1.hasMore, true, 'Trending must expose pagination');
  assert.ok(trendP1.nextCursor, 'Trending must return nextCursor');

  const trendP2 = await fetch(`${apiBase}/gifs/trending?limit=24&cursor=${encodeURIComponent(trendP1.nextCursor)}`).then((r) => r.json());
  assert.strictEqual(trendP2.success, true);
  const p1Ids = new Set(trendP1.results.map((g) => g.id));
  const overlapCount = trendP2.results.filter((g) => p1Ids.has(g.id)).length;
  assert.strictEqual(overlapCount, 0, `Pagination page 2 must return fresh non-overlapping results (overlap: ${overlapCount})`);

  // Verify immediate repeat hits server cache cleanly
  const trendCached = await fetch(`${apiBase}/gifs/trending?limit=24`).then((r) => r.json());
  assert.strictEqual(trendCached.cached, true, 'Repeat trending query must hit backend TTL cache');

  // Verify global category diversity across requests
  for (const catQuery of ['bollywood', 'anime reaction', 'funny reaction', 'warm hug comfort', 'cute cat reaction', 'celebration confetti party']) {
    const res = await fetch(`${apiBase}/gifs/search?q=${encodeURIComponent(catQuery)}&limit=12`).then((r) => r.json());
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.source, 'giphy');
    assert.ok(res.results.length >= 8, `Category "${catQuery}" expected >= 8 results, got ${res.results.length}`);
  }
  console.log('✓ Backend API: Trending, Pagination (0 duplicates), Server Caching, MP4 Renditions & Global Categories verified against live GIPHY');

  // Seed temporary Echo for end-to-end comment + reply GIF persistence check
  const testEchoId = `ECHO-GIF-${Date.now().toString().slice(-6)}`;
  await createEcho({
    id: testEchoId,
    name: 'To: Sanctuary Community',
    category: 'healing-corner',
    message: 'Testing global GIF reactions in comments and nested replies.',
    themeId: 'emerald-peace',
    timestamp: Date.now(),
    authorId: null
  });

  // Frontend static server + API proxy to real Express backend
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

  const userDataDir = path.join(os.tmpdir(), `echoes-gif-cdp-${Date.now()}`);
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-sandbox',
    '--disable-gpu',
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
    if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r, { once: true }));

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

    // Wait for feed & open comments drawer on our seeded Echo (or first Echo card)
    let drawerOpened = false;
    for (let i = 0; i < 35; i++) {
      const r = await send('Runtime.evaluate', {
        expression: `(() => {
          const splash = document.querySelector('.echoes-splash-screen');
          if (splash) return false;
          const cards = Array.from(document.querySelectorAll('.echo-card'));
          const target = cards.find(c => c.textContent.includes('Sanctuary Community')) || cards[0];
          const commentBtn = target?.querySelector('.comment-pill');
          if (commentBtn) { commentBtn.click(); return true; }
          return false;
        })()`,
        returnByValue: true
      });
      if (r.result?.value) { drawerOpened = true; break; }
      await new Promise((r) => setTimeout(r, 400));
    }
    assert.strictEqual(drawerOpened, true, 'Must open Stranger Reflections drawer');
    await new Promise((r) => setTimeout(r, 600));

    // 1. Click existing GIF button to open picker
    await send('Runtime.evaluate', {
      expression: `document.querySelector('button[aria-label="Open GIF picker"]')?.click()`
    });

    // Wait for Trending GIF tiles & looping <video> elements
    let trendingStats = null;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 350));
      const r = await send('Runtime.evaluate', {
        expression: `(() => {
          const tiles = document.querySelectorAll('.gif-card-btn');
          const videos = document.querySelectorAll('.gif-card-video');
          const provider = document.querySelector('.gif-provider-credit')?.textContent || '';
          const firstVid = videos[0];
          if (tiles.length >= 16) {
            return {
              tileCount: tiles.length,
              videoCount: videos.length,
              firstLoop: Boolean(firstVid?.loop),
              firstMuted: Boolean(firstVid?.muted),
              firstPlaysInline: Boolean(firstVid?.playsInline),
              provider
            };
          }
          return null;
        })()`,
        returnByValue: true
      });
      if (r.result?.value) { trendingStats = r.result.value; break; }
    }
    assert.ok(trendingStats, 'Trending GIFs grid must populate via existing GIF picker');
    assert.ok(trendingStats.videoCount > 0, 'Must render looping MP4 video previews inside tiles');
    assert.strictEqual(trendingStats.firstLoop, true);
    assert.strictEqual(trendingStats.firstMuted, true);
    assert.strictEqual(trendingStats.firstPlaysInline, true);
    assert.ok(trendingStats.provider.includes('GIPHY'), `Expected GIPHY attribution, got ${trendingStats.provider}`);

    const desktopShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'gif-picker-desktop.png'), Buffer.from(desktopShot.data, 'base64'));
    console.log('✓ Desktop Trending + Animated Video Tiles verified:', trendingStats);

    // 2. Test Pagination ("Load more GIFs") increases visible tiles (>24)
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.gif-load-more-btn')?.click()`
    });
    await new Promise((r) => setTimeout(r, 1200));
    const afterLoadMoreCount = (await send('Runtime.evaluate', {
      expression: `document.querySelectorAll('.gif-card-btn').length`,
      returnByValue: true
    })).result.value;
    assert.ok(afterLoadMoreCount >= 36, `Expected >= 36 tiles after pagination, got ${afterLoadMoreCount}`);
    console.log(`✓ Pagination verified: loaded ${afterLoadMoreCount} unique GIFs across page 1 + page 2`);

    // 3. Test Expanded Category Exploration -> Movies & Entertainment -> Bollywood
    await send('Runtime.evaluate', {
      expression: `(() => {
        const grp = Array.from(document.querySelectorAll('.gif-group-pill')).find(b => b.textContent.includes('Movies & Entertainment'));
        grp?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 900));
    const bollywoodInfo = await send('Runtime.evaluate', {
      expression: `(() => ({
        subPills: Array.from(document.querySelectorAll('.gif-tag-pill')).map(p => p.textContent),
        tileCount: document.querySelectorAll('.gif-card-btn').length,
        firstTitle: document.querySelector('.gif-card-overlay-label')?.textContent || ''
      }))()`,
      returnByValue: true
    });
    assert.ok(bollywoodInfo.result.value.subPills.includes('Bollywood'));
    assert.ok(bollywoodInfo.result.value.subPills.includes('Hollywood'));
    assert.ok(bollywoodInfo.result.value.tileCount >= 12);

    const bollywoodShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'gif-picker-bollywood.png'), Buffer.from(bollywoodShot.data, 'base64'));
    console.log('✓ Movies & Entertainment → Bollywood category verified:', bollywoodInfo.result.value.firstTitle);

    // 4. Test Search Bar ("cats") returns diverse results
    await send('Runtime.evaluate', {
      expression: `(() => {
        const input = document.querySelector('.picker-search-input');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'cats');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`
    });
    await new Promise((r) => setTimeout(r, 1200));
    const catCount = (await send('Runtime.evaluate', {
      expression: `document.querySelectorAll('.gif-card-btn').length`,
      returnByValue: true
    })).result.value;
    assert.ok(catCount >= 12, `Search "cats" should return >= 12 tiles, got ${catCount}`);
    console.log(`✓ Search bar "cats" verified: ${catCount} results`);

    // 5. Pick GIF & send top-level Comment
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.gif-card-btn')?.click()`
    });
    await new Promise((r) => setTimeout(r, 250));
    const composerHasPreview = (await send('Runtime.evaluate', {
      expression: `!!document.querySelector('.composer-gif-attachment-preview')`,
      returnByValue: true
    })).result.value;
    assert.strictEqual(composerHasPreview, true, 'Composer must show attached GIF preview');

    await send('Runtime.evaluate', {
      expression: `(() => {
        const ta = document.querySelector('.drawer-comment-textarea');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        setter.call(ta, 'Sending bright cat smiles your way!');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      })()`
    });
    await new Promise((r) => setTimeout(r, 150));
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.drawer-send-btn')?.click()`
    });

    let commentSentCount = 0;
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 350));
      commentSentCount = (await send('Runtime.evaluate', {
        expression: `document.querySelectorAll('.comment-attached-gif-view').length`,
        returnByValue: true
      })).result.value;
      if (commentSentCount >= 1) break;
    }
    assert.ok(commentSentCount >= 1, 'Sent comment must render attached GIF in thread');

    // 6. Reply to that comment with a GIF from Recent tab
    await send('Runtime.evaluate', {
      expression: `(() => {
        const replyBtn = Array.from(document.querySelectorAll('.comment-actions-bar button')).find(b => b.textContent.includes('Reply'));
        replyBtn?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 250));
    await send('Runtime.evaluate', {
      expression: `document.querySelector('button[aria-label="Open GIF picker"]')?.click()`
    });
    await new Promise((r) => setTimeout(r, 350));
    await send('Runtime.evaluate', {
      expression: `(() => {
        const recBtn = Array.from(document.querySelectorAll('.gif-group-pill')).find(b => b.textContent.includes('Recent'));
        recBtn?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 300));
    const recentCount = (await send('Runtime.evaluate', {
      expression: `document.querySelectorAll('.gif-card-btn').length`,
      returnByValue: true
    })).result.value;
    assert.ok(recentCount >= 1, 'Recent tab must persist selected GIF for reuse');

    await send('Runtime.evaluate', {
      expression: `document.querySelector('.gif-card-btn')?.click()`
    });
    await new Promise((r) => setTimeout(r, 200));
    await send('Runtime.evaluate', {
      expression: `document.querySelector('.drawer-send-btn')?.click()`
    });

    let afterReplyGifCount = 0;
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 350));
      afterReplyGifCount = (await send('Runtime.evaluate', {
        expression: `document.querySelectorAll('.comment-attached-gif-view').length`,
        returnByValue: true
      })).result.value;
      if (afterReplyGifCount >= 2) break;
    }
    assert.ok(afterReplyGifCount >= 2, 'Both comment and nested reply must render attached GIFs');

    const sentShot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'gif-comment-sent.png'), Buffer.from(sentShot.data, 'base64'));
    console.log('✓ Comment & Nested Reply GIF sending + Recent GIFs tab verified');

    // 7. Mobile verification: Samsung A33 (360x800) and iPhone (390x844)
    for (const vp of [
      { name: 'Samsung A33', w: 360, h: 800, shot: 'gif-picker-mobile-a33.png' },
      { name: 'iPhone 14', w: 390, h: 844, shot: null }
    ]) {
      await send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: true });
      await new Promise((r) => setTimeout(r, 250));
      await send('Runtime.evaluate', {
        expression: `(() => {
          const openPicker = document.querySelector('.emoji-gif-popover-card');
          if (!openPicker) document.querySelector('button[aria-label="Open GIF picker"]')?.click();
        })()`
      });
      await new Promise((r) => setTimeout(r, 800));
      const mobCheck = await send('Runtime.evaluate', {
        expression: `(() => {
          const card = document.querySelector('.emoji-gif-popover-card');
          const rect = card?.getBoundingClientRect();
          return {
            overflowX: document.documentElement.scrollWidth > window.innerWidth,
            pickerFitsWidth: rect ? rect.width <= window.innerWidth : false,
            tileCount: document.querySelectorAll('.gif-card-btn').length
          };
        })()`,
        returnByValue: true
      });
      assert.strictEqual(mobCheck.result.value.overflowX, false, `${vp.name}: no horizontal overflow`);
      assert.strictEqual(mobCheck.result.value.pickerFitsWidth, true, `${vp.name}: picker must fit viewport`);
      assert.ok(mobCheck.result.value.tileCount > 0, `${vp.name}: GIF tiles visible`);

      if (vp.shot) {
        const s = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(artifactsDir, vp.shot), Buffer.from(s.data, 'base64'));
      }
      console.log(`✓ ${vp.name} (${vp.w}x${vp.h}) GIF picker layout & scroll verified`);
    }

    console.log('\n🎉 ALL GLOBAL GIF LIBRARY, MP4 PREVIEWS, PAGINATION, COMMENTS & MOBILE CHECKS PASSED!');
  } catch (err) {
    exitCode = 1;
    console.error('❌ GIF Library CDP suite failed:', err);
  } finally {
    await deleteEchoPermanently(testEchoId).catch(() => {});
    try { chrome.kill(); } catch {}
    try { uiServer.close(); } catch {}
    try { apiServer.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    await pool.end().catch(() => {});
    process.exit(exitCode);
  }
}

run();
