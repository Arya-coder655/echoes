import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import crypto from 'node:crypto';

dotenv.config();

export const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'echoes_of_the_heart',
  waitForConnections: true,
  connectionLimit: 10,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  queueLimit: 0,
  charset: 'utf8mb4',
  ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
};

export const pool = mysql.createPool(dbConfig);

// Resilient retry on transient TiDB Serverless socket resets for read queries
const rawPoolQuery = pool.query.bind(pool);
pool.query = async (...args) => {
  try {
    return await rawPoolQuery(...args);
  } catch (err) {
    const sql = args[0];
    if (
      (err?.code === 'ECONNRESET' || err?.code === 'PROTOCOL_CONNECTION_LOST' || err?.code === 'ETIMEDOUT') &&
      typeof sql === 'string' &&
      /^\s*SELECT\b/i.test(sql)
    ) {
      return await rawPoolQuery(...args);
    }
    throw err;
  }
};

let _initPromise = null;

/**
 * Initialize MySQL Database & Tables (deduplicated across concurrent callers)
 */
export async function initDatabase() {
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    try {
      // 1. Connect without selecting database to ensure database schema exists
      const initConn = await mysql.createConnection({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        connectTimeout: 20000,
        ssl: dbConfig.ssl
      });

    await initConn.query(`
      CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\`
      CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    `);
    await initConn.end();

    // 2. Create Echoes (Whispers) Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS echoes (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(255) DEFAULT 'To: The Universe (Anonymous)',
        category VARCHAR(64) NOT NULL,
        message TEXT NOT NULL,
        image LONGTEXT,
        likes INT DEFAULT 0,
        shares INT DEFAULT 0,
        themeId VARCHAR(64) DEFAULT 'amber-nostalgia',
        timestamp BIGINT NOT NULL,
        reported TINYINT(1) DEFAULT 0,
        report_count INT DEFAULT 0,
        INDEX idx_category (category),
        INDEX idx_timestamp (timestamp)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 4. Create Comments Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS comments (
        id VARCHAR(64) PRIMARY KEY,
        echo_id VARCHAR(64) NOT NULL,
        text TEXT NOT NULL,
        timestamp BIGINT NOT NULL,
        INDEX idx_echo_id (echo_id),
        FOREIGN KEY (echo_id) REFERENCES echoes(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 5. Create Reports Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reports (
        id VARCHAR(64) PRIMARY KEY,
        echo_id VARCHAR(64) NOT NULL,
        reason VARCHAR(255) NOT NULL,
        details TEXT,
        timestamp BIGINT NOT NULL,
        INDEX idx_report_echo_id (echo_id),
        FOREIGN KEY (echo_id) REFERENCES echoes(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 6. Create Admin Activity Logs Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS admin_logs (
        id VARCHAR(64) PRIMARY KEY,
        action VARCHAR(64) NOT NULL,
        target_id VARCHAR(64) NOT NULL,
        details TEXT,
        timestamp BIGINT NOT NULL,
        INDEX idx_log_timestamp (timestamp)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 7. Create Active Sessions (Presence) Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS active_sessions (
        session_id VARCHAR(64) PRIMARY KEY,
        created_at BIGINT NOT NULL DEFAULT 0,
        last_seen BIGINT NOT NULL,
        INDEX idx_last_seen (last_seen)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 8. Create Anonymous Identities Table (My Echo)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS anonymous_identities (
        id VARCHAR(64) PRIMARY KEY,
        secret_hash VARCHAR(128) NOT NULL,
        salt VARCHAR(32) NOT NULL,
        created_at BIGINT NOT NULL,
        last_seen BIGINT NOT NULL,
        INDEX idx_identities_last_seen (last_seen)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 9. Schema migrations for echoes and comments tables (author_id & parent_id)
    try {
      const [echoCols] = await pool.query('DESCRIBE echoes');
      if (!echoCols.some(c => c.Field === 'author_id')) {
        await pool.query('ALTER TABLE echoes ADD COLUMN author_id VARCHAR(64) DEFAULT NULL');
        await pool.query('ALTER TABLE echoes ADD INDEX idx_echoes_author (author_id)');
      }
    } catch (migrErr) {
      console.warn('Echoes author_id migration notice:', migrErr.message);
    }

    try {
      const [commCols] = await pool.query('DESCRIBE comments');
      const existingCols = new Set(commCols.map(c => c.Field));
      if (!existingCols.has('author_id')) {
        await pool.query('ALTER TABLE comments ADD COLUMN author_id VARCHAR(64) DEFAULT NULL');
        await pool.query('ALTER TABLE comments ADD INDEX idx_comments_author (author_id)');
      }
      if (!existingCols.has('parent_id')) {
        await pool.query('ALTER TABLE comments ADD COLUMN parent_id VARCHAR(64) DEFAULT NULL');
        await pool.query('ALTER TABLE comments ADD INDEX idx_comments_parent (parent_id)');
      }
      if (!existingCols.has('gif_url')) {
        await pool.query('ALTER TABLE comments ADD COLUMN gif_url TEXT DEFAULT NULL');
      }
      if (!existingCols.has('is_reported')) {
        await pool.query('ALTER TABLE comments ADD COLUMN is_reported TINYINT(1) DEFAULT 0');
      }
      if (!existingCols.has('report_count')) {
        await pool.query('ALTER TABLE comments ADD COLUMN report_count INT DEFAULT 0');
      }
      if (!existingCols.has('is_hidden')) {
        await pool.query('ALTER TABLE comments ADD COLUMN is_hidden TINYINT(1) DEFAULT 0');
      }
      if (!existingCols.has('is_warmth')) {
        await pool.query('ALTER TABLE comments ADD COLUMN is_warmth TINYINT(1) DEFAULT 0');
      }
      if (!existingCols.has('is_deleted')) {
        await pool.query('ALTER TABLE comments ADD COLUMN is_deleted TINYINT(1) DEFAULT 0');
      }
      if (!existingCols.has('client_request_id')) {
        await pool.query('ALTER TABLE comments ADD COLUMN client_request_id VARCHAR(96) DEFAULT NULL');
      }
      const [commIdxRows] = await pool.query('SHOW INDEX FROM comments');
      const hasReqUnique = Array.isArray(commIdxRows) && commIdxRows.some((i) => i.Key_name === 'uq_comments_echo_req');
      if (!hasReqUnique) {
        await pool.query('ALTER TABLE comments ADD UNIQUE INDEX uq_comments_echo_req (echo_id, client_request_id)');
      }
    } catch (migrErr) {
      console.warn('Comments columns migration notice:', migrErr.message);
    }

    // 10. Create Comment Reactions and Reports Tables (Candle feature completely removed)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS comment_reactions (
        id VARCHAR(64) PRIMARY KEY,
        comment_id VARCHAR(64) NOT NULL,
        identity_id VARCHAR(64) NOT NULL,
        reaction_type VARCHAR(32) NOT NULL,
        created_at BIGINT NOT NULL,
        UNIQUE KEY uq_comment_identity (comment_id, identity_id),
        INDEX idx_comm_rx_comment (comment_id),
        INDEX idx_comm_rx_identity (identity_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS comment_reports (
        id VARCHAR(64) PRIMARY KEY,
        comment_id VARCHAR(64) NOT NULL,
        echo_id VARCHAR(64) NOT NULL,
        reporter_id VARCHAR(64) DEFAULT NULL,
        reason VARCHAR(255) NOT NULL,
        details TEXT,
        created_at BIGINT NOT NULL,
        INDEX idx_cr_comment (comment_id),
        INDEX idx_cr_echo (echo_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 10. Create Bookmarks Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS bookmarks (
        id VARCHAR(64) PRIMARY KEY,
        identity_id VARCHAR(64) NOT NULL,
        echo_id VARCHAR(64) NOT NULL,
        created_at BIGINT NOT NULL,
        UNIQUE KEY uq_identity_echo (identity_id, echo_id),
        INDEX idx_bookmarks_identity (identity_id),
        INDEX idx_bookmarks_echo (echo_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11. Create Notifications Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id VARCHAR(64) PRIMARY KEY,
        recipient_id VARCHAR(64) NOT NULL,
        actor_id VARCHAR(64) DEFAULT NULL,
        type VARCHAR(32) NOT NULL,
        echo_id VARCHAR(64) NOT NULL,
        comment_id VARCHAR(64) DEFAULT NULL,
        snippet TEXT,
        is_read TINYINT(1) DEFAULT 0,
        created_at BIGINT NOT NULL,
        INDEX idx_notif_recipient (recipient_id, is_read),
        INDEX idx_notif_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11b. Create Anonymous Social Profiles Table (My Echo Profile)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS anonymous_profiles (
        identity_id VARCHAR(64) PRIMARY KEY,
        display_name VARCHAR(48) NOT NULL,
        username VARCHAR(32) NOT NULL,
        bio VARCHAR(180) DEFAULT '',
        quote VARCHAR(160) DEFAULT '',
        mood VARCHAR(32) DEFAULT 'Reflective',
        avatar_theme VARCHAR(32) DEFAULT 'midnight',
        avatar_pattern VARCHAR(32) DEFAULT 'orb',
        avatar_accent VARCHAR(32) DEFAULT '#FF704F',
        is_public TINYINT(1) DEFAULT 1,
        allow_sharing TINYINT(1) DEFAULT 1,
        allow_moments TINYINT(1) DEFAULT 1,
        username_changes_count INT DEFAULT 0,
        last_username_change_at BIGINT DEFAULT 0,
        updated_at BIGINT NOT NULL,
        created_at BIGINT NOT NULL,
        UNIQUE KEY uq_profile_username (username),
        INDEX idx_profile_public (is_public, allow_sharing)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11c. Create Echo Moments Table (24-hour temporary anonymous emotional bubbles)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS echo_moments (
        id VARCHAR(64) PRIMARY KEY,
        identity_id VARCHAR(64) NOT NULL,
        moment_type VARCHAR(36) NOT NULL,
        text VARCHAR(280) NOT NULL,
        gradient_id VARCHAR(32) NOT NULL DEFAULT 'midnight',
        mood_icon VARCHAR(16) NOT NULL DEFAULT '🌙',
        animation_style VARCHAR(32) NOT NULL DEFAULT 'float',
        is_public TINYINT(1) DEFAULT 1,
        is_reported TINYINT(1) DEFAULT 0,
        report_count INT DEFAULT 0,
        is_hidden TINYINT(1) DEFAULT 0,
        created_at BIGINT NOT NULL,
        expires_at BIGINT NOT NULL,
        INDEX idx_moment_identity (identity_id, expires_at),
        INDEX idx_moment_expires (expires_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Safe column extensions for anonymous_profiles & echo_moments
    try {
      const [profCols] = await pool.query('DESCRIBE anonymous_profiles');
      const existingProfCols = new Set(profCols.map(c => c.Field));
      if (!existingProfCols.has('is_suspended')) {
        await pool.query('ALTER TABLE anonymous_profiles ADD COLUMN is_suspended TINYINT(1) DEFAULT 0');
      }
      if (!existingProfCols.has('is_reported')) {
        await pool.query('ALTER TABLE anonymous_profiles ADD COLUMN is_reported TINYINT(1) DEFAULT 0');
      }
      if (!existingProfCols.has('report_count')) {
        await pool.query('ALTER TABLE anonymous_profiles ADD COLUMN report_count INT DEFAULT 0');
      }
      if (!existingProfCols.has('show_achievements')) {
        await pool.query('ALTER TABLE anonymous_profiles ADD COLUMN show_achievements TINYINT(1) DEFAULT 1');
      }
      if (!existingProfCols.has('preferred_language')) {
        await pool.query('ALTER TABLE anonymous_profiles ADD COLUMN preferred_language VARCHAR(16) DEFAULT NULL');
      }

      const [momentCols] = await pool.query('DESCRIBE echo_moments');
      const existingMomentCols = new Set(momentCols.map(c => c.Field));
      if (!existingMomentCols.has('is_reported')) {
        await pool.query('ALTER TABLE echo_moments ADD COLUMN is_reported TINYINT(1) DEFAULT 0');
      }
      if (!existingMomentCols.has('report_count')) {
        await pool.query('ALTER TABLE echo_moments ADD COLUMN report_count INT DEFAULT 0');
      }
      if (!existingMomentCols.has('is_hidden')) {
        await pool.query('ALTER TABLE echo_moments ADD COLUMN is_hidden TINYINT(1) DEFAULT 0');
      }
    } catch (migrErr) {
      console.warn('Profile/Moment columns migration notice:', migrErr.message);
    }

    // 11d. Block & Mute Tables (Priority 1)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_blocks (
        id VARCHAR(64) PRIMARY KEY,
        blocker_id VARCHAR(64) NOT NULL,
        blocked_id VARCHAR(64) NOT NULL,
        created_at BIGINT NOT NULL,
        UNIQUE KEY uq_user_block (blocker_id, blocked_id),
        INDEX idx_blocker (blocker_id),
        INDEX idx_blocked (blocked_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_mutes (
        id VARCHAR(64) PRIMARY KEY,
        muter_id VARCHAR(64) NOT NULL,
        muted_id VARCHAR(64) NOT NULL,
        created_at BIGINT NOT NULL,
        UNIQUE KEY uq_user_mute (muter_id, muted_id),
        INDEX idx_muter (muter_id),
        INDEX idx_muted (muted_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11e. Profile & Echo Moment Reports (Priority 2)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS profile_reports (
        id VARCHAR(64) PRIMARY KEY,
        target_identity_id VARCHAR(64) NOT NULL,
        target_username VARCHAR(32) NOT NULL,
        reporter_id VARCHAR(64) DEFAULT NULL,
        reason VARCHAR(128) NOT NULL,
        details TEXT,
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        created_at BIGINT NOT NULL,
        INDEX idx_pr_target (target_identity_id),
        INDEX idx_pr_status (status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS echo_moment_reports (
        id VARCHAR(64) PRIMARY KEY,
        moment_id VARCHAR(64) NOT NULL,
        target_identity_id VARCHAR(64) DEFAULT NULL,
        reporter_id VARCHAR(64) DEFAULT NULL,
        reason VARCHAR(128) NOT NULL,
        details TEXT,
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        created_at BIGINT NOT NULL,
        INDEX idx_mr_moment (moment_id),
        INDEX idx_mr_status (status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11f. Soul Connections & Private Supportive Messaging (Priority 4)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS soul_connection_requests (
        id VARCHAR(64) PRIMARY KEY,
        sender_id VARCHAR(64) NOT NULL,
        recipient_id VARCHAR(64) NOT NULL,
        echo_id VARCHAR(64) NOT NULL,
        intro_message VARCHAR(280) DEFAULT '',
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        created_at BIGINT NOT NULL,
        updated_at BIGINT NOT NULL,
        INDEX idx_scr_recipient (recipient_id, status),
        INDEX idx_scr_sender (sender_id, status),
        INDEX idx_scr_pair (sender_id, recipient_id, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS soul_connections (
        token VARCHAR(64) PRIMARY KEY,
        participant_a VARCHAR(64) NOT NULL,
        participant_b VARCHAR(64) NOT NULL,
        origin_echo_id VARCHAR(64) NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'active',
        created_at BIGINT NOT NULL,
        updated_at BIGINT NOT NULL,
        INDEX idx_sc_a (participant_a, status),
        INDEX idx_sc_b (participant_b, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS soul_messages (
        id VARCHAR(64) PRIMARY KEY,
        connection_token VARCHAR(64) NOT NULL,
        sender_id VARCHAR(64) NOT NULL,
        text TEXT NOT NULL,
        is_deleted TINYINT(1) DEFAULT 0,
        created_at BIGINT NOT NULL,
        INDEX idx_sm_conn (connection_token, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11g. Echo Moment Emotional Reactions (Priority 5)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS moment_reactions (
        id VARCHAR(64) PRIMARY KEY,
        moment_id VARCHAR(64) NOT NULL,
        identity_id VARCHAR(64) NOT NULL,
        reaction_type VARCHAR(32) NOT NULL,
        created_at BIGINT NOT NULL,
        UNIQUE KEY uq_moment_identity (moment_id, identity_id),
        INDEX idx_mrx_moment (moment_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 11h. Soul Badges & Achievements (Priority 6)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_achievements (
        id VARCHAR(64) PRIMARY KEY,
        identity_id VARCHAR(64) NOT NULL,
        badge_id VARCHAR(48) NOT NULL,
        unlocked_at BIGINT NOT NULL,
        is_public TINYINT(1) DEFAULT 1,
        UNIQUE KEY uq_user_badge (identity_id, badge_id),
        INDEX idx_ua_identity (identity_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 12. Check if empty and seed initial sanctuary echoes
    const [rows] = await pool.query('SELECT COUNT(*) as count FROM echoes');
    if (rows[0].count === 0) {
      await seedInitialData();
    }

    console.log(`🐬 MySQL Connected! Database: \`${dbConfig.database}\` on port ${dbConfig.port}`);
    return true;
  } catch (err) {
    _initPromise = null;
    console.error('❌ MySQL Initialization Failed:', err.message);
    throw err;
  }
  })();
  return _initPromise;
}

/**
 * Seed initial sanctuary whispers into MySQL
 */
async function seedInitialData() {
  const INITIAL_SEED = [
    {
      id: "ECHO-10829",
      name: "To: The girl at the train station",
      category: "regret",
      message: "We shared an umbrella under the pouring rain for twenty minutes in November 2022. You smiled and said you loved winter coffee. The train arrived and I never asked for your name. Three years later, every autumn rain smells like that conversation.",
      image: "",
      likes: 84,
      shares: 19,
      themeId: "amber-nostalgia",
      timestamp: Date.now() - 1000 * 60 * 60 * 3,
      comments: [
        { id: "c1", text: "I felt a tear reading this. Don't hesitate next time.", time: Date.now() - 1000 * 60 * 45 },
        { id: "c2", text: "Maybe she remembers that rainy morning too.", time: Date.now() - 1000 * 60 * 20 }
      ]
    },
    {
      id: "ECHO-20491",
      name: "To: Dad",
      category: "last-words",
      message: "You called twice on Tuesday evening asking if I was free to talk. I said I was buried in work deadlines and would call you back on the weekend. The stroke took you on Thursday morning. I still look at your contact card every Sunday waiting for the phone to ring.",
      image: "",
      likes: 142,
      shares: 38,
      themeId: "midnight-sorrow",
      timestamp: Date.now() - 1000 * 60 * 60 * 18,
      comments: [
        { id: "c3", text: "He knows how deeply you loved him. Please be gentle with your heart.", time: Date.now() - 1000 * 60 * 60 * 5 },
        { id: "c4", text: "I'm calling my father right now because of this post. Thank you for the wake-up call.", time: Date.now() - 1000 * 60 * 60 * 2 }
      ]
    },
    {
      id: "ECHO-30914",
      name: "To: My childhood best friend",
      category: "unsent",
      message: "We swore we would grow old together and laugh about our teenage silly dreams. Ego and silence separated us over a stupid argument ten years ago. Today I saw you pushing a stroller in the park. You looked happy, and I hid behind a tree so I wouldn't disrupt your peace.",
      image: "",
      likes: 67,
      shares: 11,
      themeId: "violet-whisper",
      timestamp: Date.now() - 1000 * 60 * 60 * 36,
      comments: [
        { id: "c5", text: "Text them. Life is too short for decade-long ego.", time: Date.now() - 1000 * 60 * 60 * 12 }
      ]
    },
    {
      id: "ECHO-40182",
      name: "To: The one who got away",
      category: "themed",
      message: "Loving you was like holding warm sand—the harder I tried to hold on, the faster it slipped through my fingers. I don't hate you for leaving; I just hate that a piece of my soul left on that flight with you.",
      image: "",
      likes: 119,
      shares: 27,
      themeId: "crimson-regret",
      timestamp: Date.now() - 1000 * 60 * 60 * 60,
      comments: [
        { id: "c6", text: "Poetic and heartbreaking.", time: Date.now() - 1000 * 60 * 60 * 24 }
      ]
    },
    {
      id: "ECHO-50619",
      name: "To: My younger self at 16",
      category: "unsent",
      message: "Stop crying in the bathroom mirror. The kids in high school won't matter in five years. You are not broken, you are just growing in harsh soil. You will find people who cherish your weird laughter.",
      image: "",
      likes: 203,
      shares: 54,
      themeId: "emerald-peace",
      timestamp: Date.now() - 1000 * 60 * 60 * 80,
      comments: [
        { id: "c7", text: "I needed to hear this today. Thank you so much.", time: Date.now() - 1000 * 60 * 60 * 40 }
      ]
    },
    {
      id: "ECHO-60721",
      name: "To: Maya",
      category: "regret",
      message: "I let fear dictate my silence. When you told me you were moving across the country, I just said 'congratulations'. I should have held your hand and told you I wanted you to stay.",
      image: "",
      likes: 95,
      shares: 16,
      themeId: "rose-unspoken",
      timestamp: Date.now() - 1000 * 60 * 60 * 110,
      comments: []
    },
    {
      id: "ECHO-70231",
      name: "To: 3:00 AM Silence",
      category: "midnight-thoughts",
      message: "It's 3:14 AM and the whole city is asleep except my brain wondering what our lives would look like if we had just held on five minutes longer in that parking lot.",
      image: "",
      likes: 138,
      shares: 42,
      themeId: "midnight-sorrow",
      timestamp: Date.now() - 1000 * 60 * 60 * 14,
      comments: [
        { id: "c8", text: "The midnight silence has a way of making old memories roar.", time: Date.now() - 1000 * 60 * 60 * 6 }
      ]
    },
    {
      id: "ECHO-80512",
      name: "To: Anyone carrying heavy grief",
      category: "healing-corner",
      message: "Healing isn't linear. Some days you will feel completely at peace, and other days an old song will crack your chest open. Both days belong to your healing. Give yourself grace.",
      image: "",
      likes: 215,
      shares: 68,
      themeId: "emerald-peace",
      timestamp: Date.now() - 1000 * 60 * 60 * 22,
      comments: [
        { id: "c9", text: "Reading this was like an exhale I didn't know I was holding.", time: Date.now() - 1000 * 60 * 60 * 8 }
      ]
    },
    {
      id: "ECHO-90344",
      name: "To: My refrigerator at 2 AM",
      category: "random-chaos",
      message: "I opened the fridge looking for answers to my existential dread and left with shredded cheese eaten directly out of the bag in complete darkness. 10/10 coping mechanism.",
      image: "",
      likes: 182,
      shares: 51,
      themeId: "amber-nostalgia",
      timestamp: Date.now() - 1000 * 60 * 60 * 28,
      comments: [
        { id: "c10", text: "Shredded cheese is universally therapeutic.", time: Date.now() - 1000 * 60 * 60 * 10 }
      ]
    },
    {
      id: "ECHO-95120",
      name: "To: You, across the breakfast table",
      category: "love-notes",
      message: "Watching you laugh while you spill coffee on your favourite oversized sweater made me realize forever wouldn't be long enough with you. You make this heavy world feel feather-light.",
      image: "",
      likes: 247,
      shares: 79,
      themeId: "rose-unspoken",
      timestamp: Date.now() - 1000 * 60 * 60 * 50,
      comments: [
        { id: "c11", text: "Pure poetry. Tell them this in person!", time: Date.now() - 1000 * 60 * 60 * 15 }
      ]
    }
  ];

  for (const echo of INITIAL_SEED) {
    await pool.query(
      `INSERT INTO echoes (id, name, category, message, image, likes, shares, themeId, timestamp, reported, report_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
      [
        echo.id,
        echo.name,
        echo.category,
        echo.message,
        echo.image || '',
        echo.likes || 0,
        echo.shares || 0,
        echo.themeId,
        echo.timestamp
      ]
    );

    if (echo.comments && echo.comments.length > 0) {
      for (const comm of echo.comments) {
        await pool.query(
          `INSERT INTO comments (id, echo_id, text, timestamp) VALUES (?, ?, ?, ?)`,
          [comm.id, echo.id, comm.text, comm.time || Date.now()]
        );
      }
    }
  }
}

/**
 * Fetch all echoes from MySQL
 */
/**
 * Resolve per-author Soul Connection states for a viewer without exposing internal identity IDs.
 */
async function getViewerConnectionStateLookup(viewerIdentityId) {
  if (!viewerIdentityId) {
    return (authorId) => ({
      isOwnEcho: false,
      canConnect: Boolean(authorId),
      connectionStatus: authorId ? 'none' : 'unavailable',
      connectionRequestId: null,
      connectionToken: null
    });
  }

  const now = Date.now();
  const [{ blockedByMe, blockedMe }, [connRows], [reqRows]] = await Promise.all([
    getBlockAndMuteSets(viewerIdentityId),
    pool.query(
      `SELECT token, participant_a, participant_b, status, updated_at
       FROM soul_connections
       WHERE participant_a = ? OR participant_b = ?
       ORDER BY updated_at DESC`,
      [viewerIdentityId, viewerIdentityId]
    ).catch(() => [[]]),
    pool.query(
      `SELECT id, sender_id, recipient_id, status, updated_at
       FROM soul_connection_requests
       WHERE sender_id = ? OR recipient_id = ?
       ORDER BY updated_at DESC`,
      [viewerIdentityId, viewerIdentityId]
    ).catch(() => [[]])
  ]);

  const blockedSet = new Set([...blockedByMe, ...blockedMe]);
  const connByPartner = new Map();
  for (const c of connRows) {
    const partnerId = c.participant_a === viewerIdentityId ? c.participant_b : c.participant_a;
    if (!connByPartner.has(partnerId) || c.status === 'active') {
      connByPartner.set(partnerId, c);
    }
  }

  const pendingReqByPartner = new Map();
  const declinedPartners = new Set();
  for (const r of reqRows) {
    const partnerId = r.sender_id === viewerIdentityId ? r.recipient_id : r.sender_id;
    if (r.status === 'pending' && !pendingReqByPartner.has(partnerId)) {
      pendingReqByPartner.set(partnerId, r);
    } else if (
      r.status === 'declined' &&
      r.sender_id === viewerIdentityId &&
      Number(r.updated_at) > now - 24 * 60 * 60 * 1000
    ) {
      declinedPartners.add(partnerId);
    }
  }

  return (authorId) => {
    if (!authorId) {
      return {
        isOwnEcho: false,
        canConnect: false,
        connectionStatus: 'unavailable',
        connectionRequestId: null,
        connectionToken: null
      };
    }
    if (authorId === viewerIdentityId) {
      return {
        isOwnEcho: true,
        canConnect: false,
        connectionStatus: 'own',
        connectionRequestId: null,
        connectionToken: null
      };
    }
    if (blockedSet.has(authorId)) {
      return {
        isOwnEcho: false,
        canConnect: false,
        connectionStatus: 'unavailable',
        connectionRequestId: null,
        connectionToken: null
      };
    }

    const conn = connByPartner.get(authorId);
    if (conn) {
      if (conn.status === 'active') {
        return {
          isOwnEcho: false,
          canConnect: false,
          connectionStatus: 'connected',
          connectionRequestId: null,
          connectionToken: conn.token
        };
      }
      if (conn.status === 'disconnected') {
        return {
          isOwnEcho: false,
          canConnect: false,
          connectionStatus: 'unavailable',
          connectionRequestId: null,
          connectionToken: null
        };
      }
    }

    const req = pendingReqByPartner.get(authorId);
    if (req) {
      return {
        isOwnEcho: false,
        canConnect: false,
        connectionStatus: req.sender_id === viewerIdentityId ? 'pending_sent' : 'pending_received',
        connectionRequestId: req.id,
        connectionToken: null
      };
    }

    if (declinedPartners.has(authorId)) {
      return {
        isOwnEcho: false,
        canConnect: false,
        connectionStatus: 'unavailable',
        connectionRequestId: null,
        connectionToken: null
      };
    }

    return {
      isOwnEcho: false,
      canConnect: true,
      connectionStatus: 'none',
      connectionRequestId: null,
      connectionToken: null
    };
  };
}

export async function getAllEchoes({ category = 'all', search = '', sortBy = 'newest', includeReported = false, viewerIdentityId = null } = {}) {
  let sql = 'SELECT * FROM echoes';
  const conditions = [];
  const params = [];

  if (!includeReported) {
    conditions.push('reported = 0');
  }

  if (category && category !== 'all') {
    conditions.push('category = ?');
    params.push(category);
  }

  if (search && search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    conditions.push('(LOWER(message) LIKE ? OR LOWER(name) LIKE ? OR LOWER(id) LIKE ? OR LOWER(category) LIKE ?)');
    params.push(q, q, q, q);
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }

  switch (sortBy) {
    case 'most-felt':
      sql += ' ORDER BY likes DESC, timestamp DESC';
      break;
    case 'most-shared':
      sql += ' ORDER BY shares DESC, timestamp DESC';
      break;
    case 'newest':
    default:
      sql += ' ORDER BY timestamp DESC';
      break;
  }

  const [echoes] = await pool.query(sql, params);

  let hiddenAuthorsSet = new Set();
  if (viewerIdentityId && !includeReported) {
    const { blockedByMe, blockedMe, mutedByMe } = await getBlockAndMuteSets(viewerIdentityId);
    hiddenAuthorsSet = new Set([...blockedByMe, ...blockedMe, ...mutedByMe]);
  }

  // Filter out blocked/muted authors' echoes on feed
  const visibleEchoes = hiddenAuthorsSet.size > 0
    ? echoes.filter((row) => !row.author_id || !hiddenAuthorsSet.has(row.author_id))
    : echoes;

  // Fetch comments for all returned echoes (excluding hidden)
  const [allComments] = await pool.query(`
    SELECT 
      c.id, c.echo_id, c.text, c.timestamp as time, c.parent_id as parentId,
      c.gif_url as gifUrl, c.is_warmth as isWarmth,
      c.author_id as authorId, COALESCE(c.is_deleted, 0) as isDeleted
    FROM comments c
    WHERE c.is_hidden = 0
    ORDER BY c.timestamp ASC
  `);

  // Fetch reactions breakdown for all comments
  const [reactionsRows] = await pool.query(`
    SELECT comment_id, reaction_type, COUNT(*) as count
    FROM comment_reactions
    GROUP BY comment_id, reaction_type
  `).catch(() => [[]]);

  const reactionMap = {};
  for (const r of reactionsRows) {
    if (!reactionMap[r.comment_id]) reactionMap[r.comment_id] = { total: 0, breakdown: {} };
    reactionMap[r.comment_id].breakdown[r.reaction_type] = Number(r.count);
    reactionMap[r.comment_id].total += Number(r.count);
  }

  let commentBlockedSet = new Set();
  if (viewerIdentityId) {
    const { blockedByMe, blockedMe } = await getBlockAndMuteSets(viewerIdentityId);
    commentBlockedSet = new Set([...blockedByMe, ...blockedMe]);
  }

  const commentsMap = {};
  for (const c of allComments) {
    if (c.authorId && commentBlockedSet.has(c.authorId)) continue;
    if (!commentsMap[c.echo_id]) commentsMap[c.echo_id] = [];
    const rx = reactionMap[c.id] || { total: 0, breakdown: {} };
    commentsMap[c.echo_id].push({
      id: c.id,
      echo_id: c.echo_id,
      text: c.text,
      time: Number(c.time),
      parentId: c.parentId || null,
      gifUrl: c.gifUrl || null,
      isWarmth: Boolean(c.isWarmth),
      isDeleted: Boolean(c.isDeleted),
      reactionsCount: rx.total,
      reactionBreakdown: rx.breakdown,
      userReaction: null,
      canBlockOrMute: Boolean(c.authorId && !c.isDeleted && (!viewerIdentityId || c.authorId !== viewerIdentityId))
    });
  }

  const resolveConnState = await getViewerConnectionStateLookup(viewerIdentityId);

  return visibleEchoes.map((row) => {
    const connMeta = resolveConnState(row.author_id);
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      message: row.message,
      image: row.image || '',
      likes: row.likes || 0,
      shares: row.shares || 0,
      themeId: row.themeId,
      timestamp: Number(row.timestamp),
      reported: Boolean(row.reported),
      reportCount: row.report_count || 0,
      ...connMeta,
      comments: commentsMap[row.id] || []
    };
  });
}

/**
 * Get single echo by ID
 */
export async function getEchoById(id, viewerIdentityId = null) {
  const [rows] = await pool.query('SELECT * FROM echoes WHERE id = ?', [id]);
  if (!rows || rows.length === 0) return null;
  const row = rows[0];

  const [comments] = await pool.query(`
    SELECT 
      c.id, c.echo_id, c.text, c.timestamp as time, c.parent_id as parentId,
      c.gif_url as gifUrl, c.is_warmth as isWarmth,
      c.author_id as authorId, COALESCE(c.is_deleted, 0) as isDeleted
    FROM comments c
    WHERE c.echo_id = ? AND c.is_hidden = 0
    ORDER BY c.timestamp ASC
  `, [id]);

  const commentIds = (comments || []).map(c => c.id);
  let reactionMap = {};
  if (commentIds.length > 0) {
    const [reactionsRows] = await pool.query(`
      SELECT comment_id, reaction_type, COUNT(*) as count
      FROM comment_reactions
      WHERE comment_id IN (?)
      GROUP BY comment_id, reaction_type
    `, [commentIds]).catch(() => [[]]);

    for (const r of reactionsRows) {
      if (!reactionMap[r.comment_id]) reactionMap[r.comment_id] = { total: 0, breakdown: {} };
      reactionMap[r.comment_id].breakdown[r.reaction_type] = Number(r.count);
      reactionMap[r.comment_id].total += Number(r.count);
    }
  }

  const enrichedComments = (comments || []).map(c => {
    const rx = reactionMap[c.id] || { total: 0, breakdown: {} };
    return {
      id: c.id,
      echo_id: c.echo_id,
      text: c.text,
      time: Number(c.time),
      parentId: c.parentId || null,
      gifUrl: c.gifUrl || null,
      isWarmth: Boolean(c.isWarmth),
      isDeleted: Boolean(c.isDeleted),
      reactionsCount: rx.total,
      reactionBreakdown: rx.breakdown,
      userReaction: null
    };
  });

  const resolveConnState = await getViewerConnectionStateLookup(viewerIdentityId);
  const connMeta = resolveConnState(row.author_id);

  return {
    id: row.id,
    name: row.name,
    category: row.category,
    message: row.message,
    image: row.image || '',
    likes: row.likes || 0,
    shares: row.shares || 0,
    themeId: row.themeId,
    timestamp: Number(row.timestamp),
    reported: Boolean(row.reported),
    reportCount: row.report_count || 0,
    ...connMeta,
    comments: enrichedComments
  };
}

/**
 * Create a new whisper / echo
 */
export async function createEcho(echo) {
  await pool.query(
    `INSERT INTO echoes (id, name, category, message, image, likes, shares, themeId, timestamp, reported, report_count, author_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
    [
      echo.id,
      echo.name || 'To: The Universe (Anonymous)',
      echo.category,
      echo.message,
      echo.image || '',
      echo.likes ?? 1,
      echo.shares ?? 0,
      echo.themeId || 'amber-nostalgia',
      echo.timestamp || Date.now(),
      echo.authorId || null
    ]
  );

  return await getEchoById(echo.id);
}

/**
 * Increment like (felt)
 */
export async function incrementLike(id) {
  await pool.query('UPDATE echoes SET likes = likes + 1 WHERE id = ?', [id]);
  const [rows] = await pool.query('SELECT likes FROM echoes WHERE id = ?', [id]);
  return rows[0] ? rows[0].likes : 0;
}

/**
 * Decrement like
 */
export async function decrementLike(id) {
  await pool.query('UPDATE echoes SET likes = GREATEST(0, likes - 1) WHERE id = ?', [id]);
  const [rows] = await pool.query('SELECT likes FROM echoes WHERE id = ?', [id]);
  return rows[0] ? rows[0].likes : 0;
}

/**
 * Increment share
 */
export async function incrementShare(id) {
  await pool.query('UPDATE echoes SET shares = shares + 1 WHERE id = ?', [id]);
  const [rows] = await pool.query('SELECT shares FROM echoes WHERE id = ?', [id]);
  return rows[0] ? rows[0].shares : 0;
}

function formatInsertedCommentRow(row) {
  return {
    id: row.id,
    echo_id: row.echo_id,
    text: row.text,
    time: Number(row.timestamp),
    authorId: row.author_id || null,
    parentId: row.parent_id || null,
    gifUrl: row.gif_url || null,
    isWarmth: Boolean(row.is_warmth),
    isDeleted: Boolean(row.is_deleted),
    reactionsCount: 0,
    reactionBreakdown: {},
    userReaction: null
  };
}

/**
 * Add a comment / reflection
 * Optionally associates comment with author_id, parent_id (threaded reply), gif_url, is_warmth, and client_request_id
 * Uses (echo_id, client_request_id) idempotency so retries or concurrent duplicates never insert extra rows or notifications.
 */
export async function addComment(echoId, text, authorId = null, parentId = null, gifUrl = null, isWarmth = false, clientRequestId = null) {
  const cleanReqId = typeof clientRequestId === 'string' && clientRequestId.trim()
    ? clientRequestId.trim().slice(0, 80)
    : null;

  if (cleanReqId) {
    const [existing] = await pool.query(
      'SELECT id, echo_id, text, timestamp, author_id, parent_id, gif_url, is_warmth, is_deleted FROM comments WHERE echo_id = ? AND client_request_id = ? LIMIT 1',
      [echoId, cleanReqId]
    );
    if (existing && existing.length > 0) {
      return { ...formatInsertedCommentRow(existing[0]), _idempotentReplay: true };
    }
  }

  const commentId = `comm-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const time = Date.now();

  try {
    await pool.query(
      'INSERT INTO comments (id, echo_id, text, timestamp, author_id, parent_id, gif_url, is_warmth, client_request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [commentId, echoId, text, time, authorId || null, parentId || null, gifUrl || null, isWarmth ? 1 : 0, cleanReqId]
    );
  } catch (err) {
    if (cleanReqId && (err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062)) {
      const [existing] = await pool.query(
        'SELECT id, echo_id, text, timestamp, author_id, parent_id, gif_url, is_warmth, is_deleted FROM comments WHERE echo_id = ? AND client_request_id = ? LIMIT 1',
        [echoId, cleanReqId]
      );
      if (existing && existing.length > 0) {
        return { ...formatInsertedCommentRow(existing[0]), _idempotentReplay: true };
      }
    }
    throw err;
  }

  // Trigger notification for echo author
  try {
    const [echoRows] = await pool.query('SELECT author_id, name FROM echoes WHERE id = ?', [echoId]);
    const echoAuthor = echoRows[0]?.author_id;
    if (echoAuthor && echoAuthor !== authorId) {
      await createNotification(
        echoAuthor,
        authorId,
        isWarmth ? 'comment_warmth' : 'echo_reply',
        echoId,
        commentId,
        text.slice(0, 120)
      );
    }

    // If this is a reply to another comment
    if (parentId) {
      const [parentRows] = await pool.query('SELECT author_id FROM comments WHERE id = ?', [parentId]);
      const parentAuthor = parentRows[0]?.author_id;
      if (parentAuthor && parentAuthor !== authorId && parentAuthor !== echoAuthor) {
        await createNotification(
          parentAuthor,
          authorId,
          'comment_reply',
          echoId,
          commentId,
          text.slice(0, 120)
        );
      }
    }
  } catch (notifErr) {
    console.warn('Failed to queue reply notification:', notifErr.message);
  }

  return {
    id: commentId,
    echo_id: echoId,
    text,
    time,
    authorId: authorId || null,
    parentId: parentId || null,
    gifUrl: gifUrl || null,
    isWarmth: Boolean(isWarmth),
    isDeleted: false,
    reactionsCount: 0,
    reactionBreakdown: {},
    userReaction: null
  };
}

/**
 * Toggle an emotional reaction on a comment (Heart, Hug, Moved, Hope, Peace, Powerful, Gratitude)
 * One reaction per anonymous identity per comment.
 */
export async function toggleCommentReaction(commentId, identityId, reactionType = 'heart') {
  if (!commentId || !identityId) throw new Error('Missing comment ID or identity ID');
  const validReactions = ['heart', 'hug', 'moved', 'hope', 'peace', 'powerful', 'gratitude'];
  const rx = validReactions.includes(reactionType) ? reactionType : 'heart';

  const [existing] = await pool.query(
    'SELECT id, reaction_type FROM comment_reactions WHERE comment_id = ? AND identity_id = ?',
    [commentId, identityId]
  );

  let action = 'added';
  let userReaction = rx;

  if (existing.length > 0) {
    const current = existing[0];
    if (current.reaction_type === rx) {
      // Toggle off / remove reaction
      await pool.query('DELETE FROM comment_reactions WHERE id = ?', [current.id]);
      action = 'removed';
      userReaction = null;
    } else {
      // Change to new reaction
      await pool.query(
        'UPDATE comment_reactions SET reaction_type = ?, created_at = ? WHERE id = ?',
        [rx, Date.now(), current.id]
      );
      action = 'changed';
      userReaction = rx;
    }
  } else {
    // Add new reaction
    const newId = `crx-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await pool.query(
      'INSERT INTO comment_reactions (id, comment_id, identity_id, reaction_type, created_at) VALUES (?, ?, ?, ?, ?)',
      [newId, commentId, identityId, rx, Date.now()]
    );
    action = 'added';
    userReaction = rx;

    // Trigger notification for comment author
    try {
      const [commRows] = await pool.query('SELECT author_id, echo_id, text FROM comments WHERE id = ?', [commentId]);
      if (commRows.length > 0) {
        const commAuthor = commRows[0].author_id;
        const echoId = commRows[0].echo_id;
        if (commAuthor && commAuthor !== identityId) {
          const emojiMap = {
            heart: '❤️',
            hug: '🫂',
            moved: '🥺',
            hope: '✨',
            peace: '🤍',
            powerful: '🔥',
            gratitude: '🙏'
          };
          await createNotification(
            commAuthor,
            identityId,
            'comment_reaction',
            echoId,
            commentId,
            `${emojiMap[rx] || rx} Stranger reacted to: "${(commRows[0].text || '').slice(0, 80)}"`
          );
        }
      }
    } catch (notifErr) {
      console.warn('Reaction notification failed:', notifErr.message);
    }
  }

  // Calculate updated reaction breakdown
  const [breakdownRows] = await pool.query(
    'SELECT reaction_type, COUNT(*) as count FROM comment_reactions WHERE comment_id = ? GROUP BY reaction_type',
    [commentId]
  );
  const breakdown = {};
  let reactionsCount = 0;
  for (const r of breakdownRows) {
    breakdown[r.reaction_type] = Number(r.count);
    reactionsCount += Number(r.count);
  }

  return {
    success: true,
    action,
    userReaction,
    reactionsCount,
    breakdown
  };
}

/**
 * Delete a reflection (comment) or reply by its author (with strict ownership check)
 * If the comment has replies, tombstones it so thread structure is preserved.
 * If leaf comment, permanently deletes it and decrements echo comment count.
 */
export async function deleteCommentByOwner(identityId, commentId) {
  if (!identityId || !commentId) {
    return { success: false, error: 'Identity and comment ID are required' };
  }

  const [existing] = await pool.query('SELECT id, echo_id, author_id, parent_id, is_deleted FROM comments WHERE id = ?', [commentId]);
  if (!existing || existing.length === 0) {
    return { success: false, notFound: true, error: 'Reflection not found' };
  }

  const comment = existing[0];
  if (!comment.author_id || comment.author_id !== identityId) {
    return { success: false, unauthorized: true, error: 'Forbidden: You can only delete reflections you personally created' };
  }

  // Check if comment has any replies
  const [replies] = await pool.query('SELECT id FROM comments WHERE parent_id = ?', [commentId]);
  const hasReplies = replies && replies.length > 0;

  // Clean up reactions, reports, and notifications for this comment
  await pool.query('DELETE FROM comment_reactions WHERE comment_id = ?', [commentId]).catch(() => {});
  await pool.query('DELETE FROM comment_reports WHERE comment_id = ?', [commentId]).catch(() => {});
  await pool.query('DELETE FROM notifications WHERE comment_id = ?', [commentId]).catch(() => {});

  if (hasReplies) {
    // Tombstone comment to preserve conversation nesting for child replies
    await pool.query(
      'UPDATE comments SET text = ?, gif_url = NULL, author_id = NULL, is_deleted = 1, is_warmth = 0 WHERE id = ?',
      ['[This reflection was deleted by its author.]', commentId]
    );
    return { success: true, id: commentId, tombstoned: true, echoId: comment.echo_id };
  } else {
    // Leaf comment: delete completely
    await pool.query('DELETE FROM comments WHERE id = ?', [commentId]);
    await pool.query('UPDATE echoes SET comments_count = GREATEST(0, comments_count - 1) WHERE id = ?', [comment.echo_id]).catch(() => {});
    return { success: true, id: commentId, tombstoned: false, echoId: comment.echo_id };
  }
}

/**
 * Report an inappropriate reflection or reply
 */
export async function reportComment(commentId, echoId, reporterId, reason, details = '') {
  if (!commentId || !reason) throw new Error('Comment ID and reason are required');
  const reportId = `crep-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  await pool.query(
    'INSERT INTO comment_reports (id, comment_id, echo_id, reporter_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [reportId, commentId, echoId, reporterId || null, reason, details || '', Date.now()]
  );

  await pool.query('UPDATE comments SET report_count = report_count + 1, is_reported = 1 WHERE id = ?', [commentId]);

  return { success: true, message: 'Thank you for protecting the sanctuary. This reflection is under gentle review.' };
}

/**
 * Fetch comments for an echo with sorting and identity reaction states
 */
export async function getCommentsForEcho(echoId, sortBy = 'relevance', identityId = null) {
  const [comments] = await pool.query(`
    SELECT 
      c.id, c.echo_id, c.text, c.timestamp as time, c.parent_id as parentId,
      c.gif_url as gifUrl, c.is_warmth as isWarmth,
      c.author_id as authorId, COALESCE(c.is_deleted, 0) as isDeleted
    FROM comments c
    WHERE c.echo_id = ? AND c.is_hidden = 0
    ORDER BY c.timestamp ASC
  `, [echoId]);

  if (!comments || comments.length === 0) return [];

  // Filter out comments written by blocked users (bidirectional)
  let visibleComments = comments;
  if (identityId) {
    const { blockedByMe, blockedMe } = await getBlockAndMuteSets(identityId);
    const blockedSet = new Set([...blockedByMe, ...blockedMe]);
    if (blockedSet.size > 0) {
      visibleComments = comments.filter(c => !c.authorId || !blockedSet.has(c.authorId));
    }
  }
  if (visibleComments.length === 0) return [];

  const commentIds = visibleComments.map(c => c.id);

  // Fetch reactions breakdown
  const [reactionsRows] = await pool.query(`
    SELECT comment_id, reaction_type, COUNT(*) as count
    FROM comment_reactions
    WHERE comment_id IN (?)
    GROUP BY comment_id, reaction_type
  `, [commentIds]).catch(() => [[]]);

  const reactionMap = {};
  for (const r of reactionsRows) {
    if (!reactionMap[r.comment_id]) reactionMap[r.comment_id] = { total: 0, breakdown: {} };
    reactionMap[r.comment_id].breakdown[r.reaction_type] = Number(r.count);
    reactionMap[r.comment_id].total += Number(r.count);
  }

  // Fetch user reactions if identityId provided
  let userReactionsMap = {};
  if (identityId) {
    const [userReactions] = await pool.query(`
      SELECT comment_id, reaction_type FROM comment_reactions WHERE identity_id = ? AND comment_id IN (?)
    `, [identityId, commentIds]).catch(() => [[]]);
    for (const ur of userReactions) {
      userReactionsMap[ur.comment_id] = ur.reaction_type;
    }
  }

  const enriched = visibleComments.map(c => {
    const rx = reactionMap[c.id] || { total: 0, breakdown: {} };
    const isDel = Boolean(c.isDeleted);
    const isOwn = isDel ? false : (identityId ? (c.authorId === identityId) : false);
    return {
      id: c.id,
      echo_id: c.echo_id,
      text: isDel ? '[This reflection was deleted by its author.]' : c.text,
      time: Number(c.time),
      parentId: c.parentId || null,
      gifUrl: isDel ? null : (c.gifUrl || null),
      isWarmth: isDel ? false : Boolean(c.isWarmth),
      isDeleted: isDel,
      reactionsCount: isDel ? 0 : rx.total,
      reactionBreakdown: isDel ? {} : rx.breakdown,
      userReaction: isDel ? null : (userReactionsMap[c.id] || null),
      isOwn,
      canBlockOrMute: Boolean(c.authorId && !isDel && !isOwn)
    };
  });

  // Apply sorting
  if (sortBy === 'newest') {
    enriched.sort((a, b) => b.time - a.time);
  } else if (sortBy === 'oldest') {
    enriched.sort((a, b) => a.time - b.time);
  } else if (sortBy === 'loved') {
    enriched.sort((a, b) => b.reactionsCount - a.reactionsCount || b.time - a.time);
  } else {
    // 'relevance' (default)
    enriched.sort((a, b) => {
      const scoreA = (a.reactionsCount * 2) + (a.isWarmth ? 1 : 0);
      const scoreB = (b.reactionsCount * 2) + (b.isWarmth ? 1 : 0);
      return scoreB - scoreA || a.time - b.time;
    });
  }

  return enriched;
}

/**
 * Guardian Portal: Get comments with report details
 */
export async function getAdminCommentsWithReports(filter = 'all') {
  let sql = `
    SELECT c.id, c.echo_id, c.text, c.timestamp, c.author_id, c.parent_id,
           c.gif_url, c.is_reported, c.report_count, c.is_hidden, c.is_warmth,
           e.message as echoSnippet, e.name as echoName
    FROM comments c
    LEFT JOIN echoes e ON c.echo_id = e.id
  `;

  if (filter === 'reported') {
    sql += ' WHERE c.is_reported = 1 OR c.report_count > 0';
  }

  sql += ' ORDER BY c.timestamp DESC LIMIT 100';

  const [comments] = await pool.query(sql);

  const reportedIds = comments.filter(c => c.report_count > 0).map(c => c.id);
  let reportsMap = {};
  if (reportedIds.length > 0) {
    const [reports] = await pool.query(
      'SELECT id, comment_id, reason, details, created_at FROM comment_reports WHERE comment_id IN (?) ORDER BY created_at DESC',
      [reportedIds]
    );
    for (const rep of reports) {
      if (!reportsMap[rep.comment_id]) reportsMap[rep.comment_id] = [];
      reportsMap[rep.comment_id].push({
        id: rep.id,
        reason: rep.reason,
        details: rep.details,
        createdAt: Number(rep.created_at)
      });
    }
  }

  return comments.map(c => ({
    id: c.id,
    echoId: c.echo_id,
    echoSnippet: c.echoSnippet || '',
    echoName: c.echoName || '',
    text: c.text,
    timestamp: Number(c.timestamp),
    gifUrl: c.gif_url || null,
    isReported: Boolean(c.is_reported),
    reportCount: Number(c.report_count || 0),
    isHidden: Boolean(c.is_hidden),
    isWarmth: Boolean(c.is_warmth),
    parentId: c.parent_id || null,
    reports: reportsMap[c.id] || []
  }));
}

/**
 * Guardian Portal: Dismiss comment reports
 */
export async function dismissCommentReports(commentId) {
  await pool.query('UPDATE comments SET is_reported = 0, report_count = 0 WHERE id = ?', [commentId]);
  await pool.query('DELETE FROM comment_reports WHERE comment_id = ?', [commentId]);
  await logAdminAction('dismiss_comment_reports', commentId, `Reports cleared for reflection #${commentId}`);
  return { success: true };
}

/**
 * Guardian Portal: Toggle comment visibility (hide/unhide)
 */
export async function toggleCommentVisibility(commentId, isHidden) {
  await pool.query('UPDATE comments SET is_hidden = ? WHERE id = ?', [isHidden ? 1 : 0, commentId]);
  await logAdminAction('comment_visibility', commentId, `Reflection #${commentId} ${isHidden ? 'hidden' : 'restored'}`);
  return { success: true, isHidden: Boolean(isHidden) };
}

/**
 * Report an echo
 */
export async function reportEcho(echoId, reason, details = '') {
  const reportId = `rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const timestamp = Date.now();

  await pool.query(
    'INSERT INTO reports (id, echo_id, reason, details, timestamp) VALUES (?, ?, ?, ?, ?)',
    [reportId, echoId, reason, details, timestamp]
  );

  await pool.query('UPDATE echoes SET report_count = report_count + 1 WHERE id = ?', [echoId]);

  const maxReports = Number(process.env.MAX_REPORTS_BEFORE_REVIEW || 1);
  const [rows] = await pool.query('SELECT report_count FROM echoes WHERE id = ?', [echoId]);
  const count = rows[0]?.report_count || 1;

  if (count >= maxReports) {
    await pool.query('UPDATE echoes SET reported = 1 WHERE id = ?', [echoId]);
  }

  return { reportId, echoId, reportCount: count };
}

/**
 * Export full MySQL database snapshot
 */
export async function exportDatabaseSnapshot() {
  const [echoes] = await pool.query('SELECT * FROM echoes');
  const [comments] = await pool.query('SELECT * FROM comments');
  const [reports] = await pool.query('SELECT * FROM reports');

  return {
    version: '1.0.0',
    engine: 'MySQL',
    database: dbConfig.database,
    exportedAt: new Date().toISOString(),
    stats: {
      echoesCount: echoes.length,
      commentsCount: comments.length,
      reportsCount: reports.length
    },
    data: {
      echoes,
      comments,
      reports
    }
  };
}

/**
 * Admin: Get sanctuary overview, stats, reported items & recent activity
 */
export async function getAdminOverview() {
  const [echoStats] = await pool.query(`
    SELECT 
      COUNT(*) as totalEchoes,
      SUM(CASE WHEN reported = 1 OR report_count > 0 THEN 1 ELSE 0 END) as reportedCount,
      COALESCE(SUM(likes), 0) as totalLikes,
      COALESCE(SUM(shares), 0) as totalShares
    FROM echoes
  `);

  const [commentStats] = await pool.query('SELECT COUNT(*) as totalComments FROM comments');
  const [reportStats] = await pool.query('SELECT COUNT(*) as totalReports FROM reports');

  // Fetch all reported echoes with associated reports
  const [reportedRows] = await pool.query(
    'SELECT * FROM echoes WHERE reported = 1 OR report_count > 0 ORDER BY timestamp DESC'
  );

  const [allReports] = await pool.query(
    'SELECT * FROM reports ORDER BY timestamp DESC'
  );

  const reportedEchoes = reportedRows.map((echo) => {
    const echoReports = allReports.filter((r) => r.echo_id === echo.id);
    return {
      id: echo.id,
      name: echo.name,
      category: echo.category,
      message: echo.message,
      image: echo.image || '',
      likes: echo.likes || 0,
      shares: echo.shares || 0,
      themeId: echo.themeId,
      timestamp: Number(echo.timestamp),
      reported: Boolean(echo.reported),
      report_count: Number(echo.report_count || 0),
      reports: echoReports.map((r) => ({
        id: r.id,
        reason: r.reason,
        details: r.details || '',
        timestamp: Number(r.timestamp)
      }))
    };
  });

  // Fetch recent echoes (up to 100)
  const [recentRows] = await pool.query(
    'SELECT * FROM echoes ORDER BY timestamp DESC LIMIT 100'
  );
  const recentEchoes = recentRows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    message: row.message,
    image: row.image || '',
    likes: row.likes || 0,
    shares: row.shares || 0,
    themeId: row.themeId,
    timestamp: Number(row.timestamp),
    reported: Boolean(row.reported),
    report_count: Number(row.report_count || 0)
  }));

  // Fetch recent 50 comments with echo snippet and report status
  const [recentComments] = await pool.query(`
    SELECT c.id, c.echo_id, c.text, c.timestamp, c.gif_url, c.is_reported, c.report_count, c.is_hidden, c.is_warmth, e.message as echoSnippet, e.name as echoName
    FROM comments c
    LEFT JOIN echoes e ON c.echo_id = e.id
    ORDER BY c.timestamp DESC
    LIMIT 50
  `);

  // Fetch recent 50 admin audit activity logs
  const [recentLogs] = await pool.query(`
    SELECT * FROM admin_logs ORDER BY timestamp DESC LIMIT 50
  `).catch(() => [[]]);

  const systemHealth = {
    database: {
      status: 'connected',
      engine: 'TiDB Cloud Serverless (MySQL 8.0 Compatible)',
      host: dbConfig.host,
      database: dbConfig.database,
      ssl: Boolean(dbConfig.ssl),
      lastSync: new Date().toISOString()
    },
    backend: {
      status: 'online',
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      env: process.env.NODE_ENV || 'production'
    },
    privacy: {
      status: 'active',
      guarantee: 'Zero PII / No IP logs stored'
    }
  };

  return {
    stats: {
      totalEchoes: Number(echoStats[0]?.totalEchoes || 0),
      reportedCount: Number(echoStats[0]?.reportedCount || 0),
      totalComments: Number(commentStats[0]?.totalComments || 0),
      totalReports: Number(reportStats[0]?.totalReports || 0),
      totalLikes: Number(echoStats[0]?.totalLikes || 0),
      totalShares: Number(echoStats[0]?.totalShares || 0)
    },
    reportedEchoes,
    recentEchoes,
    recentComments: recentComments.map((c) => ({
      id: c.id,
      echoId: c.echo_id,
      text: c.text,
      timestamp: Number(c.timestamp),
      gifUrl: c.gif_url || null,
      isReported: Boolean(c.is_reported),
      reportCount: Number(c.report_count || 0),
      isHidden: Boolean(c.is_hidden),
      isWarmth: Boolean(c.is_warmth),
      echoSnippet: c.echoSnippet || '',
      echoName: c.echoName || ''
    })),
    recentLogs: (recentLogs || []).map((l) => ({
      id: l.id,
      action: l.action,
      targetId: l.target_id,
      details: l.details || '',
      timestamp: Number(l.timestamp)
    })),
    systemHealth
  };
}

/**
 * Admin: Log activity into MySQL admin_logs
 */
export async function logAdminAction(action, targetId, details = '') {
  try {
    const id = `act-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const timestamp = Date.now();
    await pool.query(
      'INSERT INTO admin_logs (id, action, target_id, details, timestamp) VALUES (?, ?, ?, ?, ?)',
      [id, action, targetId, details, timestamp]
    );
    return { id, action, targetId, details, timestamp };
  } catch (err) {
    console.warn('Failed to insert admin log:', err.message);
    return null;
  }
}

/**
 * Admin: Fetch activity logs
 */
export async function getAdminLogs(limit = 50) {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM admin_logs ORDER BY timestamp DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      targetId: r.target_id,
      details: r.details || '',
      timestamp: Number(r.timestamp)
    }));
  } catch (err) {
    console.warn('Failed fetching admin logs:', err.message);
    return [];
  }
}

/**
 * Admin: Restore a reported echo back to the public sanctuary
 */
export async function restoreEcho(echoId) {
  await pool.query('UPDATE echoes SET reported = 0, report_count = 0 WHERE id = ?', [echoId]);
  await pool.query('DELETE FROM reports WHERE echo_id = ?', [echoId]);
  await logAdminAction('restore_echo', echoId, `Whisper #${echoId} restored to sanctuary feed`);
  return { success: true, id: echoId };
}

/**
 * Admin: Dismiss reports on an echo (clears report queue)
 */
export async function dismissReport(echoId) {
  await pool.query('UPDATE echoes SET reported = 0, report_count = 0 WHERE id = ?', [echoId]);
  await pool.query('DELETE FROM reports WHERE echo_id = ?', [echoId]);
  await logAdminAction('dismiss_report', echoId, `Reports dismissed for whisper #${echoId}`);
  return { success: true, id: echoId };
}

/**
 * Admin: Permanently delete an echo (cascades to comments and reports)
 */
export async function deleteEchoPermanently(echoId) {
  await pool.query('DELETE FROM comment_reports WHERE echo_id = ?', [echoId]).catch(() => {});
  await pool.query('DELETE FROM comment_reactions WHERE comment_id IN (SELECT id FROM comments WHERE echo_id = ?)', [echoId]).catch(() => {});
  await pool.query('DELETE FROM echoes WHERE id = ?', [echoId]);
  await logAdminAction('delete_echo', echoId, `Whisper #${echoId} permanently erased`);
  return { success: true, id: echoId };
}

/**
 * Admin: Permanently delete a comment and cascade clean reactions and reports
 */
export async function deleteCommentPermanently(commentId) {
  await pool.query('DELETE FROM comment_reactions WHERE comment_id = ?', [commentId]).catch(() => {});
  await pool.query('DELETE FROM comment_reports WHERE comment_id = ?', [commentId]).catch(() => {});
  await pool.query('DELETE FROM comments WHERE id = ?', [commentId]);
  await logAdminAction('delete_comment', commentId, `Reflection #${commentId} removed`);
  return { success: true, id: commentId };
}

/**
 * Record/refresh an active soul's heartbeat in TiDB/MySQL
 * Upserts session_id with created_at and last_seen timestamps (UTC ms).
 * Strictly anonymous: session_id is a client-generated ephemeral random UUID.
 */
export async function updateSoulHeartbeat(sessionId) {
  const now = Date.now();
  try {
    await pool.query(
      `INSERT INTO active_sessions (session_id, created_at, last_seen)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE last_seen = VALUES(last_seen)`,
      [sessionId, now, now]
    );
    return true;
  } catch (err) {
    console.warn('Could not record heartbeat in MySQL:', err.message);
    throw err;
  }
}

/**
 * Return genuinely accurate active souls count from TiDB/MySQL.
 * Read-only, indexed O(log N) query on idx_last_seen.
 * Returns only sessions that have sent a valid heartbeat within timeoutSeconds.
 */
export async function getActiveSoulsCount(timeoutSeconds = 75) {
  const cutoff = Date.now() - (timeoutSeconds * 1000);
  try {
    const [rows] = await pool.query(
      'SELECT COUNT(*) as count FROM active_sessions WHERE last_seen >= ?',
      [cutoff]
    );
    return Number(rows[0]?.count || 0);
  } catch (err) {
    console.warn('Could not get active souls count from MySQL:', err.message);
    throw err;
  }
}

/**
 * Explicitly remove a soul session on graceful departure (beacon leave/pagehide)
 */
export async function removeSoulSession(sessionId) {
  try {
    const [result] = await pool.query(
      'DELETE FROM active_sessions WHERE session_id = ?',
      [sessionId]
    );
    return (result?.affectedRows || 0) > 0;
  } catch (err) {
    console.warn('Could not remove soul session from MySQL:', err.message);
    return false;
  }
}

/**
 * Periodically prune stale sessions older than retentionSeconds (default 5 minutes).
 * Kept separate from count reads to keep presence queries blazing fast.
 */
export async function pruneExpiredSessions(retentionSeconds = 300) {
  const cutoff = Date.now() - (retentionSeconds * 1000);
  try {
    const [result] = await pool.query(
      'DELETE FROM active_sessions WHERE last_seen < ? LIMIT 1000',
      [cutoff]
    );
    return result?.affectedRows || 0;
  } catch (err) {
    console.warn('Could not prune expired sessions from MySQL:', err.message);
    return 0;
  }
}

// -------------------------------------------------------------
// MY ECHO: Anonymous Identity, Dashboard & Notification Engine
// -------------------------------------------------------------

/**
 * Register or verify an anonymous identity with secure salt + SHA-256 hash.
 */
export async function registerOrVerifyIdentity(identityId, identitySecret) {
  if (!identityId || !identitySecret || typeof identityId !== 'string' || typeof identitySecret !== 'string') {
    throw new Error('Invalid identity credentials');
  }

  const [existing] = await pool.query(
    'SELECT id, secret_hash, salt, created_at, last_seen FROM anonymous_identities WHERE id = ?',
    [identityId]
  );

  const now = Date.now();

  if (existing && existing.length > 0) {
    const record = existing[0];
    const candidateHash = crypto.createHash('sha256').update(identitySecret + record.salt).digest('hex');
    
    // Timing-safe comparison to prevent timing attacks
    const bufA = Buffer.from(candidateHash, 'utf8');
    const bufB = Buffer.from(record.secret_hash, 'utf8');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return { success: false, error: 'Unauthorized: Invalid identity secret' };
    }

    await pool.query('UPDATE anonymous_identities SET last_seen = ? WHERE id = ?', [now, identityId]);
    return { success: true, identityId, isNew: false, createdAt: Number(record.created_at) };
  } else {
    // Generate fresh salt and hash
    const salt = crypto.randomBytes(16).toString('hex');
    const secretHash = crypto.createHash('sha256').update(identitySecret + salt).digest('hex');

    try {
      await pool.query(
        'INSERT INTO anonymous_identities (id, secret_hash, salt, created_at, last_seen) VALUES (?, ?, ?, ?, ?)',
        [identityId, secretHash, salt, now, now]
      );
      return { success: true, identityId, isNew: true, createdAt: now };
    } catch (insertErr) {
      // Handle concurrent first-mount race condition cleanly
      if (insertErr.code === 'ER_DUP_ENTRY') {
        const [retryRows] = await pool.query(
          'SELECT id, secret_hash, salt, created_at FROM anonymous_identities WHERE id = ?',
          [identityId]
        );
        if (retryRows && retryRows.length > 0) {
          const rec = retryRows[0];
          const cand = crypto.createHash('sha256').update(identitySecret + rec.salt).digest('hex');
          const bA = Buffer.from(cand, 'utf8');
          const bB = Buffer.from(rec.secret_hash, 'utf8');
          if (bA.length === bB.length && crypto.timingSafeEqual(bA, bB)) {
            return { success: true, identityId, isNew: false, createdAt: Number(rec.created_at) };
          }
          return { success: false, error: 'Unauthorized: Invalid identity secret' };
        }
      }
      throw insertErr;
    }
  }
}

/**
 * Verify identity credentials (boolean check for auth middleware)
 */
export async function verifyIdentityCredentials(identityId, identitySecret) {
  if (!identityId || !identitySecret) return false;
  try {
    const [existing] = await pool.query(
      'SELECT secret_hash, salt FROM anonymous_identities WHERE id = ?',
      [identityId]
    );
    if (!existing || existing.length === 0) return false;
    const record = existing[0];
    const candidateHash = crypto.createHash('sha256').update(identitySecret + record.salt).digest('hex');
    const bufA = Buffer.from(candidateHash, 'utf8');
    const bufB = Buffer.from(record.secret_hash, 'utf8');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return false;
    }
    // Update last_seen asynchronously without blocking
    pool.query('UPDATE anonymous_identities SET last_seen = ? WHERE id = ?', [Date.now(), identityId]).catch(() => {});
    return true;
  } catch (err) {
    console.warn('Identity verification error:', err.message);
    return false;
  }
}

/**
 * Recover identity from a user-provided recovery key.
 * Expected format: "ECHO-REC-" + base64(JSON.stringify({ id, secret }))
 */
export async function recoverIdentity(recoveryKey) {
  if (!recoveryKey || typeof recoveryKey !== 'string') {
    return { success: false, error: 'Recovery key cannot be empty' };
  }
  try {
    let cleanKey = recoveryKey.trim();
    if (cleanKey.startsWith('ECHO-REC-')) {
      cleanKey = cleanKey.slice(9);
    }
    const decoded = Buffer.from(cleanKey, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded);
    const { id, secret } = parsed || {};

    if (!id || !secret) {
      return { success: false, error: 'Malformed recovery key structure' };
    }

    const isValid = await verifyIdentityCredentials(id, secret);
    if (!isValid) {
      return { success: false, error: 'Invalid recovery credentials. Identity not found or secret does not match.' };
    }

    const [profRows] = await pool.query(
      'SELECT preferred_language FROM anonymous_profiles WHERE identity_id = ? LIMIT 1',
      [id]
    );

    return {
      success: true,
      identityId: id,
      identitySecret: secret,
      preferredLanguage: profRows?.[0]?.preferred_language || null
    };
  } catch (err) {
    return { success: false, error: 'Failed to decode recovery key: ' + err.message };
  }
}

/**
 * Create a new notification for an anonymous user
 * Enforces block & mute preferences so muted/blocked users never trigger notifications.
 */
export async function createNotification(recipientId, actorId, type, echoId, commentId, snippet) {
  if (!recipientId || recipientId === actorId) return null;
  const id = `notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  try {
    if (actorId) {
      const [blk] = await pool.query(
        'SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1',
        [recipientId, actorId, actorId, recipientId]
      );
      if (blk && blk.length > 0) return null;

      const [mut] = await pool.query(
        'SELECT 1 FROM user_mutes WHERE muter_id = ? AND muted_id = ? LIMIT 1',
        [recipientId, actorId]
      );
      if (mut && mut.length > 0) return null;
    }

    await pool.query(
      `INSERT INTO notifications (id, recipient_id, actor_id, type, echo_id, comment_id, snippet, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [id, recipientId, actorId || null, type, echoId, commentId || null, snippet || '', Date.now()]
    );
    return id;
  } catch (err) {
    console.warn('Failed to insert notification:', err.message);
    return null;
  }
}

/**
 * Get summary stats for My Echo dashboard
 */
export async function getMyEchoOverview(identityId) {
  const [echoStats] = await pool.query(
    'SELECT COUNT(*) as totalPosts FROM echoes WHERE author_id = ?',
    [identityId]
  );
  const [bookmarkStats] = await pool.query(
    'SELECT COUNT(*) as totalBookmarks FROM bookmarks WHERE identity_id = ?',
    [identityId]
  );
  const [reflectionStats] = await pool.query(
    'SELECT COUNT(*) as totalReflections FROM comments WHERE author_id = ?',
    [identityId]
  );
  const [unreadNotifs] = await pool.query(
    'SELECT COUNT(*) as unread FROM notifications WHERE recipient_id = ? AND is_read = 0',
    [identityId]
  );

  return {
    identityId,
    totalPosts: Number(echoStats[0]?.totalPosts || 0),
    totalBookmarks: Number(bookmarkStats[0]?.totalBookmarks || 0),
    totalReflections: Number(reflectionStats[0]?.totalReflections || 0),
    unreadNotifications: Number(unreadNotifs[0]?.unread || 0)
  };
}

/**
 * Get echoes authored by this identity with comments count and pagination
 */
export async function getMyEchoPosts(identityId, { page = 1, limit = 20 } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (pageNum - 1) * limitNum;

  const [posts] = await pool.query(
    `SELECT id, name, category, message, image, likes, shares, themeId, timestamp, reported, report_count
     FROM echoes
     WHERE author_id = ?
     ORDER BY timestamp DESC
     LIMIT ? OFFSET ?`,
    [identityId, limitNum, offset]
  );

  const postIds = posts.map(p => p.id);
  const commentsMap = {};
  if (postIds.length > 0) {
    const [comments] = await pool.query(
      `SELECT id, echo_id, text, timestamp as time, parent_id
       FROM comments
       WHERE echo_id IN (?)
       ORDER BY timestamp DESC`,
      [postIds]
    );
    for (const c of comments) {
      if (!commentsMap[c.echo_id]) commentsMap[c.echo_id] = [];
      commentsMap[c.echo_id].push({
        id: c.id,
        echoId: c.echo_id,
        text: c.text,
        time: Number(c.time),
        parentId: c.parent_id
      });
    }
  }

  const [totalRow] = await pool.query(
    'SELECT COUNT(*) as total FROM echoes WHERE author_id = ?',
    [identityId]
  );
  const total = Number(totalRow[0]?.total || 0);

  return {
    page: pageNum,
    limit: limitNum,
    total,
    totalPages: Math.ceil(total / limitNum),
    items: posts.map(p => ({
      id: p.id,
      name: p.name,
      category: p.category,
      message: p.message,
      image: p.image || '',
      likes: p.likes || 0,
      shares: p.shares || 0,
      themeId: p.themeId,
      timestamp: Number(p.timestamp),
      reported: Boolean(p.reported),
      reportCount: p.report_count || 0,
      status: p.reported ? 'under_review' : 'active',
      comments: commentsMap[p.id] || []
    }))
  };
}

/**
 * Delete own echo (strictly authorized)
 */
export async function deleteMyEchoPost(identityId, echoId) {
  const [existing] = await pool.query('SELECT author_id FROM echoes WHERE id = ?', [echoId]);
  if (!existing || existing.length === 0) {
    return { success: false, notFound: true, error: 'Echo not found' };
  }
  if (existing[0].author_id !== identityId) {
    return { success: false, unauthorized: true, error: 'You are not the author of this Echo' };
  }

  // Delete cascaded bookmarks, comments, reports, notifications, comment reactions
  await pool.query('DELETE FROM notifications WHERE echo_id = ?', [echoId]);
  await pool.query('DELETE FROM bookmarks WHERE echo_id = ?', [echoId]);
  await pool.query('DELETE FROM reports WHERE echo_id = ?', [echoId]);
  await pool.query('DELETE FROM comment_reports WHERE echo_id = ?', [echoId]).catch(() => {});
  await pool.query('DELETE FROM comment_reactions WHERE comment_id IN (SELECT id FROM comments WHERE echo_id = ?)', [echoId]).catch(() => {});
  await pool.query('DELETE FROM comments WHERE echo_id = ?', [echoId]);
  await pool.query('DELETE FROM echoes WHERE id = ? AND author_id = ?', [echoId, identityId]);

  return { success: true, id: echoId };
}

/**
 * Get bookmarked echoes for this identity
 */
export async function getMyEchoBookmarks(identityId) {
  const [rows] = await pool.query(
    `SELECT e.id, e.name, e.category, e.message, e.image, e.likes, e.shares, e.themeId, e.timestamp, e.reported, b.created_at as savedAt,
            (SELECT COUNT(*) FROM comments c WHERE c.echo_id = e.id AND c.is_hidden = 0) as commentsCount
     FROM bookmarks b
     JOIN echoes e ON b.echo_id = e.id
     WHERE b.identity_id = ? AND e.reported = 0
     ORDER BY b.created_at DESC`,
    [identityId]
  );

  return rows.map(r => ({
    id: r.id,
    name: r.name,
    category: r.category,
    message: r.message,
    image: r.image || '',
    likes: r.likes || 0,
    shares: r.shares || 0,
    commentsCount: Number(r.commentsCount || 0),
    themeId: r.themeId,
    timestamp: Number(r.timestamp),
    savedAt: Number(r.savedAt)
  }));
}

/**
 * Add an echo to bookmarks
 */
export async function addMyEchoBookmark(identityId, echoId) {
  const [echoCheck] = await pool.query('SELECT id FROM echoes WHERE id = ?', [echoId]);
  if (!echoCheck || echoCheck.length === 0) {
    return { success: false, error: 'Echo does not exist' };
  }
  const id = `bm-${identityId.slice(0, 8)}-${echoId}`;
  await pool.query(
    `INSERT INTO bookmarks (id, identity_id, echo_id, created_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE created_at = VALUES(created_at)`,
    [id, identityId, echoId, Date.now()]
  );
  return { success: true, echoId };
}

/**
 * Remove an echo from bookmarks
 */
export async function removeMyEchoBookmark(identityId, echoId) {
  await pool.query(
    'DELETE FROM bookmarks WHERE identity_id = ? AND echo_id = ?',
    [identityId, echoId]
  );
  return { success: true, echoId };
}

/**
 * Get reflections (comments) written by this identity
 */
export async function getMyEchoComments(identityId, { page = 1, limit = 50 } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const offset = (pageNum - 1) * limitNum;

  const [comments] = await pool.query(
    `SELECT c.id, c.echo_id, c.text, c.timestamp, c.parent_id, c.is_warmth, c.gif_url,
            e.name as echoRecipient, e.message as echoSnippet, e.category as echoCategory, e.themeId as echoThemeId
     FROM comments c
     LEFT JOIN echoes e ON c.echo_id = e.id
     WHERE c.author_id = ? AND COALESCE(c.is_deleted, 0) = 0
     ORDER BY c.timestamp DESC
     LIMIT ? OFFSET ?`,
    [identityId, limitNum, offset]
  );

  const commentIds = comments.map(c => c.id);
  const rxMap = {};
  if (commentIds.length > 0) {
    const [rxRows] = await pool.query(
      `SELECT comment_id, reaction_type, COUNT(*) as count
       FROM comment_reactions
       WHERE comment_id IN (?)
       GROUP BY comment_id, reaction_type`,
      [commentIds]
    ).catch(() => [[]]);
    for (const r of rxRows) {
      if (!rxMap[r.comment_id]) rxMap[r.comment_id] = { total: 0, breakdown: {} };
      rxMap[r.comment_id].breakdown[r.reaction_type] = Number(r.count);
      rxMap[r.comment_id].total += Number(r.count);
    }
  }

  const [totalRow] = await pool.query(
    'SELECT COUNT(*) as total FROM comments WHERE author_id = ? AND COALESCE(is_deleted, 0) = 0',
    [identityId]
  );

  return {
    page: pageNum,
    limit: limitNum,
    total: Number(totalRow[0]?.total || 0),
    items: comments.map(c => {
      const rx = rxMap[c.id] || { total: 0, breakdown: {} };
      return {
        id: c.id,
        echoId: c.echo_id,
        text: c.text,
        timestamp: Number(c.timestamp),
        parentId: c.parent_id,
        isWarmth: Boolean(c.is_warmth),
        gifUrl: c.gif_url || null,
        reactionsCount: rx.total,
        reactionBreakdown: rx.breakdown,
        echoRecipient: c.echoRecipient || 'The Sanctuary',
        echoSnippet: c.echoSnippet ? c.echoSnippet.slice(0, 100) : '',
        echoCategory: c.echoCategory || 'all',
        echoThemeId: c.echoThemeId || 'amber-nostalgia'
      };
    })
  };
}

/**
 * Delete own reflection (comment)
 */
export async function deleteMyEchoComment(identityId, commentId) {
  return deleteCommentByOwner(identityId, commentId);
}

/**
 * Get replies received on user's echoes or reflections
 */
export async function getMyEchoReplies(identityId) {
  const { blockedByMe, blockedMe, mutedByMe } = await getBlockAndMuteSets(identityId);
  const hiddenActors = new Set([...blockedByMe, ...blockedMe, ...mutedByMe]);

  const [rows] = await pool.query(
    `SELECT 
       c.id as commentId,
       c.echo_id as echoId,
       c.author_id as actorId,
       c.text as replyText,
       c.timestamp as replyTime,
       c.parent_id as parentId,
       e.name as echoRecipient,
       e.message as echoSnippet,
       e.category as echoCategory,
       e.themeId as echoThemeId,
       n.id as notificationId,
       COALESCE(n.is_read, 0) as isRead
     FROM comments c
     JOIN echoes e ON c.echo_id = e.id
     LEFT JOIN notifications n ON n.comment_id = c.id AND n.recipient_id = ?
     WHERE ((e.author_id = ? AND (c.author_id IS NULL OR c.author_id != ?))
        OR (c.parent_id IN (SELECT id FROM comments WHERE author_id = ?) AND (c.author_id IS NULL OR c.author_id != ?)))
       AND COALESCE(c.is_deleted, 0) = 0 AND c.is_hidden = 0
     ORDER BY c.timestamp DESC
     LIMIT 50`,
    [identityId, identityId, identityId, identityId, identityId]
  );

  return rows
    .filter(r => !r.actorId || !hiddenActors.has(r.actorId))
    .map(r => ({
      id: r.commentId,
      echoId: r.echoId,
      replyText: r.replyText,
      replyTime: Number(r.replyTime),
      parentId: r.parentId,
      echoRecipient: r.echoRecipient || 'The Sanctuary',
      echoSnippet: r.echoSnippet ? r.echoSnippet.slice(0, 100) : '',
      echoCategory: r.echoCategory || 'all',
      echoThemeId: r.echoThemeId || 'amber-nostalgia',
      notificationId: r.notificationId || null,
      isRead: Boolean(r.isRead)
    }));
}

/**
 * Get notifications for identity (filters muted/blocked actors and expired moments)
 */
export async function getMyEchoNotifications(identityId) {
  const now = Date.now();
  // Prune notifications referencing expired Echo Moments
  await pool.query(
    `DELETE FROM notifications
     WHERE recipient_id = ? AND type = 'moment_reaction'
       AND echo_id NOT IN (SELECT id FROM echo_moments WHERE expires_at > ?)`,
    [identityId, now]
  ).catch(() => {});

  const { blockedByMe, blockedMe, mutedByMe } = await getBlockAndMuteSets(identityId);
  const hiddenActors = new Set([...blockedByMe, ...blockedMe, ...mutedByMe]);

  const [rows] = await pool.query(
    `SELECT id, actor_id, type, echo_id, comment_id, snippet, is_read, created_at
     FROM notifications
     WHERE recipient_id = ?
     ORDER BY created_at DESC
     LIMIT 60`,
    [identityId]
  );

  const visibleRows = rows.filter(r => !r.actor_id || !hiddenActors.has(r.actor_id));
  const unreadCount = visibleRows.filter(r => !r.is_read).length;

  return {
    unreadCount,
    items: visibleRows.map(r => ({
      id: r.id,
      type: r.type,
      echoId: r.echo_id,
      commentId: r.comment_id,
      snippet: r.snippet || '',
      isRead: Boolean(r.is_read),
      createdAt: Number(r.created_at)
    }))
  };
}

/**
 * Mark notifications as read
 */
export async function markMyEchoNotificationsRead(identityId, notificationIds = null) {
  if (Array.isArray(notificationIds) && notificationIds.length > 0) {
    await pool.query(
      'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND id IN (?)',
      [identityId, notificationIds]
    );
  } else {
    await pool.query(
      'UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0',
      [identityId]
    );
  }
  return { success: true };
}

// -------------------------------------------------------------
// MY ECHO SOCIAL PROFILE, EMOTIONAL JOURNEY & ECHO MOMENTS
// -------------------------------------------------------------

const POETIC_NAMES = [
  'Midnight Soul', 'Silent Wanderer', 'Velvet Rain', 'Lost in Words',
  'Quiet Lantern', 'Distant Horizon', 'Paper Moon', 'Stardust Echo',
  'Amber Twilight', 'Soft Ember', 'Ocean Whisper', 'Gentle Horizon'
];

const AVATAR_THEMES_LIST = ['midnight', 'starlight', 'ocean', 'ember', 'moonlight', 'dream', 'aurora', 'solitude'];
const AVATAR_PATTERNS_LIST = ['orb', 'crescent', 'prism', 'wave', 'lotus', 'constellation', 'flame', 'halo'];
const PROFILE_MOODS_LIST = [
  'Reflective', 'Melancholic', 'Hopeful', 'Nostalgic',
  'Peaceful', 'Longing', 'Grateful', 'Dreaming', 'Healing'
];
const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'guardian', 'echoes', 'support', 'help',
  'root', 'system', 'null', 'undefined', 'api', 'profile', 'profiles',
  'moderator', 'mod', 'staff', 'official', 'security', 'anonymous'
]);

const VALID_MOMENT_TYPES = [
  "Today's Mood", 'A Thought', 'A Memory', 'A Whisper', 'A Small Victory', 'A Message to the World'
];
const VALID_MOMENT_ANIMATIONS = ['none', 'float', 'pulse', 'rain', 'stardust'];

function sanitizeProfileText(str, maxLen = 160) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[<>]/g, '')
    .replace(/\r?\n+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeUsernameInput(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

function hashSeedInt(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

/**
 * Ensure an anonymous profile record exists for an identity_id.
 * Auto-provisions a poetic anonymous identity with zero PII.
 */
export async function ensureProfileForIdentity(identityId) {
  const [rows] = await pool.query(
    'SELECT * FROM anonymous_profiles WHERE identity_id = ?',
    [identityId]
  );

  if (rows && rows.length > 0) {
    return rows[0];
  }

  const seed = hashSeedInt(identityId);
  const displayName = POETIC_NAMES[seed % POETIC_NAMES.length];
  const avatarTheme = AVATAR_THEMES_LIST[seed % AVATAR_THEMES_LIST.length];
  const avatarPattern = AVATAR_PATTERNS_LIST[(seed >> 3) % AVATAR_PATTERNS_LIST.length];
  const baseSlug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const now = Date.now();

  let chosenUsername = `${baseSlug}_${(seed % 9000) + 1000}`.slice(0, 24);
  for (let attempt = 0; attempt < 5; attempt++) {
    const [dup] = await pool.query('SELECT identity_id FROM anonymous_profiles WHERE username = ?', [chosenUsername]);
    if (!dup || dup.length === 0) break;
    chosenUsername = `${baseSlug}_${Math.floor(1000 + Math.random() * 90000)}`.slice(0, 24);
  }

  await pool.query(
    `INSERT INTO anonymous_profiles (
       identity_id, display_name, username, bio, quote, mood,
       avatar_theme, avatar_pattern, avatar_accent,
       is_public, allow_sharing, allow_moments,
       username_changes_count, last_username_change_at, updated_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 0, 0, ?, ?)
     ON DUPLICATE KEY UPDATE updated_at = updated_at`,
    [
      identityId,
      displayName,
      chosenUsername,
      'Carrying quiet thoughts into the night.',
      '',
      'Reflective',
      avatarTheme,
      avatarPattern,
      '#FF704F',
      now,
      now
    ]
  );

  const [created] = await pool.query(
    'SELECT * FROM anonymous_profiles WHERE identity_id = ?',
    [identityId]
  );
  return created[0];
}

function formatProfileRow(row, includeChangeLimits = false) {
  if (!row) return null;
  const obj = {
    displayName: row.display_name,
    username: row.username,
    bio: row.bio || '',
    quote: row.quote || '',
    mood: row.mood || 'Reflective',
    avatarTheme: row.avatar_theme || 'midnight',
    avatarPattern: row.avatar_pattern || 'orb',
    avatarAccent: row.avatar_accent || '#FF704F',
    isPublic: Boolean(row.is_public),
    allowSharing: Boolean(row.allow_sharing),
    allowMoments: Boolean(row.allow_moments),
    showAchievements: row.show_achievements === undefined ? true : Boolean(row.show_achievements),
    isSuspended: Boolean(row.is_suspended),
    memberSince: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
  if (includeChangeLimits) {
    obj.usernameChangesCount = Number(row.username_changes_count || 0);
    obj.lastUsernameChangeAt = Number(row.last_username_change_at || 0);
    obj.preferredLanguage = row.preferred_language || null;
  }
  return obj;
}

/**
 * Compute authentic social stats, Story Behind This Soul, and Emotional Journey from real DB records.
 */
async function computeSoulJourneyAndStats(identityId, { publicOnly = false } = {}) {
  const echoWhere = publicOnly ? 'author_id = ? AND reported = 0' : 'author_id = ?';
  const [userEchoes] = await pool.query(
    `SELECT id, category, themeId, likes, shares, timestamp, message, name
     FROM echoes
     WHERE ${echoWhere}
     ORDER BY timestamp DESC`,
    [identityId]
  );

  const echoesCount = userEchoes.length;
  const echoIds = userEchoes.map(e => e.id);

  // Reflections written by user (only active, non-deleted, non-hidden)
  const [refRow] = await pool.query(
    'SELECT COUNT(*) as cnt FROM comments WHERE author_id = ? AND COALESCE(is_deleted, 0) = 0 AND is_hidden = 0',
    [identityId]
  );
  const reflectionsCount = Number(refRow[0]?.cnt || 0);

  // Sum likes + shares on user's echoes
  let totalLikesReceived = 0;
  let totalSharesReceived = 0;
  for (const e of userEchoes) {
    totalLikesReceived += Number(e.likes || 0);
    totalSharesReceived += Number(e.shares || 0);
  }

  // Count comments from strangers on user's echoes
  let commentsReceived = 0;
  if (echoIds.length > 0) {
    const [cr] = await pool.query(
      `SELECT COUNT(*) as cnt FROM comments
       WHERE echo_id IN (?) AND (author_id IS NULL OR author_id != ?) AND COALESCE(is_deleted, 0) = 0 AND is_hidden = 0`,
      [echoIds, identityId]
    );
    commentsReceived = Number(cr[0]?.cnt || 0);
  }

  // Count reactions received on user's comments
  let commentReactionsReceived = 0;
  const [rxRecRow] = await pool.query(
    `SELECT COUNT(*) as cnt FROM comment_reactions cr
     JOIN comments c ON cr.comment_id = c.id
     WHERE c.author_id = ? AND cr.identity_id != ?`,
    [identityId, identityId]
  ).catch(() => [[{ cnt: 0 }]]);
  commentReactionsReceived = Number(rxRecRow[0]?.cnt || 0);

  const connectionsCount = totalLikesReceived + totalSharesReceived + commentsReceived + commentReactionsReceived;

  // Bookmarks & unread notifications (private only)
  let bookmarksCount = 0;
  let unreadNotifications = 0;
  if (!publicOnly) {
    const [bmRow] = await pool.query('SELECT COUNT(*) as cnt FROM bookmarks WHERE identity_id = ?', [identityId]);
    bookmarksCount = Number(bmRow[0]?.cnt || 0);
    const [notifRow] = await pool.query(
      'SELECT COUNT(*) as cnt FROM notifications WHERE recipient_id = ? AND is_read = 0',
      [identityId]
    );
    unreadNotifications = Number(notifRow[0]?.cnt || 0);
  }

  // Story & Journey calculations strictly from real data
  const catCounts = {};
  const themeCounts = {};
  const now = Date.now();
  const monthAgo = now - 30 * 24 * 60 * 60 * 1000;
  let echoesThisMonth = 0;

  for (const e of userEchoes) {
    if (e.category) catCounts[e.category] = (catCounts[e.category] || 0) + 1;
    if (e.themeId) themeCounts[e.themeId] = (themeCounts[e.themeId] || 0) + 1;
    if (Number(e.timestamp) >= monthAgo) echoesThisMonth++;
  }

  const topCategoryEntry = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0] || null;
  const topThemeEntry = Object.entries(themeCounts).sort((a, b) => b[1] - a[1])[0] || null;

  // Weekly & 14-day activity buckets (echoes + reflections combined for personal, echoes only for public)
  const [userCommentTimes] = publicOnly
    ? [[]]
    : await pool.query(
        'SELECT timestamp FROM comments WHERE author_id = ? AND COALESCE(is_deleted, 0) = 0 AND timestamp >= ?',
        [identityId, now - 14 * 24 * 60 * 60 * 1000]
      );

  const dayMap = {};
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(now - d * 24 * 60 * 60 * 1000);
    const key = dt.toISOString().slice(0, 10);
    dayMap[key] = { date: key, label: dt.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1), echoes: 0, reflections: 0, total: 0 };
  }

  for (const e of userEchoes) {
    const k = new Date(Number(e.timestamp)).toISOString().slice(0, 10);
    if (dayMap[k]) {
      dayMap[k].echoes++;
      dayMap[k].total++;
    }
  }
  for (const c of userCommentTimes) {
    const k = new Date(Number(c.timestamp)).toISOString().slice(0, 10);
    if (dayMap[k]) {
      dayMap[k].reflections++;
      dayMap[k].total++;
    }
  }

  const dailyActivity = Object.values(dayMap);
  const echoesThisWeek = dailyActivity.slice(-7).reduce((sum, d) => sum + d.echoes, 0);
  const reflectionsThisWeek = dailyActivity.slice(-7).reduce((sum, d) => sum + d.reflections, 0);

  const timelineEchoes = userEchoes.slice(0, 6).map(e => ({
    id: e.id,
    name: e.name || 'To: The Universe',
    category: e.category,
    themeId: e.themeId,
    snippet: (e.message || '').slice(0, 110),
    timestamp: Number(e.timestamp),
    likes: Number(e.likes || 0)
  }));

  return {
    stats: {
      echoes: echoesCount,
      reflections: reflectionsCount,
      connections: connectionsCount,
      likesReceived: totalLikesReceived,
      sharesReceived: totalSharesReceived,
      repliesReceived: commentsReceived,
      bookmarks: bookmarksCount,
      unreadNotifications
    },
    journey: {
      echoesThisMonth,
      echoesThisWeek,
      reflectionsThisWeek,
      topCategory: topCategoryEntry ? { id: topCategoryEntry[0], count: topCategoryEntry[1] } : null,
      topTheme: topThemeEntry ? { id: topThemeEntry[0], count: topThemeEntry[1] } : null,
      categoryBreakdown: catCounts,
      dailyActivity,
      timelineEchoes
    }
  };
}

/**
 * Check if a username is valid and available
 */
export async function checkUsernameAvailability(rawUsername, excludeIdentityId = null) {
  const username = normalizeUsernameInput(rawUsername);
  if (!username || username.length < 3 || username.length > 24) {
    return { available: false, valid: false, error: 'Username must be 3–24 characters.' };
  }
  if (!/^[a-z0-9_]+$/.test(username)) {
    return { available: false, valid: false, error: 'Only lowercase letters, numbers, and underscores (_) allowed.' };
  }
  if (RESERVED_USERNAMES.has(username)) {
    return { available: false, valid: false, error: 'This username is reserved for the sanctuary.' };
  }

  const [rows] = await pool.query(
    'SELECT identity_id FROM anonymous_profiles WHERE username = ?',
    [username]
  );
  if (rows && rows.length > 0 && rows[0].identity_id !== excludeIdentityId) {
    return { available: false, valid: true, error: 'This @username is already claimed by another soul.' };
  }

  return { available: true, valid: true, username };
}

/**
 * Get authenticated user's full profile bundle (profile, real stats, moments, journey, achievements)
 */
export async function getMyEchoProfileBundle(identityId) {
  const profileRow = await ensureProfileForIdentity(identityId);
  const { stats, journey } = await computeSoulJourneyAndStats(identityId, { publicOnly: false });
  const moments = await getMyEchoMoments(identityId);
  const achievements = await evaluateAndGetAchievements(identityId, { publicOnly: false });

  return {
    profile: formatProfileRow(profileRow, true),
    stats,
    journey,
    moments,
    achievements
  };
}

/**
 * Update authenticated user's profile with strict validation & rate limiting
 */
export async function updateMyEchoProfile(identityId, payload = {}) {
  const currentRow = await ensureProfileForIdentity(identityId);
  const now = Date.now();

  const nextDisplayName = payload.displayName !== undefined
    ? sanitizeProfileText(payload.displayName, 40)
    : currentRow.display_name;

  if (!nextDisplayName || nextDisplayName.length < 2) {
    return { success: false, status: 400, error: 'Display name must be at least 2 characters.' };
  }

  let nextUsername = currentRow.username;
  let nextChangesCount = Number(currentRow.username_changes_count || 0);
  let nextLastChangeAt = Number(currentRow.last_username_change_at || 0);

  if (payload.username !== undefined) {
    const normalized = normalizeUsernameInput(payload.username);
    if (normalized !== currentRow.username) {
      const check = await checkUsernameAvailability(normalized, identityId);
      if (!check.valid) {
        return { success: false, status: 400, error: check.error };
      }
      if (!check.available) {
        return { success: false, status: 409, error: check.error };
      }
      // Reasonable username change limit: max 3 changes within any 24h rolling window
      const dayAgo = now - 24 * 60 * 60 * 1000;
      if (nextLastChangeAt > dayAgo && nextChangesCount >= 3) {
        return {
          success: false,
          status: 429,
          error: 'Username change limit reached (3 changes per 24h). Please rest awhile before changing again.'
        };
      }
      nextChangesCount = nextLastChangeAt > dayAgo ? nextChangesCount + 1 : 1;
      nextLastChangeAt = now;
      nextUsername = normalized;
    }
  }

  const nextBio = payload.bio !== undefined ? sanitizeProfileText(payload.bio, 180) : (currentRow.bio || '');
  const nextQuote = payload.quote !== undefined ? sanitizeProfileText(payload.quote, 160) : (currentRow.quote || '');
  const nextMood = payload.mood !== undefined && PROFILE_MOODS_LIST.includes(payload.mood)
    ? payload.mood
    : (currentRow.mood || 'Reflective');
  const nextAvatarTheme = payload.avatarTheme !== undefined && AVATAR_THEMES_LIST.includes(payload.avatarTheme)
    ? payload.avatarTheme
    : (currentRow.avatar_theme || 'midnight');
  const nextAvatarPattern = payload.avatarPattern !== undefined && AVATAR_PATTERNS_LIST.includes(payload.avatarPattern)
    ? payload.avatarPattern
    : (currentRow.avatar_pattern || 'orb');

  let nextAccent = currentRow.avatar_accent || '#FF704F';
  if (typeof payload.avatarAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(payload.avatarAccent.trim())) {
    nextAccent = payload.avatarAccent.trim();
  }

  const nextIsPublic = payload.isPublic !== undefined ? (payload.isPublic ? 1 : 0) : currentRow.is_public;
  const nextAllowSharing = payload.allowSharing !== undefined ? (payload.allowSharing ? 1 : 0) : currentRow.allow_sharing;
  const nextAllowMoments = payload.allowMoments !== undefined ? (payload.allowMoments ? 1 : 0) : currentRow.allow_moments;
  const nextShowAchievements = payload.showAchievements !== undefined ? (payload.showAchievements ? 1 : 0) : (currentRow.show_achievements ?? 1);
  const SUPPORTED_LANGS = new Set(['en', 'zh-CN', 'hi', 'es', 'ar', 'fr', 'bn', 'pt-BR', 'id', 'ur', 'de', 'ru', 'ja', 'ko', 'it']);
  const nextPreferredLanguage =
    typeof payload.preferredLanguage === 'string' && SUPPORTED_LANGS.has(payload.preferredLanguage.trim())
      ? payload.preferredLanguage.trim()
      : (currentRow.preferred_language || null);

  await pool.query(
    `UPDATE anonymous_profiles
     SET display_name = ?, username = ?, bio = ?, quote = ?, mood = ?,
         avatar_theme = ?, avatar_pattern = ?, avatar_accent = ?,
         is_public = ?, allow_sharing = ?, allow_moments = ?, show_achievements = ?,
         preferred_language = ?,
         username_changes_count = ?, last_username_change_at = ?, updated_at = ?
     WHERE identity_id = ?`,
    [
      nextDisplayName, nextUsername, nextBio, nextQuote, nextMood,
      nextAvatarTheme, nextAvatarPattern, nextAccent,
      nextIsPublic, nextAllowSharing, nextAllowMoments, nextShowAchievements,
      nextPreferredLanguage,
      nextChangesCount, nextLastChangeAt, now,
      identityId
    ]
  );

  const [updated] = await pool.query('SELECT * FROM anonymous_profiles WHERE identity_id = ?', [identityId]);
  return { success: true, profile: formatProfileRow(updated[0], true) };
}

/**
 * Get public profile by @username (Zero private info, obeys privacy controls, blocks/mutes & suspension strictly)
 */
export async function getPublicProfileByUsername(rawUsername, viewerIdentityId = null) {
  const username = normalizeUsernameInput(rawUsername);
  if (!username) return { found: false };

  const [rows] = await pool.query('SELECT * FROM anonymous_profiles WHERE username = ?', [username]);
  if (!rows || rows.length === 0) {
    return { found: false };
  }

  const row = rows[0];
  const safeMinimalHeader = {
    displayName: row.display_name,
    username: row.username,
    avatarTheme: row.avatar_theme || 'midnight',
    avatarPattern: row.avatar_pattern || 'orb',
    avatarAccent: row.avatar_accent || '#FF704F'
  };

  if (row.is_suspended) {
    return {
      found: true,
      restricted: true,
      reason: 'suspended',
      profile: safeMinimalHeader
    };
  }

  // Enforce bidirectional block cleanly without leaking blocker identity
  let viewerMuted = false;
  if (viewerIdentityId && viewerIdentityId !== row.identity_id) {
    const blocked = await isBlockedBetween(row.identity_id, viewerIdentityId);
    if (blocked) {
      return {
        found: true,
        restricted: true,
        reason: 'unavailable',
        profile: safeMinimalHeader
      };
    }
    const { mutedByMe } = await getBlockAndMuteSets(viewerIdentityId);
    viewerMuted = mutedByMe.has(row.identity_id);
  }

  if (!row.allow_sharing) {
    return {
      found: true,
      restricted: true,
      reason: 'sharing_disabled',
      profile: safeMinimalHeader
    };
  }

  if (!row.is_public) {
    return {
      found: true,
      restricted: true,
      reason: 'private_profile',
      profile: {
        ...safeMinimalHeader,
        mood: row.mood || 'Reflective',
        memberSince: Number(row.created_at)
      }
    };
  }

  const identityId = row.identity_id;
  const { stats, journey } = await computeSoulJourneyAndStats(identityId, { publicOnly: true });

  // Fetch public Echoes only (never reported, never Saved Echoes, never author_id!)
  const [posts] = await pool.query(
    `SELECT e.id, e.name, e.category, e.message, e.image, e.likes, e.shares, e.themeId, e.timestamp,
            (SELECT COUNT(*) FROM comments c WHERE c.echo_id = e.id AND c.is_hidden = 0 AND COALESCE(c.is_deleted, 0) = 0) as commentsCount
     FROM echoes e
     WHERE e.author_id = ? AND e.reported = 0
     ORDER BY e.timestamp DESC
     LIMIT 50`,
    [identityId]
  );

  // Fetch public active Echo Moments if enabled & not muted by viewer & not hidden by Guardian
  let moments = [];
  if (row.allow_moments && !viewerMuted) {
    const now = Date.now();
    const [mRows] = await pool.query(
      `SELECT id, moment_type, text, gradient_id, mood_icon, animation_style, created_at, expires_at
       FROM echo_moments
       WHERE identity_id = ? AND is_public = 1 AND COALESCE(is_hidden, 0) = 0 AND expires_at > ?
       ORDER BY created_at DESC`,
      [identityId, now]
    );
    moments = await enrichMomentsWithReactions(mRows, viewerIdentityId, false);
  }

  // Publicly chosen badges only (if show_achievements === 1)
  let achievements = [];
  if (row.show_achievements === undefined || row.show_achievements) {
    achievements = await evaluateAndGetAchievements(identityId, { publicOnly: true });
  }

  const isOwnProfile = Boolean(viewerIdentityId && viewerIdentityId === identityId);

  return {
    found: true,
    restricted: false,
    viewerMuted,
    isOwnProfile,
    canInteract: Boolean(viewerIdentityId && !isOwnProfile),
    profile: {
      displayName: row.display_name,
      username: row.username,
      bio: row.bio || '',
      quote: row.quote || '',
      mood: row.mood || 'Reflective',
      avatarTheme: row.avatar_theme || 'midnight',
      avatarPattern: row.avatar_pattern || 'orb',
      avatarAccent: row.avatar_accent || '#FF704F',
      allowMoments: Boolean(row.allow_moments),
      showAchievements: row.show_achievements === undefined ? true : Boolean(row.show_achievements),
      memberSince: Number(row.created_at)
    },
    stats: {
      echoes: stats.echoes,
      reflections: stats.reflections,
      connections: stats.connections
    },
    journey: {
      echoesThisMonth: journey.echoesThisMonth,
      topCategory: journey.topCategory,
      topTheme: journey.topTheme,
      timelineEchoes: journey.timelineEchoes
    },
    moments,
    achievements,
    echoes: posts.map(p => ({
      id: p.id,
      name: p.name,
      category: p.category,
      message: p.message,
      image: p.image || '',
      likes: Number(p.likes || 0),
      shares: Number(p.shares || 0),
      commentsCount: Number(p.commentsCount || 0),
      themeId: p.themeId,
      timestamp: Number(p.timestamp),
      canConnect: Boolean(!isOwnProfile)
    }))
  };
}

/**
 * Get active (non-expired) Echo Moments for authenticated owner, enriched with reaction breakdowns
 */
export async function getMyEchoMoments(identityId) {
  const now = Date.now();
  // Clean up expired moments and their reactions/notifications opportunistically
  await pool.query('DELETE FROM moment_reactions WHERE moment_id IN (SELECT id FROM echo_moments WHERE expires_at <= ?)', [now]).catch(() => {});
  await pool.query('DELETE FROM echo_moments WHERE expires_at <= ?', [now]).catch(() => {});

  const [rows] = await pool.query(
    `SELECT id, moment_type, text, gradient_id, mood_icon, animation_style, is_public, created_at, expires_at
     FROM echo_moments
     WHERE identity_id = ? AND COALESCE(is_hidden, 0) = 0 AND expires_at > ?
     ORDER BY created_at DESC`,
    [identityId, now]
  );

  return enrichMomentsWithReactions(rows, identityId, true);
}

/**
 * Create a new 24-hour Echo Moment
 */
export async function createEchoMoment(identityId, payload = {}) {
  const text = sanitizeProfileText(payload.text || '', 280);
  if (!text) {
    return { success: false, status: 400, error: 'Please write a short moment before sharing.' };
  }

  const momentType = VALID_MOMENT_TYPES.includes(payload.momentType) ? payload.momentType : 'A Thought';
  const gradientId = AVATAR_THEMES_LIST.includes(payload.gradientId) ? payload.gradientId : 'midnight';
  const animationStyle = VALID_MOMENT_ANIMATIONS.includes(payload.animationStyle) ? payload.animationStyle : 'float';
  const moodIcon = typeof payload.moodIcon === 'string' ? payload.moodIcon.trim().slice(0, 8) || '🌙' : '🌙';
  const isPublic = payload.isPublic !== undefined ? (payload.isPublic ? 1 : 0) : 1;

  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60 * 1000;
  const id = `moment-${now}-${Math.floor(1000 + Math.random() * 9000)}`;

  await pool.query(
    `INSERT INTO echo_moments (id, identity_id, moment_type, text, gradient_id, mood_icon, animation_style, is_public, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, identityId, momentType, text, gradientId, moodIcon, animationStyle, isPublic, now, expiresAt]
  );

  return {
    success: true,
    moment: {
      id,
      momentType,
      text,
      gradientId,
      moodIcon,
      animationStyle,
      isPublic: Boolean(isPublic),
      createdAt: now,
      expiresAt
    }
  };
}

/**
 * Delete an Echo Moment strictly verified for its author (403 on unauthorized)
 */
export async function deleteEchoMomentByOwner(identityId, momentId) {
  const [rows] = await pool.query('SELECT identity_id FROM echo_moments WHERE id = ?', [momentId]);
  if (!rows || rows.length === 0) {
    return { success: false, notFound: true, error: 'Echo Moment not found' };
  }
  if (rows[0].identity_id !== identityId) {
    return { success: false, unauthorized: true, error: 'Forbidden: Only the creator can delete this Moment' };
  }
  await pool.query('DELETE FROM echo_moments WHERE id = ? AND identity_id = ?', [momentId, identityId]);
  return { success: true, id: momentId };
}

/**
 * Securely regenerate identity secret while preserving published Echoes, profile, and history.
 * Invalidates the previous recovery key immediately.
 */
export async function regenerateIdentitySecret(identityId) {
  const newSecret = crypto.randomBytes(24).toString('hex');
  const salt = crypto.randomBytes(16).toString('hex');
  const secretHash = crypto.createHash('sha256').update(newSecret + salt).digest('hex');

  const [result] = await pool.query(
    'UPDATE anonymous_identities SET secret_hash = ?, salt = ?, last_seen = ? WHERE id = ?',
    [secretHash, salt, Date.now(), identityId]
  );

  if (!result || result.affectedRows === 0) {
    return { success: false, error: 'Identity not found' };
  }

  return { success: true, identityId, identitySecret: newSecret };
}

// =====================================================================
// PRIORITY 1: BLOCK AND MUTE ANONYMOUS USERS
// =====================================================================

export async function getBlockAndMuteSets(identityId) {
  const blockedByMe = new Set();
  const blockedMe = new Set();
  const mutedByMe = new Set();
  if (!identityId) return { blockedByMe, blockedMe, mutedByMe };

  const [blocks] = await pool.query(
    'SELECT blocker_id, blocked_id FROM user_blocks WHERE blocker_id = ? OR blocked_id = ?',
    [identityId, identityId]
  ).catch(() => [[]]);

  for (const b of blocks) {
    if (b.blocker_id === identityId) blockedByMe.add(b.blocked_id);
    if (b.blocked_id === identityId) blockedMe.add(b.blocker_id);
  }

  const [mutes] = await pool.query(
    'SELECT muted_id FROM user_mutes WHERE muter_id = ?',
    [identityId]
  ).catch(() => [[]]);

  for (const m of mutes) {
    mutedByMe.add(m.muted_id);
  }

  return { blockedByMe, blockedMe, mutedByMe };
}

export async function isBlockedBetween(identityA, identityB) {
  if (!identityA || !identityB || identityA === identityB) return false;
  const [rows] = await pool.query(
    'SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1',
    [identityA, identityB, identityB, identityA]
  );
  return rows && rows.length > 0;
}

/**
 * Safely resolve another user's identity_id on the server from opaque UI targets.
 * Never accepts raw identityId from client requests.
 */
export async function resolveTargetIdentityId(callerId, { targetType, targetId }) {
  if (!targetType || !targetId) return { error: 'Target type and ID are required', status: 400 };
  const cleanId = String(targetId).trim();
  let targetIdentityId = null;

  if (targetType === 'profile') {
    const uname = normalizeUsernameInput(cleanId);
    const [rows] = await pool.query('SELECT identity_id FROM anonymous_profiles WHERE username = ?', [uname]);
    targetIdentityId = rows[0]?.identity_id || null;
  } else if (targetType === 'echo') {
    const [rows] = await pool.query('SELECT author_id FROM echoes WHERE id = ?', [cleanId]);
    targetIdentityId = rows[0]?.author_id || null;
  } else if (targetType === 'comment') {
    const [rows] = await pool.query('SELECT author_id FROM comments WHERE id = ?', [cleanId]);
    targetIdentityId = rows[0]?.author_id || null;
  } else if (targetType === 'moment') {
    const [rows] = await pool.query('SELECT identity_id FROM echo_moments WHERE id = ?', [cleanId]);
    targetIdentityId = rows[0]?.identity_id || null;
  } else if (targetType === 'connection') {
    const [rows] = await pool.query(
      'SELECT participant_a, participant_b FROM soul_connections WHERE token = ?',
      [cleanId]
    );
    if (rows[0]) {
      if (rows[0].participant_a === callerId) targetIdentityId = rows[0].participant_b;
      else if (rows[0].participant_b === callerId) targetIdentityId = rows[0].participant_a;
    }
  } else {
    return { error: 'Invalid target type', status: 400 };
  }

  if (!targetIdentityId) {
    return { error: 'This anonymous content does not have an addressable author.', status: 404 };
  }
  if (targetIdentityId === callerId) {
    return { error: 'You cannot perform this action on yourself.', status: 400 };
  }
  return { targetIdentityId };
}

export async function checkEchoBlockForInteraction(echoId, actorIdentityId) {
  if (!echoId || !actorIdentityId) return false;
  const [rows] = await pool.query('SELECT author_id FROM echoes WHERE id = ?', [echoId]);
  const echoAuthor = rows[0]?.author_id;
  if (!echoAuthor) return false;
  return isBlockedBetween(echoAuthor, actorIdentityId);
}

export async function checkCommentBlockForInteraction(commentId, actorIdentityId) {
  if (!commentId || !actorIdentityId) return false;
  const [rows] = await pool.query('SELECT author_id, echo_id FROM comments WHERE id = ?', [commentId]);
  const commAuthor = rows[0]?.author_id;
  if (commAuthor && await isBlockedBetween(commAuthor, actorIdentityId)) return true;
  if (rows[0]?.echo_id && await checkEchoBlockForInteraction(rows[0].echo_id, actorIdentityId)) return true;
  return false;
}

export async function blockUserByTarget(blockerId, { targetType, targetId }) {
  const resolved = await resolveTargetIdentityId(blockerId, { targetType, targetId });
  if (resolved.error) return { success: false, status: resolved.status, error: resolved.error };
  const blockedId = resolved.targetIdentityId;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const blockToken = `blk_${crypto.randomBytes(8).toString('hex')}`;
    const now = Date.now();

    await conn.query(
      `INSERT INTO user_blocks (id, blocker_id, blocked_id, created_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE created_at = created_at`,
      [blockToken, blockerId, blockedId, now]
    );

    // Disconnect existing Soul Connections between them immediately
    await conn.query(
      `UPDATE soul_connections
       SET status = 'disconnected', updated_at = ?
       WHERE status = 'active'
         AND ((participant_a = ? AND participant_b = ?) OR (participant_a = ? AND participant_b = ?))`,
      [now, blockerId, blockedId, blockedId, blockerId]
    );

    // Cancel pending Soul Connection requests between them
    await conn.query(
      `UPDATE soul_connection_requests
       SET status = 'cancelled', updated_at = ?
       WHERE status = 'pending'
         AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))`,
      [now, blockerId, blockedId, blockedId, blockerId]
    );

    await conn.commit();

    const [saved] = await pool.query(
      'SELECT id FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?',
      [blockerId, blockedId]
    );
    return { success: true, blockToken: saved[0]?.id || blockToken };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function unblockUserByToken(blockerId, blockToken) {
  const [rows] = await pool.query('SELECT id, blocker_id FROM user_blocks WHERE id = ?', [blockToken]);
  if (!rows || rows.length === 0) {
    return { success: false, status: 404, error: 'Block entry not found' };
  }
  if (rows[0].blocker_id !== blockerId) {
    return { success: false, status: 403, error: 'Forbidden: Only the blocker can unblock this soul' };
  }
  await pool.query('DELETE FROM user_blocks WHERE id = ? AND blocker_id = ?', [blockToken, blockerId]);
  return { success: true, token: blockToken };
}

export async function muteUserByTarget(muterId, { targetType, targetId }) {
  const resolved = await resolveTargetIdentityId(muterId, { targetType, targetId });
  if (resolved.error) return { success: false, status: resolved.status, error: resolved.error };
  const mutedId = resolved.targetIdentityId;

  const muteToken = `mut_${crypto.randomBytes(8).toString('hex')}`;
  await pool.query(
    `INSERT INTO user_mutes (id, muter_id, muted_id, created_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE created_at = created_at`,
    [muteToken, muterId, mutedId, Date.now()]
  );

  const [saved] = await pool.query(
    'SELECT id FROM user_mutes WHERE muter_id = ? AND muted_id = ?',
    [muterId, mutedId]
  );
  return { success: true, muteToken: saved[0]?.id || muteToken };
}

export async function unmuteUserByToken(muterId, muteToken) {
  const [rows] = await pool.query('SELECT id, muter_id FROM user_mutes WHERE id = ?', [muteToken]);
  if (!rows || rows.length === 0) {
    return { success: false, status: 404, error: 'Mute entry not found' };
  }
  if (rows[0].muter_id !== muterId) {
    return { success: false, status: 403, error: 'Forbidden: Only the muter can unmute this soul' };
  }
  await pool.query('DELETE FROM user_mutes WHERE id = ? AND muter_id = ?', [muteToken, muterId]);
  return { success: true, token: muteToken };
}

export async function getBlockedAndMutedList(identityId) {
  const [blockedRows] = await pool.query(
    `SELECT b.id as token, b.created_at as createdAt,
            p.display_name, p.username, p.avatar_theme, p.avatar_pattern, p.avatar_accent
     FROM user_blocks b
     LEFT JOIN anonymous_profiles p ON b.blocked_id = p.identity_id
     WHERE b.blocker_id = ?
     ORDER BY b.created_at DESC`,
    [identityId]
  );

  const [mutedRows] = await pool.query(
    `SELECT m.id as token, m.created_at as createdAt,
            p.display_name, p.username, p.avatar_theme, p.avatar_pattern, p.avatar_accent
     FROM user_mutes m
     LEFT JOIN anonymous_profiles p ON m.muted_id = p.identity_id
     WHERE m.muter_id = ?
     ORDER BY m.created_at DESC`,
    [identityId]
  );

  const mapRow = (r) => ({
    token: r.token,
    displayName: r.display_name || 'Anonymous Soul',
    username: r.username || null,
    avatarTheme: r.avatar_theme || 'midnight',
    avatarPattern: r.avatar_pattern || 'orb',
    avatarAccent: r.avatar_accent || '#FF704F',
    createdAt: Number(r.createdAt)
  });

  return {
    blocked: blockedRows.map(mapRow),
    muted: mutedRows.map(mapRow)
  };
}

// =====================================================================
// PRIORITY 2: REPORT PUBLIC PROFILES & ECHO MOMENTS + GUARDIAN PORTAL
// =====================================================================

const ALLOWED_REPORT_CATEGORIES = [
  'Harassment or Bullying',
  'Inappropriate Content',
  'Spam or Advertising',
  'Impersonation',
  'Threatening or Harmful Content',
  'Privacy Violation',
  'Other'
];

export async function reportPublicProfile(username, reporterId, reason, details = '') {
  const cleanUser = normalizeUsernameInput(username);
  if (!cleanUser) return { success: false, status: 400, error: 'Profile handle is required.' };
  const cleanReason = ALLOWED_REPORT_CATEGORIES.includes(reason) ? reason : 'Other';

  const [profRows] = await pool.query(
    'SELECT identity_id, username FROM anonymous_profiles WHERE username = ?',
    [cleanUser]
  );
  if (!profRows || profRows.length === 0) {
    return { success: false, status: 404, error: 'Profile not found.' };
  }

  const targetIdentityId = profRows[0].identity_id;
  if (reporterId && reporterId === targetIdentityId) {
    return { success: false, status: 400, error: 'You cannot report your own profile.' };
  }

  const repId = `prep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  await pool.query(
    `INSERT INTO profile_reports (id, target_identity_id, target_username, reporter_id, reason, details, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [repId, targetIdentityId, profRows[0].username, reporterId || null, cleanReason, sanitizeProfileText(details, 400), Date.now()]
  );

  // Flag for Guardian review only — never auto-suspend
  await pool.query(
    'UPDATE anonymous_profiles SET is_reported = 1, report_count = report_count + 1 WHERE identity_id = ?',
    [targetIdentityId]
  );

  return { success: true, message: 'Thank you for keeping Echoes safe. A Guardian will review this profile carefully.' };
}

export async function reportEchoMoment(momentId, reporterId, reason, details = '') {
  if (!momentId) return { success: false, status: 400, error: 'Moment ID is required.' };
  const cleanReason = ALLOWED_REPORT_CATEGORIES.includes(reason) ? reason : 'Other';

  const [mRows] = await pool.query(
    'SELECT id, identity_id FROM echo_moments WHERE id = ?',
    [momentId]
  );
  if (!mRows || mRows.length === 0) {
    return { success: false, status: 404, error: 'Echo Moment not found or has already expired.' };
  }

  const targetIdentityId = mRows[0].identity_id;
  if (reporterId && reporterId === targetIdentityId) {
    return { success: false, status: 400, error: 'You cannot report your own Echo Moment.' };
  }

  const repId = `mrep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  await pool.query(
    `INSERT INTO echo_moment_reports (id, moment_id, target_identity_id, reporter_id, reason, details, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [repId, momentId, targetIdentityId, reporterId || null, cleanReason, sanitizeProfileText(details, 400), Date.now()]
  );

  // Flag for Guardian review only — never auto-ban
  await pool.query(
    'UPDATE echo_moments SET is_reported = 1, report_count = report_count + 1 WHERE id = ?',
    [momentId]
  );

  return { success: true, message: 'Thank you. This Echo Moment has been flagged for Guardian review.' };
}

export async function getAdminProfileReports(filter = 'all') {
  let sql = `
    SELECT pr.id, pr.target_username, pr.reason, pr.details, pr.status, pr.created_at,
           p.display_name, p.bio, p.is_suspended, p.is_reported, p.report_count
    FROM profile_reports pr
    LEFT JOIN anonymous_profiles p ON pr.target_identity_id = p.identity_id
  `;
  if (filter === 'pending') {
    sql += " WHERE pr.status = 'pending'";
  }
  sql += ' ORDER BY pr.created_at DESC LIMIT 100';
  const [rows] = await pool.query(sql);

  return rows.map(r => ({
    id: r.id,
    username: r.target_username,
    displayName: r.display_name || r.target_username,
    bio: r.bio || '',
    reason: r.reason,
    details: r.details || '',
    status: r.status,
    isSuspended: Boolean(r.is_suspended),
    reportCount: Number(r.report_count || 1),
    createdAt: Number(r.created_at)
  }));
}

export async function handleAdminProfileAction(username, action) {
  const cleanUser = normalizeUsernameInput(username);
  if (!cleanUser) return { success: false, error: 'Username is required' };

  if (action === 'suspend') {
    await pool.query('UPDATE anonymous_profiles SET is_suspended = 1 WHERE username = ?', [cleanUser]);
    await pool.query("UPDATE profile_reports SET status = 'action_taken' WHERE target_username = ?", [cleanUser]);
    await logAdminAction('suspend_profile', `@${cleanUser}`, `Suspended public profile @${cleanUser}`);
  } else if (action === 'restore') {
    await pool.query('UPDATE anonymous_profiles SET is_suspended = 0, is_reported = 0, report_count = 0 WHERE username = ?', [cleanUser]);
    await pool.query("UPDATE profile_reports SET status = 'reviewed' WHERE target_username = ?", [cleanUser]);
    await logAdminAction('restore_profile', `@${cleanUser}`, `Restored profile @${cleanUser}`);
  } else if (action === 'dismiss') {
    await pool.query('UPDATE anonymous_profiles SET is_reported = 0, report_count = 0 WHERE username = ?', [cleanUser]);
    await pool.query("UPDATE profile_reports SET status = 'dismissed' WHERE target_username = ?", [cleanUser]);
    await logAdminAction('dismiss_profile_reports', `@${cleanUser}`, `Dismissed reports for @${cleanUser}`);
  } else if (action === 'review') {
    await pool.query("UPDATE profile_reports SET status = 'reviewed' WHERE target_username = ? AND status = 'pending'", [cleanUser]);
    await logAdminAction('review_profile', `@${cleanUser}`, `Marked reports reviewed for @${cleanUser}`);
  } else {
    return { success: false, error: 'Unsupported moderation action' };
  }

  return { success: true, username: cleanUser, action };
}

export async function getAdminMomentReports(filter = 'all') {
  let sql = `
    SELECT mr.id, mr.moment_id, mr.reason, mr.details, mr.status, mr.created_at,
           m.moment_type, m.text, m.mood_icon, m.is_hidden, m.report_count, m.expires_at,
           p.username as author_username
    FROM echo_moment_reports mr
    LEFT JOIN echo_moments m ON mr.moment_id = m.id
    LEFT JOIN anonymous_profiles p ON mr.target_identity_id = p.identity_id
  `;
  if (filter === 'pending') {
    sql += " WHERE mr.status = 'pending'";
  }
  sql += ' ORDER BY mr.created_at DESC LIMIT 100';
  const [rows] = await pool.query(sql);

  return rows.map(r => ({
    id: r.id,
    momentId: r.moment_id,
    momentType: r.moment_type || 'Expired Moment',
    text: r.text || '[Moment expired or removed]',
    moodIcon: r.mood_icon || '🌙',
    authorUsername: r.author_username || null,
    isHidden: Boolean(r.is_hidden),
    reportCount: Number(r.report_count || 1),
    reason: r.reason,
    details: r.details || '',
    status: r.status,
    createdAt: Number(r.created_at)
  }));
}

export async function handleAdminMomentAction(momentId, action) {
  if (!momentId) return { success: false, error: 'Moment ID is required' };

  if (action === 'hide') {
    await pool.query('UPDATE echo_moments SET is_hidden = 1 WHERE id = ?', [momentId]);
    await pool.query("UPDATE echo_moment_reports SET status = 'action_taken' WHERE moment_id = ?", [momentId]);
    await logAdminAction('hide_moment', momentId, `Hidden Echo Moment #${momentId}`);
  } else if (action === 'restore') {
    await pool.query('UPDATE echo_moments SET is_hidden = 0, is_reported = 0, report_count = 0 WHERE id = ?', [momentId]);
    await pool.query("UPDATE echo_moment_reports SET status = 'reviewed' WHERE moment_id = ?", [momentId]);
    await logAdminAction('restore_moment', momentId, `Restored Echo Moment #${momentId}`);
  } else if (action === 'dismiss') {
    await pool.query('UPDATE echo_moments SET is_reported = 0, report_count = 0 WHERE id = ?', [momentId]);
    await pool.query("UPDATE echo_moment_reports SET status = 'dismissed' WHERE moment_id = ?", [momentId]);
    await logAdminAction('dismiss_moment_reports', momentId, `Dismissed reports for Moment #${momentId}`);
  } else if (action === 'delete') {
    await pool.query('DELETE FROM moment_reactions WHERE moment_id = ?', [momentId]).catch(() => {});
    await pool.query('DELETE FROM echo_moments WHERE id = ?', [momentId]);
    await pool.query("UPDATE echo_moment_reports SET status = 'action_taken' WHERE moment_id = ?", [momentId]);
    await logAdminAction('delete_moment', momentId, `Permanently removed Echo Moment #${momentId}`);
  } else if (action === 'review') {
    await pool.query("UPDATE echo_moment_reports SET status = 'reviewed' WHERE moment_id = ? AND status = 'pending'", [momentId]);
    await logAdminAction('review_moment', momentId, `Reviewed Echo Moment #${momentId}`);
  } else {
    return { success: false, error: 'Unsupported moderation action' };
  }

  return { success: true, momentId, action };
}

// =====================================================================
// PRIORITY 4: SOUL CONNECTIONS & SUPPORTIVE ANONYMOUS MESSAGING
// =====================================================================

export async function sendSoulConnectionRequest(senderId, { echoId, introMessage = '' }) {
  if (!echoId) return { success: false, status: 400, error: 'Origin Echo is required.' };

  const [echoRows] = await pool.query('SELECT id, author_id, message FROM echoes WHERE id = ?', [echoId]);
  if (!echoRows || echoRows.length === 0) {
    return { success: false, status: 404, error: 'Echo not found.' };
  }
  const recipientId = echoRows[0].author_id;
  if (!recipientId) {
    return { success: false, status: 400, error: 'This archived whisper cannot receive new connection requests.' };
  }
  if (recipientId === senderId) {
    return { success: false, status: 400, error: 'You cannot connect with your own Echo.' };
  }

  // Enforce bidirectional Block protection
  if (await isBlockedBetween(senderId, recipientId)) {
    return { success: false, status: 403, error: 'Unable to send a connection request at this time.' };
  }

  // Check if active or previously disconnected Soul Connection exists
  const [existingConn] = await pool.query(
    `SELECT token, status FROM soul_connections
     WHERE ((participant_a = ? AND participant_b = ?) OR (participant_a = ? AND participant_b = ?))
     ORDER BY updated_at DESC
     LIMIT 1`,
    [senderId, recipientId, recipientId, senderId]
  );
  if (existingConn && existingConn.length > 0) {
    if (existingConn[0].status === 'active') {
      return { success: false, status: 409, error: 'You already share a Soul Connection with this person.' };
    }
    if (existingConn[0].status === 'disconnected') {
      return { success: false, status: 403, error: 'Connection with this soul is unavailable.' };
    }
  }

  // Check pending request duplicate
  const [existingReq] = await pool.query(
    `SELECT id FROM soul_connection_requests
     WHERE status = 'pending'
       AND ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?))
     LIMIT 1`,
    [senderId, recipientId, recipientId, senderId]
  );
  if (existingReq && existingReq.length > 0) {
    return { success: false, status: 409, error: 'A Soul Connection request is already pending between you.' };
  }

  // Anti-spam check: cooldown after decline (24h) + hourly request flood cap (max 10/hr)
  const now = Date.now();
  const [recentDeclined] = await pool.query(
    `SELECT id FROM soul_connection_requests
     WHERE sender_id = ? AND recipient_id = ? AND status = 'declined' AND updated_at > ?
     LIMIT 1`,
    [senderId, recipientId, now - 24 * 60 * 60 * 1000]
  );
  if (recentDeclined && recentDeclined.length > 0) {
    return { success: false, status: 429, error: 'Please respect boundaries before sending another request to this soul.' };
  }

  const [hourlyCount] = await pool.query(
    'SELECT COUNT(*) as cnt FROM soul_connection_requests WHERE sender_id = ? AND created_at > ?',
    [senderId, now - 60 * 60 * 1000]
  );
  if (Number(hourlyCount[0]?.cnt || 0) >= 10) {
    return { success: false, status: 429, error: 'Connection request limit reached. Please pause awhile.' };
  }

  const requestId = `creq_${crypto.randomBytes(8).toString('hex')}`;
  const cleanIntro = sanitizeProfileText(introMessage, 280);

  await pool.query(
    `INSERT INTO soul_connection_requests (id, sender_id, recipient_id, echo_id, intro_message, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [requestId, senderId, recipientId, echoId, cleanIntro, now, now]
  );

  // Notify recipient anonymously (honors mute & block inside createNotification)
  await createNotification(
    recipientId,
    senderId,
    'soul_connection_request',
    echoId,
    requestId,
    cleanIntro ? `Someone felt connected to your Echo: "${cleanIntro.slice(0, 80)}"` : `A stranger wants to connect through your Echo.`
  );

  return { success: true, requestId };
}

export async function getMySoulConnections(identityId) {
  const { blockedByMe, blockedMe } = await getBlockAndMuteSets(identityId);
  const blockedSet = new Set([...blockedByMe, ...blockedMe]);

  // Active mutual connections
  const [connRows] = await pool.query(
    `SELECT sc.token, sc.participant_a, sc.participant_b, sc.origin_echo_id, sc.status, sc.created_at, sc.updated_at,
            e.message as originMessage, e.name as originRecipient, e.category as originCategory, e.themeId as originThemeId
     FROM soul_connections sc
     LEFT JOIN echoes e ON sc.origin_echo_id = e.id
     WHERE sc.status = 'active' AND (sc.participant_a = ? OR sc.participant_b = ?)
     ORDER BY sc.updated_at DESC`,
    [identityId, identityId]
  );

  const partnerIds = [];
  for (const c of connRows) {
    const partnerId = c.participant_a === identityId ? c.participant_b : c.participant_a;
    if (!blockedSet.has(partnerId)) partnerIds.push(partnerId);
  }

  // Incoming & outgoing pending requests
  const [reqRows] = await pool.query(
    `SELECT r.id, r.sender_id, r.recipient_id, r.echo_id, r.intro_message, r.status, r.created_at,
            e.message as originMessage, e.name as originRecipient, e.themeId as originThemeId
     FROM soul_connection_requests r
     LEFT JOIN echoes e ON r.echo_id = e.id
     WHERE r.status = 'pending' AND (r.recipient_id = ? OR r.sender_id = ?)
     ORDER BY r.created_at DESC`,
    [identityId, identityId]
  );

  for (const r of reqRows) {
    const otherId = r.recipient_id === identityId ? r.sender_id : r.recipient_id;
    if (!blockedSet.has(otherId)) partnerIds.push(otherId);
  }

  // Fetch sanitized anonymous profile headers for partners (NEVER expose identity_id)
  const uniquePartnerIds = [...new Set(partnerIds)];
  const profileMap = {};
  if (uniquePartnerIds.length > 0) {
    const [profRows] = await pool.query(
      `SELECT identity_id, display_name, username, avatar_theme, avatar_pattern, avatar_accent, mood
       FROM anonymous_profiles
       WHERE identity_id IN (?)`,
      [uniquePartnerIds]
    );
    for (const p of profRows) {
      profileMap[p.identity_id] = {
        displayName: p.display_name || 'Midnight Soul',
        username: p.username || null,
        avatarTheme: p.avatar_theme || 'midnight',
        avatarPattern: p.avatar_pattern || 'orb',
        avatarAccent: p.avatar_accent || '#FF704F',
        mood: p.mood || 'Reflective'
      };
    }
  }

  // Latest message preview per connection
  const tokens = connRows.map(c => c.token);
  const lastMsgMap = {};
  if (tokens.length > 0) {
    const [msgRows] = await pool.query(
      `SELECT connection_token, text, created_at, is_deleted
       FROM soul_messages
       WHERE connection_token IN (?)
       ORDER BY created_at DESC`,
      [tokens]
    );
    for (const m of msgRows) {
      if (!lastMsgMap[m.connection_token]) {
        lastMsgMap[m.connection_token] = {
          text: m.is_deleted ? '[Message deleted]' : String(m.text || '').slice(0, 70),
          createdAt: Number(m.created_at)
        };
      }
    }
  }

  const defaultPartner = {
    displayName: 'Kindred Soul',
    username: null,
    avatarTheme: 'midnight',
    avatarPattern: 'orb',
    avatarAccent: '#FF704F',
    mood: 'Reflective'
  };

  const activeConnections = connRows
    .filter(c => {
      const pid = c.participant_a === identityId ? c.participant_b : c.participant_a;
      return !blockedSet.has(pid);
    })
    .map(c => {
      const pid = c.participant_a === identityId ? c.participant_b : c.participant_a;
      const lm = lastMsgMap[c.token] || null;
      return {
        token: c.token,
        partner: profileMap[pid] || defaultPartner,
        originEchoId: c.origin_echo_id,
        originEchoTitle: c.originRecipient || '',
        originEchoSnippet: c.originMessage ? c.originMessage.slice(0, 95) : '',
        originEchoThemeId: c.originThemeId || 'amber-nostalgia',
        status: c.status,
        createdAt: Number(c.created_at),
        updatedAt: Number(lm?.createdAt || c.updated_at || c.created_at),
        lastMessage: lm,
        lastMessagePreview: lm ? lm.text : ''
      };
    });

  const incomingRequests = reqRows
    .filter(r => r.recipient_id === identityId && !blockedSet.has(r.sender_id))
    .map(r => ({
      requestId: r.id,
      id: r.id,
      partner: profileMap[r.sender_id] || defaultPartner,
      echoId: r.echo_id,
      originEchoTitle: r.originRecipient || '',
      originEchoSnippet: r.originMessage ? r.originMessage.slice(0, 95) : '',
      introMessage: r.intro_message || '',
      createdAt: Number(r.created_at)
    }));

  const outgoingRequests = reqRows
    .filter(r => r.sender_id === identityId && !blockedSet.has(r.recipient_id))
    .map(r => ({
      requestId: r.id,
      id: r.id,
      partner: profileMap[r.recipient_id] || defaultPartner,
      echoId: r.echo_id,
      originEchoTitle: r.originRecipient || '',
      originEchoSnippet: r.originMessage ? r.originMessage.slice(0, 95) : '',
      introMessage: r.intro_message || '',
      createdAt: Number(r.created_at)
    }));

  return { activeConnections, incomingRequests, outgoingRequests };
}

export async function respondToConnectionRequest(identityId, requestId, decision) {
  if (!['accept', 'decline'].includes(decision)) {
    return { success: false, status: 400, error: 'Decision must be accept or decline.' };
  }

  const [rows] = await pool.query('SELECT * FROM soul_connection_requests WHERE id = ?', [requestId]);
  if (!rows || rows.length === 0) {
    return { success: false, status: 404, error: 'Connection request not found.' };
  }
  const reqRow = rows[0];
  if (reqRow.recipient_id !== identityId) {
    return { success: false, status: 403, error: 'Forbidden: Only the recipient can respond to this request.' };
  }
  if (reqRow.status !== 'pending') {
    return { success: false, status: 409, error: 'This request has already been answered.' };
  }
  if (await isBlockedBetween(reqRow.sender_id, reqRow.recipient_id)) {
    return { success: false, status: 403, error: 'Unable to complete this connection.' };
  }

  const now = Date.now();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      'UPDATE soul_connection_requests SET status = ?, updated_at = ? WHERE id = ?',
      [decision === 'accept' ? 'accepted' : 'declined', now, requestId]
    );

    let connectionToken = null;
    if (decision === 'accept') {
      const [existingActive] = await conn.query(
        `SELECT token FROM soul_connections
         WHERE status = 'active'
           AND ((participant_a = ? AND participant_b = ?) OR (participant_a = ? AND participant_b = ?))
         LIMIT 1`,
        [reqRow.sender_id, reqRow.recipient_id, reqRow.recipient_id, reqRow.sender_id]
      );
      if (existingActive && existingActive.length > 0) {
        connectionToken = existingActive[0].token;
      } else {
        connectionToken = `conn_${crypto.randomBytes(12).toString('hex')}`;
        await conn.query(
          `INSERT INTO soul_connections (token, participant_a, participant_b, origin_echo_id, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'active', ?, ?)`,
          [connectionToken, reqRow.sender_id, reqRow.recipient_id, reqRow.echo_id, now, now]
        );
      }

      if (reqRow.intro_message && reqRow.intro_message.trim()) {
        const msgId = `smsg_${crypto.randomBytes(8).toString('hex')}`;
        await conn.query(
          `INSERT INTO soul_messages (id, connection_token, sender_id, text, is_deleted, created_at)
           VALUES (?, ?, ?, ?, 0, ?)`,
          [msgId, connectionToken, reqRow.sender_id, reqRow.intro_message.trim(), now]
        );
      }
    }

    await conn.commit();

    if (decision === 'accept') {
      await createNotification(
        reqRow.sender_id,
        reqRow.recipient_id,
        'soul_connection_accepted',
        reqRow.echo_id,
        connectionToken,
        'Your Soul Connection request was accepted. You can now support each other privately.'
      );
    }

    return { success: true, decision, connectionToken };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function getSoulConnectionMessages(identityId, connectionToken) {
  const [connRows] = await pool.query('SELECT * FROM soul_connections WHERE token = ?', [connectionToken]);
  if (!connRows || connRows.length === 0) {
    return { success: false, status: 404, error: 'Soul Connection not found.' };
  }
  const c = connRows[0];
  if (c.participant_a !== identityId && c.participant_b !== identityId) {
    return { success: false, status: 403, error: 'Forbidden: You are not part of this Soul Connection.' };
  }
  if (c.status !== 'active') {
    return { success: false, status: 403, error: 'This Soul Connection has been disconnected.' };
  }

  const partnerId = c.participant_a === identityId ? c.participant_b : c.participant_a;
  if (await isBlockedBetween(identityId, partnerId)) {
    return { success: false, status: 403, error: 'This conversation is no longer available.' };
  }

  const [profRows] = await pool.query(
    'SELECT display_name, username, avatar_theme, avatar_pattern, avatar_accent, mood FROM anonymous_profiles WHERE identity_id = ?',
    [partnerId]
  );
  const partner = profRows[0]
    ? {
        displayName: profRows[0].display_name,
        username: profRows[0].username,
        avatarTheme: profRows[0].avatar_theme || 'midnight',
        avatarPattern: profRows[0].avatar_pattern || 'orb',
        avatarAccent: profRows[0].avatar_accent || '#FF704F',
        mood: profRows[0].mood || 'Reflective'
      }
    : { displayName: 'Kindred Soul', username: null, avatarTheme: 'midnight', avatarPattern: 'orb', avatarAccent: '#FF704F' };

  const [msgRows] = await pool.query(
    `SELECT id, sender_id, text, is_deleted, created_at
     FROM soul_messages
     WHERE connection_token = ?
     ORDER BY created_at ASC
     LIMIT 200`,
    [connectionToken]
  );

  return {
    success: true,
    token: connectionToken,
    partner,
    messages: msgRows.map(m => ({
      id: m.id,
      text: m.is_deleted ? '[Message deleted]' : m.text,
      isOwn: m.sender_id === identityId,
      isDeleted: Boolean(m.is_deleted),
      createdAt: Number(m.created_at)
    }))
  };
}

export async function sendSoulMessage(identityId, connectionToken, text) {
  const cleanText = typeof text === 'string' ? text.replace(/[<>]/g, '').trim().slice(0, 1000) : '';
  if (!cleanText) return { success: false, status: 400, error: 'Message cannot be empty.' };

  const [connRows] = await pool.query('SELECT * FROM soul_connections WHERE token = ?', [connectionToken]);
  if (!connRows || connRows.length === 0) {
    return { success: false, status: 404, error: 'Soul Connection not found.' };
  }
  const c = connRows[0];
  if (c.participant_a !== identityId && c.participant_b !== identityId) {
    return { success: false, status: 403, error: 'Forbidden: Only connected souls can message here.' };
  }
  if (c.status !== 'active') {
    return { success: false, status: 403, error: 'This Soul Connection has been disconnected.' };
  }

  const partnerId = c.participant_a === identityId ? c.participant_b : c.participant_a;
  if (await isBlockedBetween(identityId, partnerId)) {
    return { success: false, status: 403, error: 'Unable to send message.' };
  }

  const now = Date.now();
  const msgId = `smsg_${crypto.randomBytes(8).toString('hex')}`;
  await pool.query(
    'INSERT INTO soul_messages (id, connection_token, sender_id, text, is_deleted, created_at) VALUES (?, ?, ?, ?, 0, ?)',
    [msgId, connectionToken, identityId, cleanText, now]
  );
  await pool.query('UPDATE soul_connections SET updated_at = ? WHERE token = ?', [now, connectionToken]);

  await createNotification(
    partnerId,
    identityId,
    'soul_message',
    c.origin_echo_id,
    connectionToken,
    cleanText.slice(0, 90)
  );

  return {
    success: true,
    message: { id: msgId, text: cleanText, isOwn: true, isDeleted: false, createdAt: now }
  };
}

export async function deleteSoulMessage(identityId, connectionToken, messageId) {
  const [rows] = await pool.query(
    'SELECT id, connection_token, sender_id FROM soul_messages WHERE id = ? AND connection_token = ?',
    [messageId, connectionToken]
  );
  if (!rows || rows.length === 0) {
    return { success: false, status: 404, error: 'Message not found.' };
  }
  if (rows[0].sender_id !== identityId) {
    return { success: false, status: 403, error: 'Forbidden: You can only delete your own messages.' };
  }
  await pool.query(
    "UPDATE soul_messages SET is_deleted = 1, text = '[Message deleted]' WHERE id = ? AND sender_id = ?",
    [messageId, identityId]
  );
  return { success: true, id: messageId };
}

export async function disconnectSoulConnection(identityId, connectionToken) {
  const [rows] = await pool.query('SELECT token, participant_a, participant_b FROM soul_connections WHERE token = ?', [connectionToken]);
  if (!rows || rows.length === 0) {
    return { success: false, status: 404, error: 'Soul Connection not found.' };
  }
  if (rows[0].participant_a !== identityId && rows[0].participant_b !== identityId) {
    return { success: false, status: 403, error: 'Forbidden: You cannot disconnect a conversation you do not belong to.' };
  }
  await pool.query(
    "UPDATE soul_connections SET status = 'disconnected', updated_at = ? WHERE token = ?",
    [Date.now(), connectionToken]
  );
  return { success: true, token: connectionToken };
}

// =====================================================================
// PRIORITY 5: ECHO MOMENT EMOTIONAL REACTIONS
// =====================================================================

const VALID_MOMENT_REACTIONS = ['heart', 'hug', 'moved', 'hope', 'peace', 'powerful', 'gratitude'];
const MOMENT_RX_EMOJI = {
  heart: '❤️',
  hug: '🫂',
  moved: '🥺',
  hope: '✨',
  peace: '🤍',
  powerful: '🔥',
  gratitude: '🙏'
};

async function enrichMomentsWithReactions(momentRows, viewerIdentityId = null, includeOwnerActivity = false) {
  if (!momentRows || momentRows.length === 0) return [];
  const ids = momentRows.map(m => m.id);

  const [rxRows] = await pool.query(
    `SELECT moment_id, reaction_type, COUNT(*) as count
     FROM moment_reactions
     WHERE moment_id IN (?)
     GROUP BY moment_id, reaction_type`,
    [ids]
  ).catch(() => [[]]);

  const rxMap = {};
  for (const r of rxRows) {
    if (!rxMap[r.moment_id]) rxMap[r.moment_id] = { total: 0, breakdown: {} };
    rxMap[r.moment_id].breakdown[r.reaction_type] = Number(r.count);
    rxMap[r.moment_id].total += Number(r.count);
  }

  const userRxMap = {};
  if (viewerIdentityId) {
    const [uRows] = await pool.query(
      'SELECT moment_id, reaction_type FROM moment_reactions WHERE identity_id = ? AND moment_id IN (?)',
      [viewerIdentityId, ids]
    ).catch(() => [[]]);
    for (const u of uRows) userRxMap[u.moment_id] = u.reaction_type;
  }

  const activityMap = {};
  if (includeOwnerActivity) {
    // Only anonymous reaction types + timestamps — NEVER expose reactor identity_id
    const [aRows] = await pool.query(
      `SELECT moment_id, reaction_type, created_at
       FROM moment_reactions
       WHERE moment_id IN (?)
       ORDER BY created_at DESC`,
      [ids]
    ).catch(() => [[]]);
    for (const a of aRows) {
      if (!activityMap[a.moment_id]) activityMap[a.moment_id] = [];
      if (activityMap[a.moment_id].length < 20) {
        activityMap[a.moment_id].push({
          reactionType: a.reaction_type,
          createdAt: Number(a.created_at)
        });
      }
    }
  }

  return momentRows.map(m => {
    const rx = rxMap[m.id] || { total: 0, breakdown: {} };
    return {
      id: m.id,
      momentType: m.moment_type,
      text: m.text,
      gradientId: m.gradient_id,
      moodIcon: m.mood_icon,
      animationStyle: m.animation_style,
      isPublic: m.is_public === undefined ? true : Boolean(m.is_public),
      createdAt: Number(m.created_at),
      expiresAt: Number(m.expires_at),
      reactionsCount: rx.total,
      reactionBreakdown: rx.breakdown,
      userReaction: userRxMap[m.id] || null,
      ...(includeOwnerActivity ? { reactionActivity: activityMap[m.id] || [] } : {})
    };
  });
}

export async function toggleEchoMomentReaction(momentId, identityId, reactionType = 'heart') {
  if (!momentId || !identityId) {
    return { success: false, status: 400, error: 'Moment ID and credentials are required.' };
  }
  const rx = VALID_MOMENT_REACTIONS.includes(reactionType) ? reactionType : 'heart';

  const [mRows] = await pool.query(
    'SELECT id, identity_id, text, expires_at, is_hidden FROM echo_moments WHERE id = ?',
    [momentId]
  );
  if (!mRows || mRows.length === 0) {
    return { success: false, status: 404, error: 'This Echo Moment was not found or has expired.' };
  }

  const moment = mRows[0];
  const now = Date.now();
  if (Number(moment.expires_at) <= now || moment.is_hidden) {
    return { success: false, status: 410, error: 'This Echo Moment has expired and can no longer receive reactions.' };
  }

  if (moment.identity_id !== identityId && await isBlockedBetween(moment.identity_id, identityId)) {
    return { success: false, status: 403, error: 'Unable to react to this Echo Moment.' };
  }

  const [existing] = await pool.query(
    'SELECT id, reaction_type FROM moment_reactions WHERE moment_id = ? AND identity_id = ?',
    [momentId, identityId]
  );

  let action = 'added';
  let userReaction = rx;

  if (existing.length > 0) {
    if (existing[0].reaction_type === rx) {
      await pool.query('DELETE FROM moment_reactions WHERE id = ?', [existing[0].id]);
      action = 'removed';
      userReaction = null;
    } else {
      await pool.query(
        'UPDATE moment_reactions SET reaction_type = ?, created_at = ? WHERE id = ?',
        [rx, now, existing[0].id]
      );
      action = 'changed';
      userReaction = rx;
    }
  } else {
    const newId = `mrx_${crypto.randomBytes(8).toString('hex')}`;
    await pool.query(
      'INSERT INTO moment_reactions (id, moment_id, identity_id, reaction_type, created_at) VALUES (?, ?, ?, ?, ?)',
      [newId, momentId, identityId, rx, now]
    );
    action = 'added';
    userReaction = rx;

    if (moment.identity_id !== identityId) {
      await createNotification(
        moment.identity_id,
        identityId,
        'moment_reaction',
        momentId,
        momentId,
        `${MOMENT_RX_EMOJI[rx] || '❤️'} A stranger reacted to your Echo Moment: "${(moment.text || '').slice(0, 70)}"`
      );
    }
  }

  const [bdRows] = await pool.query(
    'SELECT reaction_type, COUNT(*) as count FROM moment_reactions WHERE moment_id = ? GROUP BY reaction_type',
    [momentId]
  );
  const breakdown = {};
  let reactionsCount = 0;
  for (const r of bdRows) {
    breakdown[r.reaction_type] = Number(r.count);
    reactionsCount += Number(r.count);
  }

  return { success: true, action, userReaction, reactionsCount, breakdown };
}

// =====================================================================
// PRIORITY 6: SOUL BADGES & ACHIEVEMENTS (100% REAL DB ACTIVITY)
// =====================================================================

const BADGE_CATALOG = [
  { id: 'first_whisper', title: 'First Whisper', desc: 'Published your first Echo', target: 1, metricKey: 'echoes' },
  { id: 'open_heart', title: 'Open Heart', desc: 'Published 10 Echoes', target: 10, metricKey: 'echoes' },
  { id: 'gentle_stranger', title: 'Gentle Stranger', desc: 'Sent your first supportive reflection', target: 1, metricKey: 'comments' },
  { id: 'light_bringer', title: 'Light Bringer', desc: 'Received 10 positive emotional reactions', target: 10, metricKey: 'reactionsReceived' },
  { id: 'storyteller', title: 'Storyteller', desc: 'Created your first Echo Moment', target: 1, metricKey: 'moments' },
  { id: 'kind_soul', title: 'Kind Soul', desc: 'Sent 10 supportive reflections', target: 10, metricKey: 'comments' },
  { id: 'deep_thinker', title: 'Deep Thinker', desc: 'Participated in 3+ Sanctuary Walls', target: 3, metricKey: 'distinctCategories' },
  { id: 'connected_souls', title: 'Connected Souls', desc: 'Created your first mutual Soul Connection', target: 1, metricKey: 'connections' },
  { id: 'consistent_voice', title: 'Consistent Voice', desc: 'Participated on 7 different days', target: 7, metricKey: 'distinctDays' }
];

export async function evaluateAndGetAchievements(identityId, { publicOnly = false } = {}) {
  const [echoRows] = await pool.query(
    'SELECT id, category, likes, timestamp FROM echoes WHERE author_id = ?',
    [identityId]
  );
  const [commRows] = await pool.query(
    'SELECT id, timestamp FROM comments WHERE author_id = ? AND COALESCE(is_deleted, 0) = 0',
    [identityId]
  );
  const [momentRows] = await pool.query(
    'SELECT id, created_at FROM echo_moments WHERE identity_id = ?',
    [identityId]
  );
  const [connRow] = await pool.query(
    "SELECT COUNT(*) as cnt FROM soul_connections WHERE status = 'active' AND (participant_a = ? OR participant_b = ?)",
    [identityId, identityId]
  );
  const [commRxRow] = await pool.query(
    `SELECT COUNT(*) as cnt FROM comment_reactions cr
     JOIN comments c ON cr.comment_id = c.id
     WHERE c.author_id = ? AND cr.identity_id != ?`,
    [identityId, identityId]
  ).catch(() => [[{ cnt: 0 }]]);

  const [momentRxRow] = await pool.query(
    `SELECT COUNT(*) as cnt FROM moment_reactions mr
     JOIN echo_moments m ON mr.moment_id = m.id
     WHERE m.identity_id = ? AND mr.identity_id != ?`,
    [identityId, identityId]
  ).catch(() => [[{ cnt: 0 }]]);

  let echoLikes = 0;
  const catsSet = new Set();
  const daysSet = new Set();

  for (const e of echoRows) {
    echoLikes += Number(e.likes || 0);
    if (e.category) catsSet.add(e.category);
    if (e.timestamp) daysSet.add(new Date(Number(e.timestamp)).toISOString().slice(0, 10));
  }
  for (const c of commRows) {
    if (c.timestamp) daysSet.add(new Date(Number(c.timestamp)).toISOString().slice(0, 10));
  }
  for (const m of momentRows) {
    if (m.created_at) daysSet.add(new Date(Number(m.created_at)).toISOString().slice(0, 10));
  }

  const metrics = {
    echoes: echoRows.length,
    comments: commRows.length,
    moments: momentRows.length,
    connections: Number(connRow[0]?.cnt || 0),
    distinctCategories: catsSet.size,
    distinctDays: daysSet.size,
    reactionsReceived: echoLikes + Number(commRxRow[0]?.cnt || 0) + Number(momentRxRow[0]?.cnt || 0)
  };

  // Load existing unlocked badges
  const [existingRows] = await pool.query(
    'SELECT badge_id, unlocked_at, is_public FROM user_achievements WHERE identity_id = ?',
    [identityId]
  );
  const unlockedMap = {};
  for (const r of existingRows) {
    unlockedMap[r.badge_id] = {
      unlockedAt: Number(r.unlocked_at),
      isPublic: Boolean(r.is_public)
    };
  }

  // Safely unlock newly earned badges (never duplicate due to UNIQUE KEY + INSERT IGNORE)
  const now = Date.now();
  for (const badge of BADGE_CATALOG) {
    if (!unlockedMap[badge.id] && metrics[badge.metricKey] >= badge.target) {
      const id = `ach_${crypto.randomBytes(8).toString('hex')}`;
      await pool.query(
        'INSERT IGNORE INTO user_achievements (id, identity_id, badge_id, unlocked_at, is_public) VALUES (?, ?, ?, ?, 1)',
        [id, identityId, badge.id, now]
      ).catch(() => {});
      unlockedMap[badge.id] = { unlockedAt: now, isPublic: true };
    }
  }

  const allBadges = BADGE_CATALOG.map(b => {
    const unlockedInfo = unlockedMap[b.id];
    const progress = unlockedInfo ? b.target : Math.min(b.target, metrics[b.metricKey]);
    return {
      id: b.id,
      title: b.title,
      desc: b.desc,
      target: b.target,
      progress,
      unlocked: Boolean(unlockedInfo),
      unlockedAt: unlockedInfo ? unlockedInfo.unlockedAt : null,
      isPublic: unlockedInfo ? unlockedInfo.isPublic : true
    };
  });

  if (publicOnly) {
    return allBadges.filter(b => b.unlocked && b.isPublic);
  }
  return allBadges;
}

export async function updateAchievementVisibility(identityId, { badgeId, isPublic, showAchievements }) {
  if (showAchievements !== undefined) {
    await pool.query(
      'UPDATE anonymous_profiles SET show_achievements = ? WHERE identity_id = ?',
      [showAchievements ? 1 : 0, identityId]
    );
  }
  if (badgeId !== undefined && isPublic !== undefined) {
    await pool.query(
      'UPDATE user_achievements SET is_public = ? WHERE identity_id = ? AND badge_id = ?',
      [isPublic ? 1 : 0, identityId, String(badgeId)]
    );
  }
  return {
    success: true,
    achievements: await evaluateAndGetAchievements(identityId, { publicOnly: false })
  };
}





