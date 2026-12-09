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

const API_PORT = 3106;
const UI_PORT = 5209;
const CDP_PORT = 9256;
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
  console.log('🧪 Starting GIF Comment Deduplication, Idempotency & Multi-Viewport Verification...\n');
  await initDatabase();

  const apiServer = await new Promise((resolve) => {
    const s = app.listen(API_PORT, () => resolve(s));
  });

  const testEchoId = `ECHO-DEDUP-${Date.now().toString().slice(-6)}`;
  const mobileEchoId = `ECHO-MOBGIF-${Date.now().toString().slice(-6)}`;
  await createEcho({
    id: testEchoId,
    name: 'To: Quiet Horizon',
    category: 'healing-corner',
    message: 'Testing GIF comment deduplication and idempotency end-to-end.',
    themeId: 'emerald-peace',
    timestamp: Date.now(),
    authorId: null
  });
  await createEcho({
    id: mobileEchoId,
    name: 'To: Midnight Ocean',
    category: 'midnight-thoughts',
    message: 'Testing mobile & nested reply GIF flows across viewports.',
    themeId: 'midnight-echo',
    timestamp: Date.now() - 1000,
    authorId: null
  });

  // Track exact HTTP requests crossing the wire from browser -> backend
  let commentPostAttempts = 0;
  let forceNextCommentError = false;
  let delayNextCommentMs = 0;

  const uiServer = http.createServer(async (req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/api/')) {
      try {
        const bodyChunks = [];
        for await (const chunk of req) bodyChunks.push(chunk);
        const bodyBuf = Buffer.concat(bodyChunks);

        if (req.method === 'POST' && /^\/api\/echoes\/[^/]+\/comments/.test(reqUrl)) {
          commentPostAttempts += 1;

          if (delayNextCommentMs > 0) {
            const d = delayNextCommentMs;
            delayNextCommentMs = 0;
            await new Promise((r) => setTimeout(r, d));
          }

          if (forceNextCommentError) {
            forceNextCommentError = false;
            res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            return res.end(JSON.stringify({ error: 'Injected temporary failure for retry test' }));
          }
        }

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

  // -----------------------------------------------------------------------
  // 1. Direct Backend Idempotency & Intentional Repeat GIF Verification
  // -----------------------------------------------------------------------
  const apiBase = `http://127.0.0.1:${API_PORT}/api`;
  const idemReqId = `req-backend-idem-${Date.now()}`;
  const sampleGifUrl = 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExaWRlbQ/l0MYt5jPR6QX5pnqM/giphy.gif';

  // Concurrent 5x burst with same clientRequestId must insert strictly 1 DB row
  const burstResponses = await Promise.all(
    Array.from({ length: 5 }).map(() =>
      fetch(`${apiBase}/echoes/${mobileEchoId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: '',
          gifUrl: sampleGifUrl,
          clientRequestId: idemReqId
        })
      }).then(async (r) => ({ status: r.status, body: await r.json() }))
    )
  );
  const createdIds = new Set(burstResponses.map((r) => r.body.id));
  assert.strictEqual(createdIds.size, 1, `5 concurrent identical requests must resolve to 1 comment ID, got ${[...createdIds]}`);

  const [backendIdemRows] = await pool.query('SELECT id FROM comments WHERE echo_id = ?', [mobileEchoId]);
  assert.strictEqual(backendIdemRows.length, 1, `Expected 1 DB row in TiDB after burst, got ${backendIdemRows.length}`);

  // Sending the SAME GIF later with a NEW clientRequestId intentionally must succeed
  const intentionalSecond = await fetch(`${apiBase}/echoes/${mobileEchoId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: '',
      gifUrl: sampleGifUrl,
      clientRequestId: `req-intentional-${Date.now()}`
    })
  }).then((r) => r.json());
  assert.notStrictEqual(intentionalSecond.id, [...createdIds][0], 'Intentional separate submission of same GIF must create distinct comment');

  // Clean out mobileEchoId comments before UI tests
  await pool.query('DELETE FROM comments WHERE echo_id = ?', [mobileEchoId]);
  console.log('✓ Backend idempotency (5x concurrent burst -> 1 row) + intentional repeat GIF verified');

  // -----------------------------------------------------------------------
  // 2. Chrome CDP Full UI + Network + TiDB Tests
  // -----------------------------------------------------------------------
  const userDataDir = path.join(os.tmpdir(), `echoes-gif-dedup-${Date.now()}`);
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
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        targets = await fetch(`http://127.0.0.1:${CDP_PORT}/json`).then((r) => r.json());
        if (targets.some((t) => t.type === 'page')) break;
      } catch {}
    }
    const pageTarget = targets.find((t) => t.type === 'page');
    assert.ok(pageTarget, 'Chrome CDP page target required');

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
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

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });

    // Pre-warm feed query & wait for seeded echoes + splash dismissal
    await fetch(`${apiBase}/echoes`).catch(() => {});
    let feedReady = false;
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 350));
      feedReady = await evalJs(`Boolean(document.getElementById(${JSON.stringify(testEchoId)}) && !document.querySelector('.echoes-splash-screen'))`);
      if (feedReady) break;
    }
    assert.strictEqual(feedReady, true, 'Seeded testEchoId card must appear on feed after splash');

    // Open CommentsDrawer for testEchoId
    const openDrawerFor = async (echoId) => {
      await evalJs(`(() => {
        const card = document.getElementById(${JSON.stringify(echoId)});
        card?.querySelector('.comment-pill')?.click();
      })()`);
      let opened = false;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 200));
        opened = await evalJs(`Boolean(document.querySelector('.advanced-comment-drawer'))`);
        if (opened) break;
      }
      assert.strictEqual(opened, true, `CommentsDrawer must open for ${echoId}`);
      await new Promise((r) => setTimeout(r, 350));
    };

    const pickFirstGif = async () => {
      await evalJs(`(() => {
        const btn = document.querySelectorAll('.composer-tool-btn')[1];
        btn?.click();
      })()`);
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 300));
        const hasTile = await evalJs(`Boolean(document.querySelector('.gif-card-btn'))`);
        if (hasTile) break;
      }
      await evalJs(`document.querySelector('.gif-card-btn')?.click()`);
      await new Promise((r) => setTimeout(r, 250));
      const preview = await evalJs(`Boolean(document.querySelector('.composer-gif-attachment-preview'))`);
      assert.strictEqual(preview, true, 'GIF preview must appear after selecting GIF');
    };

    const countDbRows = async (echoId) => {
      const [rows] = await pool.query('SELECT id, text, parent_id, gif_url, is_warmth FROM comments WHERE echo_id = ? ORDER BY timestamp ASC', [echoId]);
      return rows;
    };

    const waitForDomCount = async (expectedTotal) => {
      for (let i = 0; i < 35; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const st = await evalJs(`({
          spinning: Boolean(document.querySelector('.drawer-send-btn .animate-spin')),
          total: document.querySelectorAll('.comment-node').length
        })`);
        if (!st.spinning && st.total >= expectedTotal) {
          // Give one extra beat to make sure no delayed second request arrives
          await new Promise((r) => setTimeout(r, 400));
          return;
        }
      }
    };

    // --- TEST A: Sending a GIF once -> strictly 1 HTTP POST, 1 DOM item, 1 TiDB row ---
    await openDrawerFor(testEchoId);
    commentPostAttempts = 0;
    await pickFirstGif();
    await evalJs(`document.querySelector('.drawer-send-btn')?.click()`);
    await waitForDomCount(1);

    assert.strictEqual(commentPostAttempts, 1, `Single GIF submit must fire strictly 1 POST (got ${commentPostAttempts})`);
    let domCounts = await evalJs(`({
      total: document.querySelectorAll('.comment-node').length,
      gifs: document.querySelectorAll('.comment-attached-gif-view').length,
      previewRemaining: Boolean(document.querySelector('.composer-gif-attachment-preview'))
    })`);
    assert.strictEqual(domCounts.total, 1, `Expected 1 comment node in DOM, got ${domCounts.total}`);
    assert.strictEqual(domCounts.gifs, 1, `Expected 1 GIF comment in DOM, got ${domCounts.gifs}`);
    assert.strictEqual(domCounts.previewRemaining, false, 'GIF preview must clear after confirmed success');

    let dbRows = await countDbRows(testEchoId);
    assert.strictEqual(dbRows.length, 1, `Expected 1 row in TiDB after single GIF submit, got ${dbRows.length}`);

    // Close & reopen drawer to confirm server fetch still shows strictly 1
    await evalJs(`document.querySelector('.drawer-close-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 250));
    await openDrawerFor(testEchoId);
    const afterReopenCount = await evalJs(`document.querySelectorAll('.comment-node').length`);
    assert.strictEqual(afterReopenCount, 1, `Reopening drawer must show strictly 1 comment, got ${afterReopenCount}`);
    console.log('✓ Scenario A: Single GIF comment -> 1 HTTP POST, 1 DOM node, 1 TiDB row (and after reopen)');

    // --- TEST B: Rapidly clicking Send 5x in tight loop -> strictly 1 HTTP POST & +1 DB row ---
    commentPostAttempts = 0;
    await pickFirstGif();
    await evalJs(`(() => {
      const btn = document.querySelector('.drawer-send-btn');
      for (let i = 0; i < 5; i++) btn?.click();
    })()`);
    await waitForDomCount(2);
    assert.strictEqual(commentPostAttempts, 1, `5x rapid clicks must fire strictly 1 POST (got ${commentPostAttempts})`);
    dbRows = await countDbRows(testEchoId);
    assert.strictEqual(dbRows.length, 2, `Total DB rows should now be 2, got ${dbRows.length}`);
    const domInfo = await evalJs(`({
      count: document.querySelectorAll('.comment-node').length,
      ids: Array.from(document.querySelectorAll('.comment-node')).map(n => n.id),
      counterText: document.querySelector('.drawer-counter')?.textContent,
      spinning: Boolean(document.querySelector('.drawer-send-btn .animate-spin')),
      hasPreview: Boolean(document.querySelector('.composer-gif-attachment-preview'))
    })`);
    assert.strictEqual(domInfo.count, 2, `DOM should render 2 comments total (domInfo=${JSON.stringify(domInfo)}, dbIds=${JSON.stringify(dbRows.map(r => r.id))})`);
    console.log('✓ Scenario B: 5x rapid Send clicks -> 1 HTTP POST, 1 new TiDB row, 0 duplicates');

    // --- TEST C: Pressing Enter while clicking Send simultaneously -> strictly 1 POST & +1 DB row ---
    commentPostAttempts = 0;
    await pickFirstGif();
    await evalJs(`(() => {
      const ta = document.querySelector('.drawer-comment-textarea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'Enter + Click race test');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 80));
    await evalJs(`(() => {
      const ta = document.querySelector('.drawer-comment-textarea');
      const btn = document.querySelector('.drawer-send-btn');
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
      btn?.click();
      ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    })()`);
    await waitForDomCount(3);
    assert.strictEqual(commentPostAttempts, 1, `Simultaneous Enter + Click must fire strictly 1 POST (got ${commentPostAttempts})`);
    dbRows = await countDbRows(testEchoId);
    assert.strictEqual(dbRows.length, 3, `Total DB rows should now be 3, got ${dbRows.length}`);
    console.log('✓ Scenario C: Simultaneous Enter + Click -> 1 HTTP POST, 1 new TiDB row');

    // --- TEST D: Sending GIF inside a nested reply ---
    commentPostAttempts = 0;
    await evalJs(`document.querySelector('.comment-reply-action-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 150));
    const replyBanner = await evalJs(`Boolean(document.querySelector('.drawer-reply-banner'))`);
    assert.strictEqual(replyBanner, true, 'Reply context banner must appear');
    await pickFirstGif();
    await evalJs(`document.querySelector('.drawer-send-btn')?.click()`);
    await waitForDomCount(4);
    assert.strictEqual(commentPostAttempts, 1, `Nested reply GIF submit must fire 1 POST (got ${commentPostAttempts})`);
    dbRows = await countDbRows(testEchoId);
    assert.strictEqual(dbRows.length, 4, `Expected 4 DB rows including nested reply, got ${dbRows.length}`);
    assert.ok(dbRows[3].parent_id, 'Nested reply row must persist parent_id in TiDB');
    const nestedDebug = await evalJs(`({
      repliesContainers: document.querySelectorAll('.comment-replies-container').length,
      nestedNodes: document.querySelectorAll('.comment-replies-container .comment-node').length,
      nestedGifs: document.querySelectorAll('.comment-replies-container .comment-attached-gif-view').length,
      allNodes: document.querySelectorAll('.comment-node').length,
      allGifs: document.querySelectorAll('.comment-attached-gif-view').length
    })`);
    assert.strictEqual(nestedDebug.nestedGifs, 1, `Nested reply GIF must render inside .comment-replies-container (debug=${JSON.stringify(nestedDebug)}, db=${JSON.stringify(dbRows.map(r => ({ id: r.id, parent_id: r.parent_id, gif: Boolean(r.gif_url) })))})`);
    console.log('✓ Scenario D: Nested reply GIF -> 1 POST, 1 nested reply in TiDB & DOM');

    // --- TEST E: Normal text comment + rapid Quick Warmth pill ---
    commentPostAttempts = 0;
    await evalJs(`(() => {
      const ta = document.querySelector('.drawer-comment-textarea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'Pure text reflection works cleanly.');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 80));
    await evalJs(`document.querySelector('.drawer-send-btn')?.click()`);
    await waitForDomCount(5);
    assert.strictEqual(commentPostAttempts, 1, 'Plain text submit must fire strictly 1 POST');

    commentPostAttempts = 0;
    await evalJs(`(() => {
      const pill = document.querySelector('.warmth-pill-btn');
      pill?.click();
      pill?.click();
    })()`);
    await waitForDomCount(6);
    assert.strictEqual(commentPostAttempts, 1, `Double-clicking Quick Warmth pill must fire strictly 1 POST (got ${commentPostAttempts})`);
    dbRows = await countDbRows(testEchoId);
    assert.strictEqual(dbRows.length, 6, `Total DB rows should now be 6, got ${dbRows.length}`);
    console.log('✓ Scenario E: Text comment & Quick Warmth deduplication verified');

    // --- TEST F: Server failure preserves selected GIF, releases lock, & retry succeeds once; Network delay disables Send button ---
    await pickFirstGif();
    await evalJs(`(() => {
      const ta = document.querySelector('.drawer-comment-textarea');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(ta, 'Survives failure then succeeds');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 80));

    forceNextCommentError = true;
    commentPostAttempts = 0;
    await evalJs(`document.querySelector('.drawer-send-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 700));

    const afterFail = await evalJs(`({
      hasGifPreview: Boolean(document.querySelector('.composer-gif-attachment-preview')),
      textVal: document.querySelector('.drawer-comment-textarea')?.value,
      btnDisabled: Boolean(document.querySelector('.drawer-send-btn')?.disabled)
    })`);
    assert.strictEqual(afterFail.hasGifPreview, true, 'Attached GIF MUST NOT clear when server submission fails');
    assert.strictEqual(afterFail.textVal, 'Survives failure then succeeds', 'Text MUST NOT clear when submission fails');
    assert.strictEqual(afterFail.btnDisabled, false, 'Send lock must reset after failure so user can retry');
    assert.strictEqual(commentPostAttempts, 1);

    // Retry under a 1100ms simulated network delay and click twice mid-flight
    delayNextCommentMs = 1100;
    commentPostAttempts = 0;
    await evalJs(`document.querySelector('.drawer-send-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 150));
    const midFlight = await evalJs(`({
      btnDisabled: Boolean(document.querySelector('.drawer-send-btn')?.disabled),
      spinner: Boolean(document.querySelector('.drawer-send-btn .animate-spin'))
    })`);
    assert.strictEqual(midFlight.btnDisabled, true, 'Send button MUST be disabled while request is in flight');
    assert.strictEqual(midFlight.spinner, true, 'Loading spinner should show while in flight');
    await evalJs(`document.querySelector('.drawer-send-btn')?.click()`); // mid-flight extra click must be ignored
    await waitForDomCount(7);

    assert.strictEqual(commentPostAttempts, 1, 'Mid-flight extra click must NOT trigger second request');
    dbRows = await countDbRows(testEchoId);
    assert.strictEqual(dbRows.length, 7, `After recovery retry, DB row count must be strictly 7, got ${dbRows.length}`);
    console.log('✓ Scenario F: Failure retention + lock release + mid-flight delay lock verified');

    const shotDesktop = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'gif-dedup-desktop.png'), Buffer.from(shotDesktop.data, 'base64'));
    await evalJs(`document.querySelector('.drawer-close-btn')?.click()`);
    await new Promise((r) => setTimeout(r, 250));

    // --- TEST G: Mobile Viewports (Samsung Galaxy A33 360x800 & iPhone 390x844) ---
    let mobExpectedCount = 0;
    for (const vp of [
      { name: 'Samsung Galaxy A33', width: 360, height: 800, shot: 'gif-dedup-a33.png' },
      { name: 'iPhone 14/15/16', width: 390, height: 844, shot: 'gif-dedup-iphone.png' }
    ]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        mobile: true
      });
      await new Promise((r) => setTimeout(r, 300));
      await openDrawerFor(mobileEchoId);
      commentPostAttempts = 0;
      mobExpectedCount += 1;
      await pickFirstGif();
      await evalJs(`(() => {
        const btn = document.querySelector('.drawer-send-btn');
        btn?.click();
        btn?.click();
      })()`);
      await waitForDomCount(mobExpectedCount);
      assert.strictEqual(commentPostAttempts, 1, `${vp.name}: double tap must send strictly 1 POST`);
      const mobState = await evalJs(`({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        gifs: document.querySelectorAll('.comment-attached-gif-view').length
      })`);
      assert.ok(mobState.overflow <= 2, `${vp.name}: horizontal overflow detected (${mobState.overflow}px)`);
      assert.strictEqual(mobState.gifs, mobExpectedCount, `${vp.name}: expected ${mobExpectedCount} GIF(s), got ${mobState.gifs}`);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(artifactsDir, vp.shot), Buffer.from(shot.data, 'base64'));
      await evalJs(`document.querySelector('.drawer-close-btn')?.click()`);
      await new Promise((r) => setTimeout(r, 250));
      console.log(`✓ Scenario G (${vp.name} ${vp.width}x${vp.height}): 1 GIF POST, 0 overflow`);
    }

    const mobileDbRows = await countDbRows(mobileEchoId);
    assert.strictEqual(mobileDbRows.length, 2, `2 mobile viewports (1 GIF each) must create strictly 2 DB rows, got ${mobileDbRows.length}`);

    console.log('\n🎉 ALL GIF DEDUPLICATION, IDEMPOTENCY & MULTI-VIEWPORT TESTS PASSED!');
  } catch (err) {
    console.error('\n❌ GIF DEDUPLICATION TEST FAILED:', err);
    exitCode = 1;
  } finally {
    try { await deleteEchoPermanently(testEchoId); } catch {}
    try { await deleteEchoPermanently(mobileEchoId); } catch {}
    try { chrome.kill(); } catch {}
    uiServer.close();
    apiServer.close();
    await pool.end().catch(() => {});
    process.exit(exitCode);
  }
}

run();
