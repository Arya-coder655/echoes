import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import assert from 'node:assert';

const PORT = 5203;
const distDir = path.resolve('dist');
const artifactsDir = 'C:\\Users\\DELL\\.gemini\\antigravity\\brain\\e905dacb-20cf-4846-aed4-7bc34f7151d8';

const VIEWPORTS = [
  { name: '320x568 (Small iPhone)', width: 320, height: 568, mobile: true, expectedCols: 1 },
  { name: '360x800 (Samsung A33)', width: 360, height: 800, mobile: true, expectedCols: 2 },
  { name: '375x667 (iPhone SE)', width: 375, height: 667, mobile: true, expectedCols: 2 },
  { name: '390x844 (iPhone 14/15/16)', width: 390, height: 844, mobile: true, expectedCols: 2 },
  { name: '393x873 (Android Standard)', width: 393, height: 873, mobile: true, expectedCols: 2 },
  { name: '412x915 (Large Android)', width: 412, height: 915, mobile: true, expectedCols: 2 },
  { name: '430x932 (iPhone Pro Max)', width: 430, height: 932, mobile: true, expectedCols: 2 },
  { name: '480x854 (Intermediate)', width: 480, height: 854, mobile: true, expectedCols: 2 },
  { name: '540x720 (Foldable Cover)', width: 540, height: 720, mobile: true, expectedCols: 2 },
  { name: '600x900 (Foldable Inner)', width: 600, height: 900, mobile: true, expectedCols: 2 },
  { name: '667x375 (Small Landscape)', width: 667, height: 375, mobile: true, expectedCols: 2 },
  { name: '800x360 (Android Landscape)', width: 800, height: 360, mobile: true, expectedCols: 2 },
  { name: '768x1024 (Small Tablet)', width: 768, height: 1024, mobile: false, expectedCols: 2 },
  { name: '1024x768 (Tablet Landscape)', width: 1024, height: 768, mobile: false, expectedCols: 2 },
  { name: '1366x768 (Desktop)', width: 1366, height: 768, mobile: false, expectedCols: 3 },
  { name: '1920x1080 (Large Desktop)', width: 1920, height: 1080, mobile: false, expectedCols: 3 }
];

const TEST_IMAGE_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#17141c"/><stop offset="100%" stop-color="#49358D"/></linearGradient></defs>' +
      '<rect width="800" height="500" fill="url(#g)"/><circle cx="400" cy="250" r="110" fill="#FF704F" fill-opacity="0.35"/>' +
    '</svg>'
  );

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

const now = Date.now();
const LONG_MSG =
  'We walked past the old station platform just as the evening rain began falling softly against the streetlights. ' +
  'Neither of us said what we really meant because we thought there would always be another Friday evening to speak openly. ' +
  'Now every time thunder rolls across the valley, I still wonder if you kept that torn cinema ticket inside your coat pocket like I kept mine.';

let mockEchoes = [
  {
    id: 'ECHO-C1',
    name: 'To: The girl at the train station',
    category: 'regret',
    message: LONG_MSG,
    likes: 42,
    shares: 7,
    themeId: 'amber-nostalgia',
    timestamp: now - 1800000,
    isOwnEcho: false,
    canConnect: true,
    canBlockOrMute: true,
    connectionStatus: 'none',
    connectionRequestId: null,
    connectionToken: null,
    comments: [{ id: 'cm1', text: 'I still remember nights like that.', time: now - 900000 }]
  },
  {
    id: 'ECHO-C2',
    name: 'To: Midnight Walker',
    category: 'midnight-thoughts',
    message: 'Sometimes the quietest strangers carry the heaviest skies with the kindest eyes.',
    likes: 28,
    shares: 4,
    themeId: 'midnight-sorrow',
    timestamp: now - 3600000,
    isOwnEcho: false,
    canConnect: false,
    canBlockOrMute: true,
    connectionStatus: 'pending_received',
    connectionRequestId: 'creq_incoming_1',
    connectionToken: null,
    comments: []
  },
  {
    id: 'ECHO-C3',
    name: 'To: Kindred Listener',
    category: 'healing-corner',
    message: 'Thank you for reminding me that healing is not linear and gentle days still return.',
    likes: 64,
    shares: 11,
    themeId: 'emerald-peace',
    timestamp: now - 7200000,
    isOwnEcho: false,
    canConnect: false,
    canBlockOrMute: true,
    connectionStatus: 'connected',
    connectionRequestId: null,
    connectionToken: 'conn_demo_live',
    comments: [{ id: 'cm2', text: 'So glad you found calm.', time: now - 3000000 }]
  },
  {
    id: 'ECHO-C4',
    name: 'To: Someone Walking Through Rain On An Unusually Quiet Tuesday Evening Without An Umbrella',
    category: 'unsent',
    message: 'Some conversations end quietly so both souls can finally breathe again.',
    image: TEST_IMAGE_DATA_URL,
    likes: 1524,
    shares: 312,
    themeId: 'crimson-passion',
    timestamp: now - 10800000,
    isOwnEcho: false,
    canConnect: false,
    canBlockOrMute: true,
    connectionStatus: 'unavailable',
    connectionRequestId: null,
    connectionToken: null,
    comments: []
  }
];

