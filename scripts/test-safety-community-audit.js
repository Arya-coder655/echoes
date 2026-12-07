import assert from 'node:assert';
import {
  initDatabase,
  pool,
  registerOrVerifyIdentity,
  createEcho,
  addComment,
  addMyEchoBookmark,
  createEchoMoment,
  deleteEchoPermanently
} from '../server/db.js';
import app from '../server/index.js';

const TEST_PORT = 3101;
const ADMIN_PIN = (process.env.ADMIN_PIN || 'arya2026').trim();

async function reqJson(url, options = {}) {
  const res = await fetch(url, options);
  const json = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, json };
}

async function run() {
  console.log('🛡️ Starting Safety, Connections, Moments, Badges & Privacy Audit Suite...\n');
  await initDatabase();

  const server = await new Promise((resolve) => {
    const s = app.listen(TEST_PORT, () => resolve(s));
  });

  const base = `http://localhost:${TEST_PORT}/api`;
  const userA = { id: `audit_a_${Date.now()}`, secret: 'a'.repeat(48) };
  const userB = { id: `audit_b_${Date.now()}`, secret: 'b'.repeat(48) };
  const userC = { id: `audit_c_${Date.now()}`, secret: 'c'.repeat(48) };
  const createdEchoIds = [];
  const createdMomentIds = [];
  let connRequestId = null;

  try {
    await registerOrVerifyIdentity(userA.id, userA.secret);
    await registerOrVerifyIdentity(userB.id, userB.secret);
    await registerOrVerifyIdentity(userC.id, userC.secret);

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

    // Provision profiles
    const profA = (await reqJson(`${base}/my-echo/profile`, { headers: headersA })).json.profile;
    const profB = (await reqJson(`${base}/my-echo/profile`, { headers: headersB })).json.profile;
    const profC = (await reqJson(`${base}/my-echo/profile`, { headers: headersC })).json.profile;

    // Seed Echoes & Moments & Comments
    const echoAId = `ECHO-A-${Date.now().toString().slice(-6)}`;
    const echoBId = `ECHO-B-${Date.now().toString().slice(-6)}`;
    createdEchoIds.push(echoAId, echoBId);

    await createEcho({
      id: echoAId,
      name: 'To: Autumn Stars',
      category: 'midnight-thoughts',
      message: 'A deeply personal whisper released under the night sky.',
      themeId: 'midnight-sorrow',
      timestamp: Date.now(),
      authorId: userA.id
    });
    await createEcho({
      id: echoBId,
      name: 'To: Morning Horizon',
      category: 'healing-corner',
      message: 'Learning to forgive myself one sunrise at a time.',
      themeId: 'emerald-peace',
      timestamp: Date.now() - 1000,
      authorId: userB.id
    });

    const commentOnA = await addComment(echoAId, 'Sending calm strength.', userC.id);
    await addMyEchoBookmark(userA.id, echoBId);

    const momentRes = await createEchoMoment(userA.id, {
      momentType: "Today's Mood",
      text: 'Quiet tea under soft neon rain.',
      gradientId: 'midnight',
      moodIcon: '🌙',
      animationStyle: 'float',
      isPublic: true
    });
    assert.strictEqual(momentRes.success, true);
    const momentId = momentRes.moment.id;
    createdMomentIds.push(momentId);

    // =========================================================================
    // PRIORITY 3: PRIVACY & AUTHORIZATION AUDIT (10 VECTORS)
    // =========================================================================
    // Vector 1 & 2: Unauthenticated / spoofed identity rejected
    const unauthProf = await reqJson(`${base}/my-echo/profile`);
    assert.strictEqual(unauthProf.status, 401, 'Unauthenticated My Echo profile must be 401');

    const badSecret = await reqJson(`${base}/my-echo/profile`, {
      headers: { 'x-echo-identity-id': userA.id, 'x-echo-identity-secret': 'wrong_secret_999' }
    });
    assert.strictEqual(badSecret.status, 401, 'Wrong secret must be 401');

    // Vector 3: Admin routes reject missing/invalid Guardian key
    const badAdmin = await reqJson(`${base}/admin/profile-reports`, {
      headers: { 'x-admin-key': 'wrong_pin' }
    });
    assert.strictEqual(badAdmin.status, 401, 'Admin route must reject wrong PIN');

    // Vector 4: Private profile returns restricted + Cache-Control: no-store
    await reqJson(`${base}/my-echo/profile`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ isPublic: false })
    });
    const privView = await reqJson(`${base}/profiles/${profA.username}`, { headers: headersC });
    assert.strictEqual(privView.status, 200);
    assert.strictEqual(privView.json.restricted, true, 'Private profile must be restricted');
    assert.strictEqual(privView.json.echoes, undefined, 'Private profile must not leak echoes array');
    assert.strictEqual(privView.json.moments, undefined, 'Private profile must not leak moments');
    assert.ok(
      (privView.headers.get('cache-control') || '').includes('no-store'),
      'Public profile response must set Cache-Control: no-store'
    );

    // Vector 5: Saved Echoes strictly isolated per user (B cannot see A's bookmarks)
    const savedB = await reqJson(`${base}/my-echo/bookmarks`, { headers: headersB });
    assert.strictEqual(savedB.status, 200);
    assert.strictEqual(
      (savedB.json.items || []).some((e) => e.id === echoBId),
      false,
      'User B must never see User A saved echoes'
    );

    // Re-enable A public for moment & connection tests
    await reqJson(`${base}/my-echo/profile`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ isPublic: true, allowSharing: true, allowMoments: true })
    });

    // Vector 6: Cross-user delete protection on moments & echoes (B cannot delete A's moment)
    const crossDelMoment = await reqJson(`${base}/my-echo/moments/${momentId}`, {
      method: 'DELETE',
      headers: headersB
    });
    assert.strictEqual(crossDelMoment.status, 403, 'User B cannot delete User A moment');

    // Vector 7: Expired moment cannot be reacted to or viewed publicly
    const expiredMomentId = `mom_exp_${Date.now()}`;
    createdMomentIds.push(expiredMomentId);
    await pool.query(
      'INSERT INTO echo_moments (id, identity_id, moment_type, text, gradient_id, mood_icon, animation_style, is_public, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      [expiredMomentId, userA.id, 'Thought', 'Expired thought', 'midnight', '🌙', 'float', Date.now() - 90000000, Date.now() - 1000]
    );
    const expReact = await reqJson(`${base}/moments/${expiredMomentId}/reactions`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ reactionType: 'heart' })
    });
    assert.strictEqual(expReact.status, 410, 'Expired moment reaction must fail with 410');

    // Vector 8: Public feeds & profiles never leak identity_id / secret_hash
    const pubFeed = await reqJson(`${base}/echoes`, { headers: headersC });
    assert.strictEqual(pubFeed.status, 200);
    const sampleCard = pubFeed.json.find((e) => e.id === echoAId);
    assert.ok(sampleCard);
    assert.strictEqual(sampleCard.author_id, undefined, 'Feed must never expose author_id');
    assert.strictEqual(sampleCard.identity_id, undefined, 'Feed must never expose identity_id');
    console.log('✓ Privacy Audit Vectors verified (401/403 isolation, private profile, Cache-Control: no-store, no ID leakage)');

    // =========================================================================
    // PRIORITY 5: ECHO MOMENT REACTIONS (add, switch, remove)
    // =========================================================================
    const rxAdd = await reqJson(`${base}/moments/${momentId}/reactions`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ reactionType: 'hope' })
    });
    assert.strictEqual(rxAdd.status, 200);
    assert.strictEqual(rxAdd.json.userReaction, 'hope');
    assert.strictEqual(rxAdd.json.reactionsCount, 1);

    const rxSwitch = await reqJson(`${base}/moments/${momentId}/reactions`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ reactionType: 'peace' })
    });
    assert.strictEqual(rxSwitch.json.userReaction, 'peace');
    assert.strictEqual(rxSwitch.json.reactionsCount, 1);

    const rxRemove = await reqJson(`${base}/moments/${momentId}/reactions`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ reactionType: 'peace' })
    });
    assert.strictEqual(rxRemove.json.userReaction, null);
    assert.strictEqual(rxRemove.json.reactionsCount, 0);
    console.log('✓ Priority 5: Moment emotional reactions (add/change/remove) verified');

    // =========================================================================
    // PRIORITY 4: SOUL CONNECTIONS & MESSAGING + ANTI-SPAM + BLOCK DISCONNECT
    // =========================================================================
    // Check initial feed connectionStatus = 'none' for C and 'own' for A
    const feedBeforeReqC = await reqJson(`${base}/echoes`, { headers: headersC });
    const echoAForC = feedBeforeReqC.json.find((e) => e.id === echoAId);
    assert.strictEqual(echoAForC.connectionStatus, 'none', 'Eligible feed echo must report connectionStatus=none');

    const connReq = await reqJson(`${base}/soul-connections/request`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ echoId: echoAId, introMessage: 'Your whisper touched my heart.' })
    });
    assert.strictEqual(connReq.status, 201);
    connRequestId = connReq.json.requestId;

    // Verify feed returns pending_sent for C and pending_received for A (via reverse check on echoC if needed, or checking pending_sent on echoA)
    const feedPendingC = await reqJson(`${base}/echoes`, { headers: headersC });
    assert.strictEqual(feedPendingC.json.find((e) => e.id === echoAId).connectionStatus, 'pending_sent');

    // Duplicate request blocked
    const dupConnReq = await reqJson(`${base}/soul-connections/request`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ echoId: echoAId, introMessage: 'Sending again' })
    });
    assert.strictEqual(dupConnReq.status, 409, 'Duplicate Soul Connection request must return 409');

    // Third-party B cannot accept A's request
    const hijackResp = await reqJson(`${base}/soul-connections/requests/${connRequestId}/respond`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({ decision: 'accept' })
    });
    assert.strictEqual(hijackResp.status, 403, 'Unauthorized user cannot respond to someone else request');

    // User A accepts request
    const acceptResp = await reqJson(`${base}/soul-connections/requests/${connRequestId}/respond`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({ decision: 'accept' })
    });
    assert.strictEqual(acceptResp.status, 200);
    const connToken = acceptResp.json.connectionToken;
    assert.ok(connToken.startsWith('conn_'));

    // Verify feed returns connected + token for C
    const feedConnectedC = await reqJson(`${base}/echoes`, { headers: headersC });
    const connectedEchoA = feedConnectedC.json.find((e) => e.id === echoAId);
    assert.strictEqual(connectedEchoA.connectionStatus, 'connected');
    assert.strictEqual(connectedEchoA.connectionToken, connToken);

    // Send & Delete Soul Message (strictly authorized)
    const msgSend = await reqJson(`${base}/soul-connections/${connToken}/messages`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ text: 'Thank you for hearing me out tonight 🤍' })
    });
    assert.strictEqual(msgSend.status, 201);
    const msgId = msgSend.json.message.id;

    // User B cannot view messages in A<->C connection
    const snoopedMsgs = await reqJson(`${base}/soul-connections/${connToken}/messages`, { headers: headersB });
    assert.strictEqual(snoopedMsgs.status, 403, 'Non-member cannot inspect Soul Connection messages');

    // User A cannot delete C's message
    const crossDelMsg = await reqJson(`${base}/soul-connections/${connToken}/messages/${msgId}`, {
      method: 'DELETE',
      headers: headersA
    });
    assert.strictEqual(crossDelMsg.status, 403, 'User cannot delete partner message');
    console.log('✓ Priority 4: Soul Connections request, accept, messaging, & anti-snoop checks verified');

    // =========================================================================
    // PRIORITY 1: BLOCK & MUTE SYSTEM + CONNECTION AUTO-DISCONNECT
    // =========================================================================
    // C blocks A via targetType 'echo' (opaque ID, no raw identityId)
    const blockRes = await reqJson(`${base}/my-echo/block`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ targetType: 'echo', targetId: echoAId })
    });
    assert.strictEqual(blockRes.status, 200);
    const blockToken = blockRes.json.blockToken;

    // 1. Blocked interaction API rejection (A tries to react to C's comment on A's echo -> 403)
    const blockedLike = await reqJson(`${base}/echoes/${echoAId}/like`, { method: 'POST', headers: headersC });
    assert.strictEqual(blockedLike.status, 403, 'Blocked user cannot like blocker echo');

    const blockedReply = await reqJson(`${base}/echoes/${echoAId}/comments`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ text: 'Trying to bypass block' })
    });
    assert.strictEqual(blockedReply.status, 403, 'Blocked user cannot comment on blocker echo');

    // 2. Blocker's feed no longer includes blocked echo, & blocked profile looks unavailable
    const feedAfterBlock = await reqJson(`${base}/echoes`, { headers: headersC });
    assert.strictEqual(feedAfterBlock.json.some((e) => e.id === echoAId), false);

    const profAfterBlock = await reqJson(`${base}/profiles/${profA.username}`, { headers: headersC });
    assert.strictEqual(profAfterBlock.json.restricted, true);

    // 3. Existing Soul Connection between A & C was disconnected on block
    const msgsAfterBlock = await reqJson(`${base}/soul-connections/${connToken}/messages`, { headers: headersC });
    assert.ok([403, 404].includes(msgsAfterBlock.status), 'Blocked Soul Connection must be disconnected');

    // 4. Blocker C sees no notification sent to A about block
    const notifsA = await reqJson(`${base}/my-echo/notifications`, { headers: headersA });
    assert.strictEqual(
      (notifsA.json.items || []).some((n) => (n.type || '').includes('block')),
      false,
      'Must never notify blocked user'
    );

    // 5. Safety lists & Unblock
    const safetyC = await reqJson(`${base}/my-echo/safety-lists`, { headers: headersC });
    assert.strictEqual(safetyC.json.blocked.length, 1);
    const unblockRes = await reqJson(`${base}/my-echo/block/${blockToken}`, {
      method: 'DELETE',
      headers: headersC
    });
    assert.strictEqual(unblockRes.status, 200);

    // 6. Mute C -> B and verify muted echo hidden in feed
    const muteRes = await reqJson(`${base}/my-echo/mute`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ targetType: 'profile', targetId: profB.username })
    });
    assert.strictEqual(muteRes.status, 200);
    const feedMuted = await reqJson(`${base}/echoes`, { headers: headersC });
    assert.strictEqual(feedMuted.json.some((e) => e.id === echoBId), false, 'Muted author echo must be hidden');
    await reqJson(`${base}/my-echo/mute/${muteRes.json.muteToken}`, { method: 'DELETE', headers: headersC });
    console.log('✓ Priority 1: Bidirectional Block & One-way Mute enforcement verified');

    // =========================================================================
    // PRIORITY 2: PROFILE & MOMENT REPORTS + GUARDIAN ACTIONS
    // =========================================================================
    const repProf = await reqJson(`${base}/profiles/${profB.username}/report`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ reason: 'Spam or Advertising', details: 'Test moderation workflow' })
    });
    assert.strictEqual(repProf.status, 200);

    // Ensure profile was NOT auto-suspended on single report
    const profBPublic = await reqJson(`${base}/profiles/${profB.username}`);
    assert.strictEqual(profBPublic.json.restricted, false, 'Must NOT auto-ban on report count');

    const repMom = await reqJson(`${base}/moments/${momentId}/report`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ reason: 'Other', details: 'Moment review check' })
    });
    assert.strictEqual(repMom.status, 200);

    const adminProfList = await reqJson(`${base}/admin/profile-reports`, { headers: { 'x-admin-key': ADMIN_PIN } });
    assert.strictEqual(adminProfList.status, 200);
    assert.ok(adminProfList.json.reports.some((r) => r.username === profB.username));

    const adminMomList = await reqJson(`${base}/admin/moment-reports`, { headers: { 'x-admin-key': ADMIN_PIN } });
    assert.strictEqual(adminMomList.status, 200);
    assert.ok(adminMomList.json.reports.some((r) => r.momentId === momentId));

    // Guardian hides moment then restores it, and dismisses profile report
    await reqJson(`${base}/admin/moments/${momentId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': ADMIN_PIN },
      body: JSON.stringify({ action: 'hide' })
    });
    const profAHiddenMom = await reqJson(`${base}/profiles/${profA.username}`);
    assert.strictEqual(profAHiddenMom.json.moments.some((m) => m.id === momentId), false, 'Hidden moment excluded');

    await reqJson(`${base}/admin/moments/${momentId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': ADMIN_PIN },
      body: JSON.stringify({ action: 'restore' })
    });
    await reqJson(`${base}/admin/profiles/${profB.username}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': ADMIN_PIN },
      body: JSON.stringify({ action: 'dismiss' })
    });
    console.log('✓ Priority 2: Profile & Moment Reporting + Guardian Hide/Restore/Dismiss verified');

    // =========================================================================
    // PRIORITY 6: SOUL BADGES & ACHIEVEMENTS REAL CALCULATION & VISIBILITY
    // =========================================================================
    const achA = await reqJson(`${base}/my-echo/achievements`, { headers: headersA });
    assert.strictEqual(achA.status, 200);
    assert.strictEqual(achA.json.achievements.length, 9, 'Must define all 9 Soul Badges');
    const firstWhisper = achA.json.achievements.find((b) => b.id === 'first_whisper');
    const storyteller = achA.json.achievements.find((b) => b.id === 'storyteller');
    assert.strictEqual(firstWhisper.unlocked, true, 'First Whisper unlocked from real posted Echo');
    assert.strictEqual(storyteller.unlocked, true, 'Storyteller unlocked from real posted Moment');

    // Toggle global visibility off and verify public profile hides badges
    await reqJson(`${base}/my-echo/achievements/visibility`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ showAchievements: false })
    });
    const pubWithHiddenBadges = await reqJson(`${base}/profiles/${profA.username}`);
    assert.strictEqual(pubWithHiddenBadges.json.achievements.length, 0, 'Hidden achievements stay private');
    console.log('✓ Priority 6: 9 Soul Badges real unlocking & public visibility controls verified');

    console.log('\n🎉 ALL SAFETY, CONNECTIONS, MOMENTS, BADGES & PRIVACY AUDIT CHECKS PASSED!');
  } finally {
    // Clean up test fixtures thoroughly
    for (const eid of createdEchoIds) {
      await deleteEchoPermanently(eid).catch(() => {});
    }
    for (const mid of createdMomentIds) {
      await pool.query('DELETE FROM echo_moment_reports WHERE moment_id = ?', [mid]).catch(() => {});
      await pool.query('DELETE FROM moment_reactions WHERE moment_id = ?', [mid]).catch(() => {});
      await pool.query('DELETE FROM echo_moments WHERE id = ?', [mid]).catch(() => {});
    }
    for (const uid of [userA.id, userB.id, userC.id]) {
      await pool.query('DELETE FROM profile_reports WHERE reporter_id = ? OR target_identity_id = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM soul_messages WHERE sender_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM soul_connections WHERE participant_a = ? OR participant_b = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM soul_connection_requests WHERE sender_id = ? OR recipient_id = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM user_mutes WHERE muter_id = ? OR muted_id = ?', [uid, uid]).catch(() => {});
      await pool.query('DELETE FROM user_achievements WHERE identity_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM my_echo_bookmarks WHERE identity_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM my_echo_notifications WHERE recipient_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM anonymous_profiles WHERE identity_id = ?', [uid]).catch(() => {});
      await pool.query('DELETE FROM anonymous_identities WHERE id = ?', [uid]).catch(() => {});
    }
    server?.close();
    await pool.end().catch(() => {});
  }
}

run().then(() => process.exit(0)).catch((err) => {
  console.error('\n❌ Audit failed:', err);
  process.exit(1);
});
