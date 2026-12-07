import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import assert from 'node:assert';

const PORT = 5201;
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

const now = Date.now();
const MOCK_PROFILE = {
  displayName: 'Midnight Soul',
  username: 'midnight_soul',
  bio: 'Some words are too heavy to carry alone.',
  quote: 'Quiet rain heals loud thoughts.',
  mood: 'Reflective',
  avatarTheme: 'aurora',
  avatarPattern: 'crescent',
  avatarAccent: '#FF704F',
  isPublic: true,
  allowSharing: true,
  allowMoments: true,
  memberSince: now - 45 * 86400000
};

const MOCK_POSTS = [
  {
    id: 'ECHO-P1',
    name: 'To: The girl at the train station',
    category: 'regret',
    message: 'We shared an umbrella under the pouring rain for twenty minutes in November. Three years later, every autumn rain still smells like that conversation.',
    likes: 84,
    shares: 19,
    themeId: 'amber-nostalgia',
    timestamp: now - 3 * 3600000,
    status: 'active',
    comments: [{ id: 'c1', text: 'This stayed with me all evening.', time: now - 1800000 }]
  },
  {
    id: 'ECHO-P2',
    name: 'To: Younger Me',
    category: 'healing-corner',
    message: 'You survived every storm you thought would drown you. Be proud of the quiet strength it took just to wake up softly again.',
    likes: 112,
    shares: 24,
    themeId: 'emerald-peace',
    timestamp: now - 2 * 86400000,
    status: 'active',
    comments: [{ id: 'c2', text: 'Needed these exact words tonight.', time: now - 86400000 }]
  },
  {
    id: 'ECHO-P3',
    name: 'To: Unsent Pages',
    category: 'midnight-thoughts',
    message: 'It is 2:14 AM and the city feels asleep except for the streetlamps and the thoughts I still write to you in my head.',
    likes: 56,
    shares: 8,
    themeId: 'midnight-sorrow',
    timestamp: now - 6 * 86400000,
    status: 'active',
    comments: []
  }
];