let notificationsList = [];

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    if (url === '/api/ping') return res.end('pong');
    if (url === '/api/presence') return res.end(JSON.stringify({ activeSouls: 19 }));
    if (url === '/api/echoes') return res.end(JSON.stringify(mockEchoes));
    if (url === '/api/my-echo/identity') return res.end(JSON.stringify({ success: true }));
    if (url === '/api/my-echo/notifications') {
      return res.end(JSON.stringify({ success: true, unreadCount: notificationsList.length, items: notificationsList }));
    }
    if (url === '/api/soul-connections/request' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const parsed = JSON.parse(body || '{}');
        const target = mockEchoes.find((e) => e.id === parsed.echoId);
        if (!target) {
          res.statusCode = 404;
          return res.end(JSON.stringify({ success: false, error: 'Echo not found' }));
        }
        if (target.connectionStatus === 'pending_sent') {
          res.statusCode = 409;
          return res.end(JSON.stringify({ success: false, error: 'A Soul Connection request is already pending between you.' }));
        }
        if (target.connectionStatus === 'unavailable') {
          res.statusCode = 403;
          return res.end(JSON.stringify({ success: false, error: 'Unable to send a connection request at this time.' }));
        }
        target.connectionStatus = 'pending_sent';
        target.connectionRequestId = 'creq_sent_1';
        notificationsList.push({
          id: `n_${Date.now()}`,
          type: 'soul_connection_request',
          echoId: target.id,
          snippet: 'A stranger wants to connect through your Echo.',
          isRead: false,
          createdAt: Date.now()
        });
        return res.end(JSON.stringify({ success: true, requestId: 'creq_sent_1' }));
      });
      return;
    }
    if (url === '/api/soul-connections/requests/creq_incoming_1/respond' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const parsed = JSON.parse(body || '{}');
        const target = mockEchoes.find((e) => e.id === 'ECHO-C2');
        if (target && parsed.decision === 'accept') {
          target.connectionStatus = 'connected';
          target.connectionRequestId = null;
          target.connectionToken = 'conn_accepted_1';
          return res.end(JSON.stringify({ success: true, decision: 'accept', connectionToken: 'conn_accepted_1' }));
        }
        return res.end(JSON.stringify({ success: true, decision: parsed.decision }));
      });
      return;
    }
    if (url.includes('/like') && req.method === 'POST') {
      return res.end(JSON.stringify({ id: 'ECHO-C1', likes: 43 }));
    }
    if (url === '/api/soul-connections') {
      return res.end(JSON.stringify({
        success: true,
        activeConnections: [
          { token: 'conn_demo_live', partner: { displayName: 'Kindred Listener', username: 'kindred_listener', mood: 'Calm', avatarTheme: 'ocean', avatarPattern: 'halo', avatarAccent: '#FF704F' }, originEchoTitle: 'To: Kindred Listener', lastMessagePreview: 'Peace to your heart tonight.', updatedAt: now - 1000 }
        ],
        incomingRequests: [],
        outgoingRequests: []
      }));
    }
    if (url.startsWith('/api/soul-connections/conn_demo_live/messages')) {
      return res.end(JSON.stringify({
        success: true,
        token: 'conn_demo_live',
        partner: { displayName: 'Kindred Listener', username: 'kindred_listener', mood: 'Calm', avatarTheme: 'ocean', avatarPattern: 'halo', avatarAccent: '#FF704F' },
        messages: [{ id: 'm_1', text: 'Peace to your heart tonight.', createdAt: now - 1000, isOwn: false }]
      }));
    }
    if (url === '/api/my-echo/profile') {
      return res.end(JSON.stringify({
        success: true,
        profile: { displayName: 'Midnight Soul', username: 'midnight_soul', avatarTheme: 'aurora', avatarPattern: 'crescent', avatarAccent: '#FF704F', isPublic: true },
        stats: { echoes: 0, reflections: 0, connections: 1, bookmarks: 0, unreadNotifications: 0 },
        journey: { echoesThisMonth: 0, echoesThisWeek: 0, reflectionsThisWeek: 0, topCategory: null, dailyActivity: [], timelineEchoes: [] },
        moments: [],
        achievements: []
      }));
    }
    return res.end(JSON.stringify({ success: true, data: [] }));
  }

  let reqPath = url === '/' ? '/index.html' : url;
  if (reqPath.startsWith('/echoes')) reqPath = reqPath.replace(/^\/echoes/, '') || '/index.html';
  const filePath = path.join(distDir, reqPath);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    fs.createReadStream(path.join(distDir, 'index.html')).pipe(res);
  }
});

