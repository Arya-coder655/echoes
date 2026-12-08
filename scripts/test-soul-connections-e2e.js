import assert from 'node:assert';
import {
  initDatabase,
  pool,
  registerOrVerifyIdentity,
  createEcho,
  deleteEchoPermanently
} from '../server/db.js';
import app from '../server/index.js';

const TEST_PORT = 3102;

async function reqJson(url, options = {}) {
  const res = await fetch(url, options);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, json };
}

async function run() {
  console.log('💬 Starting Soul Connections Backend & TiDB E2E Test Suite...\n');
  await initDatabase();

  const server = await new Promise((resolve) => {
    const s = app.listen(TEST_PORT, () => resolve(s));
  });

  const base = `http://localhost:${TEST_PORT}/api`;
  const ts = Date.now();
  const userA = { id: `conn_e2e_a_${ts}`, secret: 'a'.repeat(48) };
  const userB = { id: `conn_e2e_b_${ts}`, secret: 'b'.repeat(48) };
  const userC = { id: `conn_e2e_c_${ts}`, secret: 'c'.repeat(48) };
  const userEmpty = { id: `conn_e2e_empty_${ts}`, secret: 'd'.repeat(48) };
  const createdEchoIds = [];

  try {
    // 1. Auth checks: missing headers & invalid secret -> 401
    const noAuth = await reqJson(`${base}/soul-connections`);
    assert.strictEqual(noAuth.status, 401, 'Missing auth must return 401');

    await registerOrVerifyIdentity(userA.id, userA.secret);
    await registerOrVerifyIdentity(userB.id, userB.secret);
    await registerOrVerifyIdentity(userC.id, userC.secret);
    await registerOrVerifyIdentity(userEmpty.id, userEmpty.secret);

    const badAuth = await reqJson(`${base}/soul-connections`, {
      headers: {
        'x-echo-identity-id': userA.id,
        'x-echo-identity-secret': 'wrong-secret-value'
      }
    });
    assert.strictEqual(badAuth.status, 401, 'Invalid secret must return 401');
    console.log('✓ Auth failure cases (missing credentials & invalid secret -> 401) passed');

    const headersA = {
      'Content-Type': 'application/json',
      'x-echo-identity-id': userA.id,
      'x-echo-identity-secret': userA.secret
    };
    const headersB = {
      'Content-Type': 'application/json',
      'x-echo-identity-id': userB.id,
      'x-echo-identity-secret': userB.secret
    };
    const headersC = {
      'Content-Type': 'application/json',
      'x-echo-identity-id': userC.id,
      'x-echo-identity-secret': userC.secret
    };
    const headersEmpty = {
      'Content-Type': 'application/json',
      'x-echo-identity-id': userEmpty.id,
      'x-echo-identity-secret': userEmpty.secret
    };

    // Provision profiles
    await reqJson(`${base}/my-echo/profile`, { headers: headersA });
    await reqJson(`${base}/my-echo/profile`, { headers: headersB });
    await reqJson(`${base}/my-echo/profile`, { headers: headersC });
    await reqJson(`${base}/my-echo/profile`, { headers: headersEmpty });

    // 2. Empty user -> 0 connections
    const emptyRes = await reqJson(`${base}/soul-connections`, { headers: headersEmpty });
    assert.strictEqual(emptyRes.status, 200);
    assert.strictEqual(emptyRes.json.success, true);
    assert.deepStrictEqual(emptyRes.json.activeConnections, []);
    assert.deepStrictEqual(emptyRes.json.incomingRequests, []);
    assert.deepStrictEqual(emptyRes.json.outgoingRequests, []);
    console.log('✓ 0 connections empty user payload verified');

    // Seed Echoes for A, B, C
    const echoBId = `ECHO-CONN-B-${ts.toString().slice(-6)}`;
    const echoCId = `ECHO-CONN-C-${ts.toString().slice(-6)}`;
    createdEchoIds.push(echoBId, echoCId);

    await createEcho({
      id: echoBId,
      name: 'To: Quiet Harbor',
      category: 'healing-corner',
      message: 'Every storm eventually learns how to rest.',
      themeId: 'emerald-peace',
      timestamp: ts,
      authorId: userB.id
    });
    await createEcho({
      id: echoCId,
      name: 'To: Night Window',
      category: 'midnight-thoughts',
      message: 'Counting streetlights until the world softens.',
      themeId: 'midnight-sorrow',
      timestamp: ts - 500,
      authorId: userC.id
    });

    // 3. User A sends Soul Connection request on Echo B
    const reqAB = await reqJson(`${base}/soul-connections/request`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        echoId: echoBId,
        introMessage: 'Your words stayed with me tonight.'
      })
    });
    assert.strictEqual(reqAB.status, 201, `Expected 201 for connection request, got ${reqAB.status}`);
    assert.strictEqual(reqAB.json.success, true);
    const reqABId = reqAB.json.requestId;
    assert(reqABId, 'Request ID must be returned');

    // Duplicate pending request -> 409
    const dupAB = await reqJson(`${base}/soul-connections/request`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ echoId: echoBId, introMessage: 'Duplicate ping' })
    });
    assert.strictEqual(dupAB.status, 409, 'Duplicate connection request must return 409');

    // Self-connection -> 400
    const selfConn = await reqJson(`${base}/soul-connections/request`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ echoId: echoBId })
    });
    assert.strictEqual(selfConn.status, 400, 'Self connection must return 400');

    // Pending state visibility: A sees outgoing, B sees incoming, C sees neither
    const listPendingA = await reqJson(`${base}/soul-connections`, { headers: headersA });
    const listPendingB = await reqJson(`${base}/soul-connections`, { headers: headersB });
    const listPendingC = await reqJson(`${base}/soul-connections`, { headers: headersC });

    assert.strictEqual(listPendingA.json.outgoingRequests.length, 1);
    assert.strictEqual(listPendingA.json.outgoingRequests[0].requestId, reqABId);
    assert.strictEqual(listPendingA.json.outgoingRequests[0].id, reqABId);
    assert.strictEqual(listPendingB.json.incomingRequests.length, 1);
    assert.strictEqual(listPendingB.json.incomingRequests[0].requestId, reqABId);
    assert.strictEqual(listPendingB.json.incomingRequests[0].partner.username.length > 0, true);
    assert.strictEqual(listPendingB.json.incomingRequests[0].partner.identityId, undefined, 'Never leak raw partner identityId');
    assert.strictEqual(listPendingC.json.incomingRequests.length, 0);
    assert.strictEqual(listPendingC.json.outgoingRequests.length, 0);
    console.log('✓ Pending incoming/outgoing requests, duplicate 409, and partner privacy verified');

    // 4. Unauthorized user C cannot respond to A->B request
    const unauthAccept = await reqJson(`${base}/soul-connections/requests/${reqABId}/respond`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ decision: 'accept' })
    });
    assert(unauthAccept.status >= 400, 'Unauthorized user cannot respond to another user request');

    // 5. User B accepts A->B request
    const acceptAB = await reqJson(`${base}/soul-connections/requests/${reqABId}/respond`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ decision: 'accept' })
    });
    assert.strictEqual(acceptAB.status, 200);
    assert.strictEqual(acceptAB.json.success, true);
    const tokenAB = acceptAB.json.connectionToken;
    assert(tokenAB, 'Accepted request must create connectionToken');

    const activeA1 = await reqJson(`${base}/soul-connections`, { headers: headersA });
    const activeB1 = await reqJson(`${base}/soul-connections`, { headers: headersB });
    assert.strictEqual(activeA1.json.activeConnections.length, 1);
    assert.strictEqual(activeB1.json.activeConnections.length, 1);
    assert.strictEqual(activeA1.json.activeConnections[0].token, tokenAB);
    assert.strictEqual(activeB1.json.activeConnections[0].token, tokenAB);
    assert(activeA1.json.activeConnections[0].createdAt > 0, 'createdAt timestamp present');
    assert(activeA1.json.activeConnections[0].originEchoSnippet.includes('storm'), 'originEchoSnippet preserved');
    console.log('✓ Accepted mutual connection visible to both User A and User B');

    // 6. Multiple accepted connections: A requests C, C accepts
    const reqAC = await reqJson(`${base}/soul-connections/request`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ echoId: echoCId, introMessage: 'Counting streetlights too.' })
    });
    assert.strictEqual(reqAC.status, 201);
    const acceptAC = await reqJson(`${base}/soul-connections/requests/${reqAC.json.requestId}/respond`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ decision: 'accept' })
    });
    assert.strictEqual(acceptAC.status, 200);
    const tokenAC = acceptAC.json.connectionToken;

    const multiA = await reqJson(`${base}/soul-connections`, { headers: headersA });
    assert.strictEqual(multiA.json.activeConnections.length, 2, 'User A now has 2 active connections');
    console.log('✓ Multiple accepted connections returned accurately');

    // 7. Messages & unauthorized conversation access
    const unauthMsgs = await reqJson(`${base}/soul-connections/${tokenAB}/messages`, { headers: headersC });
    assert.strictEqual(unauthMsgs.status, 403, 'Non-participant User C blocked with 403');

    const sentMsg = await reqJson(`${base}/soul-connections/${tokenAB}/messages`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ text: 'Hello quiet harbor, glad we connected.' })
    });
    assert.strictEqual(sentMsg.status, 201);
    const msgId = sentMsg.json.message.id;

    const msgsB = await reqJson(`${base}/soul-connections/${tokenAB}/messages`, { headers: headersB });
    assert.strictEqual(msgsB.status, 200);
    assert.strictEqual(msgsB.json.messages.length, 2, 'Intro message + sent reply must both be present');
    assert.strictEqual(msgsB.json.messages[0].text, 'Your words stayed with me tonight.');
    assert.strictEqual(msgsB.json.messages[1].text, 'Hello quiet harbor, glad we connected.');

    const listAfterMsg = await reqJson(`${base}/soul-connections`, { headers: headersB });
    const connB = listAfterMsg.json.activeConnections.find((c) => c.token === tokenAB);
    assert(connB.lastMessage && connB.lastMessage.text.includes('Hello quiet harbor'));
    assert(connB.lastMessagePreview && connB.lastMessagePreview.includes('Hello quiet harbor'));

    // User B cannot delete A's message; A can delete own message
    const delByB = await reqJson(`${base}/soul-connections/${tokenAB}/messages/${msgId}`, {
      method: 'DELETE',
      headers: headersB
    });
    assert(delByB.status >= 400, 'Partner cannot delete someone else message');

    const delByA = await reqJson(`${base}/soul-connections/${tokenAB}/messages/${msgId}`, {
      method: 'DELETE',
      headers: headersA
    });
    assert.strictEqual(delByA.status, 200);
    console.log('✓ Unauthorized conversation 403, message send/read/preview & owner-only delete verified');

    // 8. Disconnect A<->B: disconnected record must NOT appear in activeConnections for either A or B
    const discRes = await reqJson(`${base}/soul-connections/${tokenAB}`, {
      method: 'DELETE',
      headers: headersA
    });
    assert.strictEqual(discRes.status, 200);

    const afterDiscA = await reqJson(`${base}/soul-connections`, { headers: headersA });
    const afterDiscB = await reqJson(`${base}/soul-connections`, { headers: headersB });
    assert.strictEqual(afterDiscA.json.activeConnections.some((c) => c.token === tokenAB), false, 'Disconnected A<->B filtered out for A');
    assert.strictEqual(afterDiscA.json.activeConnections.some((c) => c.token === tokenAC), true, 'Active A<->C still listed for A');
    assert.strictEqual(afterDiscB.json.activeConnections.length, 0, 'Disconnected A<->B filtered out for B');
    console.log('✓ Disconnected connection filtered out cleanly for both users');

    console.log('\n🎉 ALL SOUL CONNECTIONS BACKEND & TIDB E2E CHECKS PASSED!');
  } finally {
    for (const eid of createdEchoIds) {
      await deleteEchoPermanently(eid).catch(() => {});
    }
    for (const uid of [userA.id, userB.id, userC.id, userEmpty.id]) {
      await pool.query('DELETE FROM soul_messages WHERE sender_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM soul_connections WHERE participant_a = ? OR participant_b = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM soul_connection_requests WHERE sender_id = ? OR recipient_id = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM user_achievements WHERE identity_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM my_echo_notifications WHERE recipient_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM anonymous_profiles WHERE identity_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM anonymous_identities WHERE id = ?', [uid]).catch(() => {});
    }
    server?.close();
    await pool.end().catch(() => {});
  }
}

run().then(() => process.exit(0)).catch((err) => {
  console.error('\n❌ Soul Connections E2E failed:', err);
  process.exit(1);
});