const MOCK_MOMENTS = [
  {
    id: 'm-1',
    momentType: "Today's Mood",
    text: 'Listening to midnight rain with a warm cup of tea.',
    gradientId: 'ocean',
    moodIcon: '🌧️',
    animationStyle: 'rain',
    isPublic: true,
    createdAt: now - 2 * 3600000,
    expiresAt: now + 22 * 3600000
  },
  {
    id: 'm-2',
    momentType: 'A Small Victory',
    text: 'Didn’t text back someone who used to make me feel small.',
    gradientId: 'ember',
    moodIcon: '✨',
    animationStyle: 'float',
    isPublic: true,
    createdAt: now - 5 * 3600000,
    expiresAt: now + 19 * 3600000
  }
];

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (url === '/api/ping') return res.end('pong');
    if (url === '/api/presence') return res.end(JSON.stringify({ activeSouls: 24 }));
    if (url === '/api/echoes') return res.end(JSON.stringify(MOCK_POSTS));
    if (url === '/api/my-echo/identity') return res.end(JSON.stringify({ success: true }));
    if (url === '/api/my-echo/notifications') return res.end(JSON.stringify({ success: true, unreadCount: 1, items: [{ id: 'n1', type: 'echo_reply', echoId: 'ECHO-P1', snippet: 'This stayed with me all evening.', isRead: false, createdAt: now - 1800000 }] }));
    if (url === '/api/my-echo/profile') {
      return res.end(JSON.stringify({
        success: true,
        profile: MOCK_PROFILE,
        stats: { echoes: 3, reflections: 5, connections: 305, bookmarks: 2, unreadNotifications: 1 },
        journey: {
          echoesThisMonth: 3,
          echoesThisWeek: 2,
          reflectionsThisWeek: 4,
          topCategory: { id: 'regret', count: 1 },
          dailyActivity: Array.from({ length: 14 }, (_, i) => ({
            date: `2026-12-${String(i + 1).padStart(2, '0')}`,
            label: ['M','T','W','T','F','S','S'][i % 7],
            echoes: i % 4 === 0 ? 1 : 0,
            reflections: i % 3 === 0 ? 2 : 0,
            total: (i % 4 === 0 ? 1 : 0) + (i % 3 === 0 ? 2 : 0)
          })),
          timelineEchoes: MOCK_POSTS.map(p => ({ id: p.id, name: p.name, category: p.category, themeId: p.themeId, snippet: p.message.slice(0, 95), timestamp: p.timestamp, likes: p.likes }))
        },
        moments: MOCK_MOMENTS
      }));
    }
    if (url === '/api/my-echo/posts') return res.end(JSON.stringify({ success: true, total: 3, items: MOCK_POSTS }));
    if (url === '/api/my-echo/bookmarks') return res.end(JSON.stringify({ success: true, items: MOCK_POSTS.slice(0, 2) }));
    if (url === '/api/my-echo/comments') return res.end(JSON.stringify({ success: true, total: 1, items: [{ id: 'rc1', echoId: 'ECHO-P2', text: 'Your words feel like warm light.', timestamp: now - 3600000, reactionsCount: 4, reactionBreakdown: { heart: 3, hug: 1 }, echoRecipient: 'Younger Me', echoSnippet: 'You survived every storm...' }] }));
    if (url === '/api/my-echo/replies') return res.end(JSON.stringify({ success: true, items: [{ id: 'rep1', echoId: 'ECHO-P1', replyText: 'This stayed with me all evening.', replyTime: now - 1800000, echoRecipient: 'The girl at the train station', echoSnippet: 'We shared an umbrella...', isRead: false }] }));
    if (url.startsWith('/api/profiles/')) {
      return res.end(JSON.stringify({
        success: true,
        found: true,
        restricted: false,
        profile: MOCK_PROFILE,
        stats: { echoes: 3, reflections: 5, connections: 305 },
        journey: { echoesThisMonth: 3, topCategory: { id: 'regret', count: 1 }, timelineEchoes: [] },
        moments: MOCK_MOMENTS,
        echoes: MOCK_POSTS
      }));
    }
    if (url.includes('/comments')) return res.end(JSON.stringify({ data: MOCK_POSTS[0].comments }));
    return res.end(JSON.stringify({ success: true }));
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
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new',
    '--remote-debugging-port=9246',
    '--no-sandbox',
    '--disable-gpu',
    `http://localhost:${PORT}/echoes/`
  ]);

  function cleanup(code = 0) {
    try { chrome.kill(); } catch {}
    try { server.close(); } catch {}
    process.exit(code);
  }

  await new Promise(r => setTimeout(r, 1800));

  try {
    const targetsRes = await fetch('http://127.0.0.1:9246/json');
    const targets = await targetsRes.json();
    const pageTarget = targets.find(t => t.type === 'page');
    assert.ok(pageTarget, 'Chrome CDP target required');

    const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    let messageId = 1;
    const pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    });
    function sendCommand(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = messageId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }
    if (ws.readyState !== 1) await new Promise(r => ws.addEventListener('open', r, { once: true }));

    await sendCommand('Page.enable');
    await sendCommand('Runtime.enable');

    console.log('--- 1. Desktop Social Profile Audit (1366x768) ---');
    await sendCommand('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });

    // Wait for splash screen to finish and click My Echo
    let clicked = false;
    for (let i = 0; i < 20; i++) {
      const r = await sendCommand('Runtime.evaluate', {
        expression: `(() => {
          const splash = document.querySelector('.echoes-splash-screen');
          const btn = document.querySelector('.my-echo-nav-btn');
          if (!splash && btn) { btn.click(); return true; }
          return false;
        })()`,
        returnByValue: true
      });
      if (r.result?.value) { clicked = true; break; }
      await new Promise(r => setTimeout(r, 350));
    }
    assert.strictEqual(clicked, true, 'Must click My Echo navbar button');
    await new Promise(r => setTimeout(r, 900));

    const desktopAudit = await sendCommand('Runtime.evaluate', {
      expression: `(() => {
        return {
          displayName: document.querySelector('.myecho-display-name')?.textContent,
          handle: document.querySelector('.myecho-handle-subline')?.textContent,
          gridTiles: document.querySelectorAll('.ig-echo-tile').length,
          momentBubbles: document.querySelectorAll('.moment-bubble-item').length,
          hasBackupInHeader: document.querySelector('.myecho-topbar')?.textContent.includes('Backup Key'),
          overflow: document.documentElement.scrollWidth > window.innerWidth
        };
      })()`,
      returnByValue: true
    });
    console.log('Desktop Audit:', JSON.stringify(desktopAudit.result?.value, null, 2));
    assert.strictEqual(desktopAudit.result?.value?.displayName, 'Midnight Soul');
    assert.strictEqual(desktopAudit.result?.value?.gridTiles, 3);
    assert.strictEqual(desktopAudit.result?.value?.hasBackupInHeader, false);
    assert.strictEqual(desktopAudit.result?.value?.overflow, false);

    const ssMain = await sendCommand('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'myecho-social-profile-desktop.png'), Buffer.from(ssMain.data, 'base64'));
    console.log('📸 Captured myecho-social-profile-desktop.png');

    // Open Echo Moment Viewer
    await sendCommand('Runtime.evaluate', {
      expression: `(() => {
        const bubble = document.querySelectorAll('.moment-bubble-item')[1];
        if (bubble) bubble.click();
      })()`
    });
    await new Promise(r => setTimeout(r, 600));
    const ssMoment = await sendCommand('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'myecho-moment-viewer-desktop.png'), Buffer.from(ssMoment.data, 'base64'));
    console.log('📸 Captured myecho-moment-viewer-desktop.png');

    // Close Moment Viewer & switch to Soul Story tab
    await sendCommand('Runtime.evaluate', {
      expression: `(() => {
        const close = document.querySelector('.moment-viewer-icon-btn[aria-label="Close Moment"]');
        if (close) close.click();
        const story = Array.from(document.querySelectorAll('.profile-nav-tab')).find(t => t.textContent.includes('Soul Story'));
        if (story) story.click();
      })()`
    });
    await new Promise(r => setTimeout(r, 600));
    const ssStory = await sendCommand('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'myecho-soul-story-desktop.png'), Buffer.from(ssStory.data, 'base64'));
    console.log('📸 Captured myecho-soul-story-desktop.png');

    // 2. Mobile 360x800 Audit
    console.log('--- 2. Mobile Responsive Audit (360x800) ---');
    await sendCommand('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
    await sendCommand('Runtime.evaluate', {
      expression: `(() => {
        const echoesTab = Array.from(document.querySelectorAll('.profile-nav-tab')).find(t => t.textContent.includes('My Echoes'));
        if (echoesTab) echoesTab.click();
      })()`
    });
    await new Promise(r => setTimeout(r, 600));

    const mobileAudit = await sendCommand('Runtime.evaluate', {
      expression: `(() => {
        const shell = document.querySelector('.myecho-profile-shell');
        return {
          gridTiles: document.querySelectorAll('.ig-echo-tile').length,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          shellOverflow: shell ? shell.scrollWidth > shell.clientWidth : false
        };
      })()`,
      returnByValue: true
    });
    console.log('Mobile Audit:', JSON.stringify(mobileAudit.result?.value, null, 2));
    assert.strictEqual(mobileAudit.result?.value?.overflow, false);
    assert.strictEqual(mobileAudit.result?.value?.shellOverflow, false);

    const ssMobile = await sendCommand('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactsDir, 'myecho-social-profile-mobile.png'), Buffer.from(ssMobile.data, 'base64'));
    console.log('📸 Captured myecho-social-profile-mobile.png');

    console.log('\n🎉 ALL CDP VISUAL PROFILE VERIFICATIONS PASSED!\n');
    cleanup(0);
  } catch (err) {
    console.error('❌ CDP UI check failed:', err);
    cleanup(1);
  }
});