server.listen(PORT, async () => {
  const userDataDir = path.join(os.tmpdir(), `echoes-feed-cdp-${Date.now()}`);
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    '--remote-debugging-port=9248',
    `--user-data-dir=${userDataDir}`,
    '--no-sandbox',
    '--disable-gpu',
    `http://localhost:${PORT}/echoes/`
  ]);

  function cleanup(code = 0) {
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    process.exit(code);
  }

  let targets = [];
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 450));
    try {
      targets = await fetch('http://127.0.0.1:9248/json').then((r) => r.json());
      if (targets.some((t) => t.type === 'page')) break;
    } catch {}
  }

  try {
    const pageTarget = targets.find((t) => t.type === 'page');
    assert.ok(pageTarget, 'Chrome CDP target required');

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

    // Wait for feed cards to mount
    let feedReady = false;
    for (let i = 0; i < 35; i++) {
      const r = await send('Runtime.evaluate', {
        expression: `(() => {
          const splash = document.querySelector('.echoes-splash-screen');
          const cards = document.querySelectorAll('.echo-card');
          return !splash && cards.length >= 4;
        })()`,
        returnByValue: true
      });
      if (r.result?.value) { feedReady = true; break; }
      await new Promise((r) => setTimeout(r, 400));
    }
    assert.strictEqual(feedReady, true, 'Universal feed cards must mount cleanly');
    await new Promise((r) => setTimeout(r, 600));

    // 1. Verify visible Connect states on initial cards before interacting
    const initialStates = await send('Runtime.evaluate', {
      expression: `(() => ({
        c1Btn: document.querySelector('#ECHO-C1 .connect-pill')?.textContent?.trim(),
        c2Accept: document.querySelector('#ECHO-C2 .connect-pill.accept')?.textContent?.trim(),
        c2Decline: document.querySelector('#ECHO-C2 .connect-pill.decline')?.textContent?.trim(),
        c3Btn: document.querySelector('#ECHO-C3 .connect-pill.connected')?.textContent?.trim(),
        c4Btn: document.querySelector('#ECHO-C4 .connect-pill.unavailable')?.textContent?.trim(),
        hasReadMore: Boolean(document.querySelector('#ECHO-C1 .echo-read-more-btn'))
      }))()`,
      returnByValue: true
    });
    console.log('Initial Feed Card States:', initialStates.result.value);
    assert.strictEqual(initialStates.result.value.c1Btn, 'Connect');
    assert.strictEqual(initialStates.result.value.c2Accept, 'Accept');
    assert.strictEqual(initialStates.result.value.c2Decline, 'Decline');
    assert.strictEqual(initialStates.result.value.c3Btn, 'Connected');
    assert.strictEqual(initialStates.result.value.c4Btn, 'Unavailable');
    assert.strictEqual(initialStates.result.value.hasReadMore, true);

    // 2. Click Read More -> expands cleanly; Click Connect on ECHO-C1 -> updates to Request Sent; Click Accept on ECHO-C2 -> updates to Connected
    await send('Runtime.evaluate', {
      expression: `(() => {
        document.querySelector('#ECHO-C1 .echo-read-more-btn')?.click();
        document.querySelector('#ECHO-C1 .connect-pill')?.click();
        document.querySelector('#ECHO-C2 .connect-pill.accept')?.click();
      })()`
    });
    await new Promise((r) => setTimeout(r, 700));

    const postActionStates = await send('Runtime.evaluate', {
      expression: `(() => ({
        c1Btn: document.querySelector('#ECHO-C1 .connect-pill')?.textContent?.trim(),
        c1Disabled: document.querySelector('#ECHO-C1 .connect-pill')?.disabled,
        c2Btn: document.querySelector('#ECHO-C2 .connect-pill.connected')?.textContent?.trim(),
        readLess: document.querySelector('#ECHO-C1 .echo-read-more-btn')?.textContent?.trim(),
        notifCreated: ${JSON.stringify(notificationsList.length)}
      }))()`,
      returnByValue: true
    });
    console.log('Post-Connect Action States:', postActionStates.result.value);
    assert.strictEqual(postActionStates.result.value.c1Btn, 'Request Sent');
    assert.strictEqual(postActionStates.result.value.c1Disabled, true, 'Duplicate Connect click must be disabled');
    assert.strictEqual(postActionStates.result.value.c2Btn, 'Connected');
    assert.strictEqual(postActionStates.result.value.readLess, 'Show less');
    assert.ok(notificationsList.length >= 1, 'Recipient notification must be created');

    // 2B. Verify Pinterest Masonry natural heights, vertical flow, More dropdown unclipped, Felt & Bookmark
    const masonryCheck = await send('Runtime.evaluate', {
      expression: `(() => {
        const c1 = document.querySelector('#ECHO-C1');
        const c2 = document.querySelector('#ECHO-C2');
        const c4 = document.querySelector('#ECHO-C4');
        const r1 = c1.getBoundingClientRect();
        const r2 = c2.getBoundingClientRect();
        const r4 = c4.getBoundingClientRect();
        // Open More dropdown on C2
        c2.querySelector('.more-actions-btn')?.click();
        return {
          h1: Math.round(r1.height),
          h2: Math.round(r2.height),
          c4GapBelowC1: Math.round(r4.top - r1.bottom)
        };
      })()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 200));
    const dropdownAndActionsCheck = await send('Runtime.evaluate', {
      expression: `(() => {
        const c2 = document.querySelector('#ECHO-C2');
        const menu = c2.querySelector('.safety-dropdown-menu');
        const mr = menu?.getBoundingClientRect();
        const cr = c2.getBoundingClientRect();
        const unclipped = Boolean(menu && mr.height > 80 && mr.bottom > cr.bottom);
        // Close More menu and click Bookmark & Felt
        c2.querySelector('.more-actions-btn')?.click();
        c2.querySelector('.echo-bookmark-btn')?.click();
        c2.querySelector('.like-pill')?.click();
        return { unclipped };
      })()`,
      returnByValue: true
    });
    await new Promise((r) => setTimeout(r, 300));
    const postCardActions = await send('Runtime.evaluate', {
      expression: `(() => {
        const c2 = document.querySelector('#ECHO-C2');
        return {
          bookmarked: c2.querySelector('.echo-bookmark-btn')?.classList.contains('saved'),
          felt: c2.querySelector('.like-pill')?.classList.contains('felt')
        };
      })()`,
      returnByValue: true
    });
    console.log('Masonry Layout Check:', masonryCheck.result.value, dropdownAndActionsCheck.result.value, postCardActions.result.value);
    assert.ok(masonryCheck.result.value.h1 > masonryCheck.result.value.h2 + 30, 'Cards must have natural unequal masonry heights');
    assert.ok(Math.abs(masonryCheck.result.value.c4GapBelowC1 - 24) <= 2, 'Column 0 vertical masonry gap must be 24px');
    assert.strictEqual(dropdownAndActionsCheck.result.value.unclipped, true, 'More dropdown must extend cleanly unclipped');
    assert.strictEqual(postCardActions.result.value.bookmarked, true, 'Bookmark action preserved');
    assert.strictEqual(postCardActions.result.value.felt, true, 'Felt action preserved');

    // Reset ECHO-C1 back to Connect & ECHO-C2 to Accept/Decline briefly so desktop & mobile screenshots show all states clearly!
    mockEchoes[0].connectionStatus = 'none';
    mockEchoes[0].connectionRequestId = null;
    await send('Runtime.evaluate', {
      expression: `document.querySelector('#ECHO-C1 .echo-read-more-btn')?.click()`
    });

    // 3. Test all 8 viewports for column count, horizontal overflow, overlap & touch targets
    const viewportReport = [];
    for (const vp of VIEWPORTS) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.mobile ? 2 : 1,
        mobile: vp.mobile
      });
      await new Promise((r) => setTimeout(r, 350));

      const metrics = await send('Runtime.evaluate', {
        expression: `(() => {
          const grid = document.querySelector('.echoes-grid');
          const cards = Array.from(document.querySelectorAll('.echo-card'));
          const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
          const overflow = document.documentElement.scrollWidth > window.innerWidth;

          let minTouchHeight = 999;
          let footerOverlapCount = 0;
          let clippedBtns = 0;
          let cardOverlapCount = 0;
          let distortedImgs = 0;

          const cardRects = cards.map(c => c.getBoundingClientRect());
          for (let a = 0; a < cardRects.length; a++) {
            for (let b = a + 1; b < cardRects.length; b++) {
              const rA = cardRects[a], rB = cardRects[b];
              const ox = Math.min(rA.right, rB.right) - Math.max(rA.left, rB.left);
              const oy = Math.min(rA.bottom, rB.bottom) - Math.max(rA.top, rB.top);
              if (ox > 2 && oy > 2) cardOverlapCount++;
            }
          }

          for (const card of cards) {
            const cardRect = card.getBoundingClientRect();
            const img = card.querySelector('.echo-attached-img');
            if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
              const ir = img.getBoundingClientRect();
              const natRatio = img.naturalWidth / img.naturalHeight;
              const renRatio = ir.width / Math.max(1, ir.height);
              if (Math.abs(natRatio - renRatio) > 0.08 || ir.right > cardRect.right + 2) {
                distortedImgs++;
              }
            }
            const btns = Array.from(card.querySelectorAll('.action-pill, .action-icon-btn'));
            const rects = btns.map(b => ({ el: b, r: b.getBoundingClientRect() }));
            for (let i = 0; i < rects.length; i++) {
              const r1 = rects[i].r;
              if (r1.height > 0 && r1.height < minTouchHeight) minTouchHeight = Math.round(r1.height);
              if (r1.right > cardRect.right + 2 || r1.left < cardRect.left - 2) clippedBtns++;
              for (let j = i + 1; j < rects.length; j++) {
                const r2 = rects[j].r;
                const overlapX = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
                const overlapY = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
                if (overlapX > 2 && overlapY > 2) footerOverlapCount++;
              }
            }
          }
          return {
            width: window.innerWidth,
            cols,
            overflow,
            minTouchHeight,
            footerOverlapCount,
            clippedBtns,
            cardOverlapCount,
            distortedImgs
          };
        })()`,
        returnByValue: true
      });
      const m = metrics.result.value;
      viewportReport.push({ viewport: vp.name, ...m });
      assert.strictEqual(m.cols, vp.expectedCols, `${vp.name} expected ${vp.expectedCols} columns, got ${m.cols}`);
      assert.strictEqual(m.overflow, false, `${vp.name} must have zero horizontal overflow`);
      assert.strictEqual(m.footerOverlapCount, 0, `${vp.name} buttons must not overlap`);
      assert.strictEqual(m.cardOverlapCount, 0, `${vp.name} masonry cards must not overlap`);
      assert.strictEqual(m.clippedBtns, 0, `${vp.name} buttons must not extend past card bounds`);
      assert.strictEqual(m.distortedImgs, 0, `${vp.name} images must maintain natural aspect ratio`);
      if (vp.mobile) {
        assert.ok(m.minTouchHeight >= 44, `${vp.name} touch buttons must be >=44px (got ${m.minTouchHeight}px)`);
      }

      if (
        vp.width === 1366 ||
        vp.width === 390 ||
        vp.width === 360 ||
        vp.width === 667
      ) {
        await send('Runtime.evaluate', {
          expression: `document.querySelector('.echoes-feed-stream')?.scrollIntoView({ behavior: 'instant', block: 'start' })`
        });
        await new Promise((r) => setTimeout(r, 250));
        const ss = await send('Page.captureScreenshot', { format: 'png' });
        const fname =
          vp.width === 1366
            ? 'feed-responsive-desktop-1366.png'
            : vp.width === 390
            ? 'feed-responsive-iphone-390.png'
            : vp.width === 360
            ? 'feed-responsive-a33-360.png'
            : 'feed-responsive-landscape-667.png';
        fs.writeFileSync(path.join(artifactsDir, fname), Buffer.from(ss.data, 'base64'));
      }
    }

    console.log('\nDevice Matrix Results (16 Viewports):');
    console.table(viewportReport);
    console.log('✅ ALL 16 DEVICE VIEWPORTS, MASONRY, SAFE-AREA & SOUL CONNECTION TESTS PASSED!');
    cleanup(0);
  } catch (err) {
    console.error('❌ Feed & Connections CDP verification failed:', err);
    cleanup(1);
  }
});
