import assert from 'node:assert';
import {
  initDatabase,
  pool,
  registerOrVerifyIdentity,
  createEcho,
  addComment,
  incrementLike,
  addMyEchoBookmark,
  deleteEchoPermanently
} from '../server/db.js';
import app from '../server/index.js';

const TEST_PORT = 3099;

async function run() {
  console.log('🧪 Starting Complete My Echo Social Profile Verification Suite...\n');
  await initDatabase();

  const server = await new Promise((resolve) => {
    const s = app.listen(TEST_PORT, () => resolve(s));
  });

  const base = `http://localhost:${TEST_PORT}/api`;
  const userA = { id: `prof_a_${Date.now()}`, secret: 'a'.repeat(48) };
  const userB = { id: `prof_b_${Date.now()}`, secret: 'b'.repeat(48) };
  let testEchoId = null;

  try {
    // 1. Register both identities
    await registerOrVerifyIdentity(userA.id, userA.secret);
    await registerOrVerifyIdentity(userB.id, userB.secret);
    console.log('✓ 1. Registered two anonymous identities');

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

    // 2. Fetch auto-provisioned profile
    const profRes = await fetch(`${base}/my-echo/profile`, { headers: headersA });
    assert.strictEqual(profRes.status, 200);
    const profJson = await profRes.json();
    assert.strictEqual(profJson.success, true);
    assert.ok(profJson.profile.displayName, 'Poetic displayName must be auto-assigned');
    assert.ok(profJson.profile.username, 'Unique username must be auto-assigned');
    assert.strictEqual(profJson.profile.identity_id, undefined, 'Must not leak internal identity_id field');
    assert.strictEqual(profJson.profile.secret_hash, undefined, 'Must not leak secret_hash');
    console.log('✓ 2. Auto-provisioned poetic profile:', profJson.profile.displayName, '@' + profJson.profile.username);

    // 3. Username availability checks (reserved, invalid, available)
    const reservedCheck = await fetch(`${base}/my-echo/username-check?username=admin`, { headers: headersA }).then(r => r.json());
    assert.strictEqual(reservedCheck.available, false, 'Reserved username "admin" must be rejected');

    const customHandle = `soul_${Date.now().toString().slice(-6)}`;
    const availCheck = await fetch(`${base}/my-echo/username-check?username=${customHandle}`, { headers: headersA }).then(r => r.json());
    assert.strictEqual(availCheck.available, true, 'Custom valid username should be available');
    console.log('✓ 3. Username validation & reserved word protection verified');

    // 4. Edit Profile, Avatar Studio & Sanitization
    const patchRes = await fetch(`${base}/my-echo/profile`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({
        displayName: 'Midnight <script>alert(1)</script> Wanderer',
        username: customHandle,
        bio: 'Some words are too heavy to carry alone.',
        quote: 'Quiet rain heals loud thoughts.',
        mood: 'Nostalgic',
        avatarTheme: 'aurora',
        avatarPattern: 'crescent',
        avatarAccent: '#B58445'
      })
    });
    assert.strictEqual(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.strictEqual(patchJson.profile.username, customHandle);
    assert.strictEqual(patchJson.profile.displayName.includes('<script>'), false, 'HTML tags must be sanitized');
    assert.strictEqual(patchJson.profile.avatarTheme, 'aurora');
    assert.strictEqual(patchJson.profile.avatarPattern, 'crescent');
    console.log('✓ 4. Profile customization & input sanitization verified');

    // 5. Duplicate username conflict (User B tries to claim User A handle)
    const dupRes = await fetch(`${base}/my-echo/profile`, {
      method: 'PATCH',
      headers: headersB,
      body: JSON.stringify({ username: customHandle })
    });
    assert.strictEqual(dupRes.status, 409, 'Duplicate username must return 409 Conflict');
    console.log('✓ 5. Duplicate username conflict prevented (HTTP 409)');

    // 6. Real Activity -> Echoes, Bookmarks, Comments, Likes, Connections
    testEchoId = `ECHO-PROF-${Date.now()}`;
    await createEcho({
      id: testEchoId,
      name: 'To: The Moon',
      category: 'midnight-thoughts',
      message: 'Tonight the sky felt unusually close.',
      themeId: 'midnight-sorrow',
      authorId: userA.id
    });
    await incrementLike(testEchoId);
    await addComment(testEchoId, 'I see the same moon tonight.', userB.id);
    // User A also has a private bookmark that must NEVER leak in public profile
    await addMyEchoBookmark(userA.id, testEchoId);

    const updatedProf = await fetch(`${base}/my-echo/profile`, { headers: headersA }).then(r => r.json());
    assert.strictEqual(updatedProf.stats.echoes, 1);
    assert.strictEqual(updatedProf.stats.connections >= 2, true, 'Connections must reflect real likes + replies');
    assert.strictEqual(updatedProf.journey.topCategory.id, 'midnight-thoughts');
    assert.strictEqual(updatedProf.journey.echoesThisMonth, 1);
    console.log('✓ 6. Real Echoes, Connections & Emotional Journey stats verified');

    // 7. Echo Moments (24h Create, Public vs Private visibility, Owner-only Delete 403)
    const pubMomentRes = await fetch(`${base}/my-echo/moments`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        momentType: "Today's Mood",
        text: 'Listening to midnight rain.',
        gradientId: 'ocean',
        moodIcon: '🌧️',
        animationStyle: 'rain',
        isPublic: true
      })
    }).then(r => r.json());
    assert.strictEqual(pubMomentRes.success, true);

    const privMomentRes = await fetch(`${base}/my-echo/moments`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        momentType: 'A Whisper',
        text: 'Private secret moment.',
        gradientId: 'ember',
        moodIcon: '🕯️',
        isPublic: false
      })
    }).then(r => r.json());
    assert.strictEqual(privMomentRes.success, true);

    // User B tries to delete User A's moment -> 403 Forbidden
    const forbidMomentDel = await fetch(`${base}/my-echo/moments/${pubMomentRes.moment.id}`, {
      method: 'DELETE',
      headers: headersB
    });
    assert.strictEqual(forbidMomentDel.status, 403, 'Non-owner deleting Echo Moment must return 403 Forbidden');
    console.log('✓ 7. Echo Moments creation & strict 403 owner-only deletion verified');

    // 8. Public Profile Sharing Endpoint (/api/profiles/@username)
    const publicRes = await fetch(`${base}/profiles/@${customHandle}`).then(r => r.json());
    assert.strictEqual(publicRes.found, true);
    assert.strictEqual(publicRes.restricted, false);
    assert.strictEqual(publicRes.echoes.length, 1);
    assert.strictEqual(publicRes.bookmarks, undefined, 'Bookmarks must NEVER be exposed on public profile');
    assert.strictEqual(publicRes.profile.identityId, undefined, 'Internal identityId must NEVER appear');
    assert.strictEqual(publicRes.moments.length, 1, 'Only public Echo Moment should appear publicly');
    assert.strictEqual(publicRes.moments[0].id, pubMomentRes.moment.id);
    console.log('✓ 8. Public profile sharing verified (zero private leaks, private moments hidden)');

    // 9. Privacy Enforcement: Private Profile & Sharing Disabled
    await fetch(`${base}/my-echo/profile`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ isPublic: false })
    });
    const privateView = await fetch(`${base}/profiles/${customHandle}`).then(r => r.json());
    assert.strictEqual(privateView.restricted, true);
    assert.strictEqual(privateView.reason, 'private_profile');
    assert.strictEqual(privateView.echoes, undefined, 'Private profile must not expose Echoes');

    await fetch(`${base}/my-echo/profile`, {
      method: 'PATCH',
      headers: headersA,
      body: JSON.stringify({ isPublic: true, allowSharing: false })
    });
    const disabledShareView = await fetch(`${base}/profiles/${customHandle}`).then(r => r.json());
    assert.strictEqual(disabledShareView.restricted, true);
    assert.strictEqual(disabledShareView.reason, 'sharing_disabled');
    console.log('✓ 9. Privacy enforcement verified (Private mode & Sharing Disabled)');

    // 10. Secure Recovery Secret Regeneration
    const regenRes = await fetch(`${base}/my-echo/identity/regenerate`, {
      method: 'POST',
      headers: headersA
    }).then(r => r.json());
    assert.strictEqual(regenRes.success, true);
    assert.notStrictEqual(regenRes.identitySecret, userA.secret, 'New secret must differ from old secret');

    // Old secret must now be rejected with 401
    const oldAttempt = await fetch(`${base}/my-echo/profile`, { headers: headersA });
    assert.strictEqual(oldAttempt.status, 401, 'Old secret must be invalidated after regeneration');

    // New secret must work
    const newHeadersA = { ...headersA, 'x-echo-identity-secret': regenRes.identitySecret };
    const newAttempt = await fetch(`${base}/my-echo/profile`, { headers: newHeadersA });
    assert.strictEqual(newAttempt.status, 200, 'New secret must authenticate seamlessly');
    console.log('✓ 10. Recovery key rotation verified (old secret invalidated, new secret active)');

    console.log('\n🎉 ALL MY ECHO SOCIAL PROFILE TESTS PASSED SUCCESSFULLY!\n');
  } finally {
    // Cleanup test data
    if (testEchoId) await deleteEchoPermanently(testEchoId).catch(() => {});
    await pool.query('DELETE FROM echo_moments WHERE identity_id IN (?, ?)', [userA.id, userB.id]).catch(() => {});
    await pool.query('DELETE FROM bookmarks WHERE identity_id IN (?, ?)', [userA.id, userB.id]).catch(() => {});
    await pool.query('DELETE FROM anonymous_profiles WHERE identity_id IN (?, ?)', [userA.id, userB.id]).catch(() => {});
    await pool.query('DELETE FROM anonymous_identities WHERE id IN (?, ?)', [userA.id, userB.id]).catch(() => {});
    await new Promise(resolve => server.close(resolve));
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Verification failed:', err);
    process.exit(1);
  });
