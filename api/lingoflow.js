const crypto = require('crypto');
const { pool, query } = require('./_lib/db');
const { ApiError } = require('./_lib/examples');
const {
  createAiChain,
  exampleErrorMessage,
  generateExample,
  normalizeExampleStyle,
  normalizeSentenceKey,
  sanitizeAiConfigs,
  templateExample,
  safeExample,
  reserveExample,
  testAiProvider,
} = require('./_lib/xai');

// Template cu bi loai khoi bank nen cau nao khop deu la cau can sua.
const LEGACY_CLICHES = [
  'the {w} was easy to recognize.',
  'i try to {w} every day.',
  'i need to {w} before dinner.',
  'the weather is {w} today.',
  'she answered {w} during the meeting.',
  'the keys are {w} the book.',
  'i stayed home {w} it was raining.',
  '{w} is waiting outside.',
  '"{w}!" she shouted.',
  'we use "{w}" in everyday conversation.',
  'this sentence uses "{w}" correctly.',
  'i learned the expression "{w}" today.',
];

// Moc 00:00 hom nay theo gio Viet Nam, khong phu thuoc timezone cua Postgres.
const VN_TODAY_SQL = "(vw.last_reviewed_at AT TIME ZONE current_setting('TIMEZONE')) AT TIME ZONE 'Asia/Ho_Chi_Minh' >= date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')";

function httpError(status, code, message) {
  return new ApiError(status, code, message);
}
const {
  shouldSyncObsidian,
  syncObsidianForUserSafe,
  syncObsidianVocab,
} = require('./_lib/obsidianSync');

// Phai tra JSON truoc khi Windows/Vercel cat socket im (loi client:
// "Software caused connection abort"). Het budget -> tu con lai retryable.
const BULK_AI_BUDGET_MS = 8000;
const BULK_AI_TIMEOUT_MS = 8000;
const BULK_AI_CONCURRENCY = 4;
// Phan loai trinh do + do thong dung khi import (1 lan goi AI / lo 20 tu).
const BULK_CLASSIFY_CHUNK = 20;
const BULK_CLASSIFY_BUDGET_MS = 20000;
const BULK_CLASSIFY_TIMEOUT_MS = 12000;
const CEFR_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

function normalizeCefrLevel(raw) {
  const value = String(raw || '').trim().toUpperCase();
  return CEFR_LEVELS.has(value) ? value : null;
}

function normalizeCommonness(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  return Math.min(Math.max(Math.round(value), 1), 10);
}

// Dien wordLevel + commonness cho cac muc con thieu, bang AI. Loi AI -> bo qua,
// tu van duoc luu (chi thieu 2 thong so nay).
async function classifyMissingWords(chain, items) {
  const pending = items.filter((it) => it.wordLevel == null && it.commonness == null);
  if (pending.length === 0) return;
  const deadline = Date.now() + BULK_CLASSIFY_BUDGET_MS;
  for (let i = 0; i < pending.length; i += BULK_CLASSIFY_CHUNK) {
    if (Date.now() > deadline) break;
    const chunk = pending.slice(i, i + BULK_CLASSIFY_CHUNK);
    try {
      const result = await chain.classifyWords(
        { words: chunk.map((it) => ({ word: it.word, meaning: it.meaning })) },
        { timeoutMs: BULK_CLASSIFY_TIMEOUT_MS, deadline },
      );
      result.forEach((row, index) => {
        const target = chunk[index];
        if (!target) return;
        if (row.level != null) target.wordLevel = row.level;
        if (row.commonness != null) target.commonness = row.commonness;
      });
    } catch (_) {
      // Bo qua lo loi, thu lo ke tiep neu con thoi gian.
    }
  }
}

// Loi tam thoi -> client tu dong thu lai qua request moi.
function isRetryableAiFailure(message) {
  const text = String(message || '');
  if (/API key không hợp lệ|Không tìm thấy model|Máy chủ chưa cấu hình AI/i.test(text)) {
    return false;
  }
  return /quá chậm|quá tải|Không kết nối|Không tạo được|HTTP 5\d\d|không hợp lệ/i.test(text);
}

// Save the word even when no reliable example is available.
async function generateExampleOrFallback(input, options) {
  try {
    return await generateExample(input, options);
  } catch (error) {
    return safeExample(input);
  }
}

let schemaReady;

function asInt(value) {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function normalizeDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

const CATEGORIES = [
  'noun', 'verb', 'adjective', 'adverb', 'preposition',
  'conjunction', 'pronoun', 'interjection', 'phrasal_verb',
  'idiom', 'collocation', 'grammar',
];


// Mot list duy nhat cho moi user (khong ten, khong category). word_type van
// nam tren tung tu nen khong can tach list theo loai tu nhu truoc.
async function ensureCanonicalList(userId) {
  const rows = await query(
    `SELECT id FROM vocabulary_lists
     WHERE user_id = $1 AND COALESCE(name, '') = '' AND COALESCE(category, '') = ''
     ORDER BY id LIMIT 1`,
    [userId],
  );
  if (rows.length > 0) return asInt(rows[0].id);
  const r = await query(
    `INSERT INTO vocabulary_lists (user_id, category, name) VALUES ($1, '', '') RETURNING id`,
    [userId],
  );
  return asInt(r[0].id);
}

/// Cum tu di kem: luu dang "comply with · be compliant with" (toi da 3 cum).
function normalizeCollocations(value) {
  const raw = Array.isArray(value) ? value : String(value || '').split(/[·;|,\n]+/);
  const out = [];
  for (const item of raw) {
    const s = String(item || '').trim().slice(0, 80);
    if (!s) continue;
    if (out.some((x) => x.toLowerCase() === s.toLowerCase())) continue;
    out.push(s);
    if (out.length >= 3) break;
  }
  return out.join(' · ');
}

// Ghep nghia moi vao nghia da luu, cach nhau "; " va bo nghia trung.
function appendMeanings(existing, incoming) {
  const parts = [];
  const seen = new Set();
  for (const raw of [existing, incoming]) {
    for (const piece of String(raw || '').split(/[;\n]+/)) {
      const value = piece.trim();
      if (!value) continue;
      const key = value.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(key)) continue;
      seen.add(key);
      parts.push(value);
    }
  }
  return parts.join('; ');
}

const WORD_SELECT_COLS = `vw.id, vw.word, vw.pronunciation, vw.meaning, vw.full_details, vw.example_sentence, vw.example_translation, vw.example_target, vw.common_synonyms, vw.is_mastered, vw.is_favorite,
                vw.review_count, vw.correct_streak, vw.ease_factor, vw.interval_days,
                vw.next_review_date, vw.last_reviewed_at, vw.mastery_level, vw.lapse_count, vw.word_type, vw.topic_tag, vw.collocations,
                vw.commonness, vw.word_level`;

function mapWordRow(row) {
  // Correct the known legacy card on read without rewriting user data.
  if (/^My neighbour keeps the speed bump \/ pothole in a small box\.$/i.test(row.example_sentence || '')) {
    const fix = safeExample(row);
    if (fix.sentence) row = { ...row, example_sentence: fix.sentence,
      example_translation: fix.translation, example_target: fix.target };
  }
  return {
    id: asInt(row.id),
    word: row.word || '',
    pronunciation: row.pronunciation || '',
    meaning: row.meaning || '',
    full_details: row.full_details || '',
    is_mastered: Boolean(row.is_mastered),
    is_favorite: Boolean(row.is_favorite),
    review_count: asInt(row.review_count),
    correct_streak: asInt(row.correct_streak),
    ease_factor: Number(row.ease_factor ?? 2.5),
    interval_days: asInt(row.interval_days),
    next_review_date: normalizeDate(row.next_review_date),
    last_reviewed_at: normalizeDate(row.last_reviewed_at),
    mastery_level: asInt(row.mastery_level),
    lapse_count: asInt(row.lapse_count),
    last_rating: asInt(row.last_rating),
    word_type: row.word_type || '',
    topic_tag: row.topic_tag || '',
    collocations: normalizeCollocations(row.collocations),
    example_sentence: row.example_sentence || '',
    example_translation: row.example_translation || '',
    example_target: row.example_target || '',
    common_synonyms: row.common_synonyms || '',
    commonness: (row.commonness === null || row.commonness === undefined) ? null : asInt(row.commonness),
    word_level: row.word_level || null,
    created_at: normalizeDate(row.created_at),
    ...(row.list_id !== undefined ? { list_id: asInt(row.list_id) } : {}),
    ...(row.category !== undefined ? { category: row.category || '' } : {}),
  };
}

async function addColumnIfNotExists(table, column, type) {
  const rows = await query(
    'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2',
    [table, column],
  );
  if (rows.length === 0) {
    await query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}

async function dropColumnIfExists(table, column) {
  const rows = await query(
    'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2',
    [table, column],
  );
  if (rows.length > 0) {
    await query(`ALTER TABLE ${table} DROP COLUMN ${column}`);
  }
}

const MAX_AI_CONFIGS = 3;
const API_KEY_MASK_PREFIX = '••••••••';
const MIN_PASSWORD_LEN = 4;
const MAX_PASSWORD_LEN = 64;
const MAX_LOGIN_ATTEMPTS = 5;
const TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

function maskApiKey(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) return '';
  if (key.length <= 6) return API_KEY_MASK_PREFIX;
  return API_KEY_MASK_PREFIX + key.slice(-4);
}

function isMaskedApiKey(rawKey) {
  return String(rawKey || '').trim().startsWith('••••');
}

function normalizeBaseUrlForMatch(rawUrl) {
  return String(rawUrl || '').trim().replace(/\/+$/, '').toLowerCase();
}

function maskAiConfigForClient(cfg) {
  return {
    name: cfg.name,
    baseUrl: cfg.baseUrl,
    apiKey: maskApiKey(cfg.apiKey),
    model: cfg.model,
  };
}

function resolveIncomingAiKey(item, existingConfigs) {
  const rawKey = String(item?.apiKey || '').trim();
  if (!isMaskedApiKey(rawKey)) return rawKey;
  const targetUrl = normalizeBaseUrlForMatch(item?.baseUrl);
  const matched = existingConfigs.find(
    (cfg) =>
      normalizeBaseUrlForMatch(cfg.baseUrl) === targetUrl &&
      maskApiKey(cfg.apiKey) === rawKey,
  );
  if (!matched) {
    throw httpError(
      422,
      'VALIDATION_ERROR',
      'Đổi Base URL hoặc thêm mới cần nhập lại API key.',
    );
  }
  return matched.apiKey;
}

function validatePhone(rawPhone) {
  const phone = String(rawPhone || '').trim();
  if (!/^\+?\d{9,15}$/.test(phone)) {
    throw httpError(422, 'VALIDATION_ERROR', 'Số điện thoại không hợp lệ.');
  }
  return phone;
}

function validatePassword(rawPassword) {
  const pwd = String(rawPassword ?? '');
  if (pwd.length < MIN_PASSWORD_LEN || pwd.length > MAX_PASSWORD_LEN) {
    throw httpError(
      422,
      'VALIDATION_ERROR',
      `Mật khẩu / mã PIN cần từ ${MIN_PASSWORD_LEN} đến ${MAX_PASSWORD_LEN} ký tự.`,
    );
  }
  return pwd;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexExpected] = parts;
  if (!salt || !hexExpected) return false;
  const expected = Buffer.from(hexExpected, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function isAccountLocked(lockedUntil) {
  if (!lockedUntil) return false;
  const ts = new Date(lockedUntil).getTime();
  return Number.isFinite(ts) && ts > Date.now();
}

async function recordFailedPasswordAttempt(userId, currentFailedCount) {
  const nextCount = asInt(currentFailedCount) + 1;
  if (nextCount >= MAX_LOGIN_ATTEMPTS) {
    await query(
      `UPDATE users
       SET failed_login_count = 0,
           locked_until = CURRENT_TIMESTAMP + INTERVAL '15 minutes'
       WHERE id = $1`,
      [userId],
    );
    throw httpError(
      429,
      'TOO_MANY_ATTEMPTS',
      'Nhập sai quá 5 lần. Tài khoản tạm khoá 15 phút.',
    );
  }
  await query('UPDATE users SET failed_login_count = $1 WHERE id = $2', [
    nextCount,
    userId,
  ]);
}

function normalizeStoredAiConfigs(raw) {
  if (!Array.isArray(raw)) return [];
  const configs = [];
  for (const item of raw.slice(0, MAX_AI_CONFIGS)) {
    if (!item || typeof item !== 'object') continue;
    const name = String(item.name || '').trim().slice(0, 60);
    const baseUrl = String(item.baseUrl || '').trim().slice(0, 500);
    const apiKey = String(item.apiKey || '').trim().slice(0, 500);
    const model = String(item.model || '').trim().slice(0, 200);
    if (!baseUrl || !apiKey || !model) continue;
    configs.push({ name, baseUrl, apiKey, model });
  }
  return configs;
}

function parseStoredAiConfigs(raw) {
  if (!raw) return [];
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return normalizeStoredAiConfigs(value);
  } catch (_) {
    return [];
  }
}

async function getUserAiConfigs(userId) {
  const rows = await query('SELECT ai_configs FROM users WHERE id = $1 LIMIT 1', [userId]);
  return rows.length > 0 ? parseStoredAiConfigs(rows[0].ai_configs) : [];
}

function parseStoredExampleStyle(raw) {
  if (!raw) return normalizeExampleStyle(null);
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return normalizeExampleStyle(value);
  } catch (_) {
    return normalizeExampleStyle(null);
  }
}

async function getUserAiExampleStyle(userId) {
  const rows = await query(
    'SELECT ai_example_style FROM users WHERE id = $1 LIMIT 1',
    [userId],
  );
  return rows.length > 0
    ? parseStoredExampleStyle(rows[0].ai_example_style)
    : normalizeExampleStyle(null);
}

// Tang len moi khi them migration trong ensureSchema, neu khong se bi gate bo qua.
const SCHEMA_VERSION = 12;

let requiredColumnsReady;
async function ensureRequiredColumns() {
  if (requiredColumnsReady) return;
  await addColumnIfNotExists('users', 'password_hash', 'TEXT');
  await addColumnIfNotExists('users', 'failed_login_count', 'INTEGER DEFAULT 0');
  await addColumnIfNotExists('users', 'locked_until', 'TIMESTAMP');
  await addColumnIfNotExists('auth_tokens', 'expires_at', 'TIMESTAMP');
  await addColumnIfNotExists('vocabulary_words', 'collocations', 'TEXT');
  // v8: "tu kho" -> "yeu thich". Reset trang (user chon) roi bo cot cu.
  await addColumnIfNotExists('vocabulary_words', 'is_favorite', 'BOOLEAN DEFAULT FALSE');
  await dropColumnIfExists('vocabulary_words', 'is_difficult');
  // Muc cham gan nhat (2=Vague,3=Hard,4=Good,5=Easy). NULL = chua tung on.
  await addColumnIfNotExists('vocabulary_words', 'last_rating', 'INTEGER');
  // v9: do thong dung (1-10) + trinh do CEFR (A1..C2). NULL = chua chon.
  await addColumnIfNotExists('vocabulary_words', 'commonness', 'INTEGER');
  await addColumnIfNotExists('vocabulary_words', 'word_level', 'VARCHAR(2)');
  requiredColumnsReady = true;
}

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      // Fast path: schema da dung version -> 2 query thay vi ~20 (cold start).
      await query(`CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL)`);
      const meta = await query('SELECT version FROM schema_meta WHERE id = 1');
      if (meta.length > 0 && asInt(meta[0].version) >= SCHEMA_VERSION) {
        // Du version van phai dam bao 2 cot moi (xem ensureRequiredColumns).
        await ensureRequiredColumns();
        return;
      }

      // Core tables
      await query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          phone_number VARCHAR(20) UNIQUE NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await addColumnIfNotExists('users', 'ai_configs', 'TEXT');
      await addColumnIfNotExists('users', 'ai_example_style', 'TEXT');
      await addColumnIfNotExists('users', 'password_hash', 'TEXT');
      await addColumnIfNotExists('users', 'failed_login_count', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('users', 'locked_until', 'TIMESTAMP');

      await query(`
        CREATE TABLE IF NOT EXISTS auth_tokens (
          token VARCHAR(64) PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await addColumnIfNotExists('auth_tokens', 'expires_at', 'TIMESTAMP');

      await query(`
        CREATE TABLE IF NOT EXISTS vocabulary_lists (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id),
          category VARCHAR(50) NOT NULL,
          name VARCHAR(255) NOT NULL,
          word_count INTEGER DEFAULT 0,
          progress INTEGER DEFAULT 0,
          last_practiced TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Ensure vocabulary_words with all columns
      await query(`
        CREATE TABLE IF NOT EXISTS vocabulary_words (
          id SERIAL PRIMARY KEY,
          list_id INTEGER REFERENCES vocabulary_lists(id) ON DELETE CASCADE,
          word VARCHAR(255) NOT NULL,
          pronunciation VARCHAR(255),
          meaning TEXT NOT NULL,
          full_details TEXT,
          is_mastered BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Add columns that might be missing (legacy migration)
      await addColumnIfNotExists('vocabulary_words', 'full_details', 'TEXT');
      await addColumnIfNotExists('vocabulary_words', 'is_favorite', 'BOOLEAN DEFAULT FALSE');
      await addColumnIfNotExists('vocabulary_words', 'review_count', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_words', 'correct_streak', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_words', 'ease_factor', 'REAL DEFAULT 2.5');
      await addColumnIfNotExists('vocabulary_words', 'interval_days', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_words', 'next_review_date', 'TIMESTAMP');
      await addColumnIfNotExists('vocabulary_words', 'last_reviewed_at', 'TIMESTAMP');
      await addColumnIfNotExists('vocabulary_words', 'mastery_level', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_words', 'lapse_count', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_words', 'word_type', "VARCHAR(255) DEFAULT ''");
      await addColumnIfNotExists('vocabulary_words', 'topic_tag', "VARCHAR(100) DEFAULT ''");
      await addColumnIfNotExists('vocabulary_words', 'example_sentence', 'TEXT');
      await addColumnIfNotExists('vocabulary_words', 'example_translation', 'TEXT');
      await addColumnIfNotExists('vocabulary_words', 'example_target', 'VARCHAR(255)');
      await addColumnIfNotExists('vocabulary_words', 'common_synonyms', 'TEXT');
      await addColumnIfNotExists('vocabulary_words', 'collocations', 'TEXT');
      // v9: do thong dung (1-10) + trinh do CEFR (A1..C2). NULL = chua chon.
      await addColumnIfNotExists('vocabulary_words', 'commonness', 'INTEGER');
      await addColumnIfNotExists('vocabulary_words', 'word_level', 'VARCHAR(2)');
      // Gọn còn 3 từ common: xóa hẳn related/nuance + data (user xác nhận).
      await dropColumnIfExists('vocabulary_words', 'related_phrases');
      await dropColumnIfExists('vocabulary_words', 'nuance');

      // Migrate old is_mastered -> mastery_level
      await query(`
        UPDATE vocabulary_words
        SET mastery_level = 3, interval_days = 30, correct_streak = 5, ease_factor = 2.5
        WHERE is_mastered = TRUE AND (mastery_level IS NULL OR mastery_level = 0)
      `);

      // Strip duplicate wrapping slashes from IPA (dictionaryapi.dev returns "/ipa/")
      await query(`
        UPDATE vocabulary_words
        SET pronunciation = btrim(pronunciation, '/')
        WHERE pronunciation LIKE '/%'
      `);

      await addColumnIfNotExists('vocabulary_lists', 'word_count', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_lists', 'progress', 'INTEGER DEFAULT 0');
      await addColumnIfNotExists('vocabulary_lists', 'last_practiced', 'TIMESTAMP');

      // Indexes
      await query(`
        CREATE INDEX IF NOT EXISTS idx_vocabulary_lists_user_category
        ON vocabulary_lists(user_id, category)
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_vocabulary_words_list_next_review
        ON vocabulary_words(list_id, next_review_date)
      `);
      await query(`
        CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_id
        ON auth_tokens(user_id)
      `);

      await query(
        'INSERT INTO schema_meta (id, version) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET version = $1',
        [SCHEMA_VERSION],
      );
      await ensureRequiredColumns();
    })().catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }

  await schemaReady;
}

function readPayload(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) return JSON.parse(req.body);
  return {};
}

async function handleAction(action, data) {
  await ensureSchema();

  switch (action) {
    case 'init':
      return null;

    // ---- Auth ----
    case 'registerUser': {
      const phone = validatePhone(data.phoneNumber);
      const pwd = validatePassword(data.password);
      const pwdHash = hashPassword(pwd);
      try {
        await query(
          'INSERT INTO users (phone_number, password_hash) VALUES ($1, $2)',
          [phone, pwdHash],
        );
        return true;
      } catch (error) {
        if (error.code === '23505') return false;
        throw error;
      }
    }

    case 'loginUser': {
      const phone = validatePhone(data.phoneNumber);
      const pwd = validatePassword(data.password);
      const rows = await query(
        'SELECT id, password_hash, failed_login_count, locked_until FROM users WHERE phone_number = $1 LIMIT 1',
        [phone],
      );
      if (rows.length === 0) return null;
      const user = rows[0];
      const userId = asInt(user.id);

      if (isAccountLocked(user.locked_until)) {
        throw httpError(
          429,
          'TOO_MANY_ATTEMPTS',
          'Nhập sai quá 5 lần. Tài khoản tạm khoá 15 phút.',
        );
      }

      let passwordInitialized = false;
      if (user.password_hash) {
        if (!verifyPassword(pwd, user.password_hash)) {
          await recordFailedPasswordAttempt(userId, user.failed_login_count);
          throw httpError(
            401,
            'INVALID_CREDENTIALS',
            'Số điện thoại hoặc mật khẩu không đúng.',
          );
        }
        await query(
          'UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = $1',
          [userId],
        );
      } else {
        // Tai khoan cu chua co mat khau: lan dang nhap dau tien dat mat khau
        // va thu hoi toan bo token cu chua duoc bao ve.
        const pwdHash = hashPassword(pwd);
        await query(
          'UPDATE users SET password_hash = $1, failed_login_count = 0, locked_until = NULL WHERE id = $2',
          [pwdHash, userId],
        );
        await query('DELETE FROM auth_tokens WHERE user_id = $1', [userId]);
        passwordInitialized = true;
      }

      await query(
        'DELETE FROM auth_tokens WHERE user_id = $1 AND expires_at IS NOT NULL AND expires_at <= CURRENT_TIMESTAMP',
        [userId],
      );
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
      await query(
        'INSERT INTO auth_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)',
        [token, userId, expiresAt],
      );
      return { userId, token, passwordInitialized };
    }

    case 'getAuthStatus': {
      const rows = await query(
        'SELECT password_hash IS NOT NULL AS has_password FROM users WHERE id = $1 LIMIT 1',
        [data.userId],
      );
      return { hasPassword: rows.length > 0 && Boolean(rows[0].has_password) };
    }

    case 'changePassword': {
      const newPwd = validatePassword(data.newPassword);
      const rows = await query(
        'SELECT password_hash, failed_login_count, locked_until FROM users WHERE id = $1 LIMIT 1',
        [data.userId],
      );
      if (rows.length === 0) throw httpError(404, 'NOT_FOUND', 'Không tìm thấy tài khoản.');
      const user = rows[0];
      if (isAccountLocked(user.locked_until)) {
        throw httpError(
          429,
          'TOO_MANY_ATTEMPTS',
          'Nhập sai quá 5 lần. Tài khoản tạm khoá 15 phút.',
        );
      }
      if (user.password_hash) {
        const currentPwd = String(data.currentPassword ?? '');
        if (!currentPwd || !verifyPassword(currentPwd, user.password_hash)) {
          await recordFailedPasswordAttempt(data.userId, user.failed_login_count);
          throw httpError(401, 'INVALID_CREDENTIALS', 'Mật khẩu hiện tại không đúng.');
        }
      }
      const pwdHash = hashPassword(newPwd);
      await query(
        'UPDATE users SET password_hash = $1, failed_login_count = 0, locked_until = NULL WHERE id = $2',
        [pwdHash, data.userId],
      );
      if (data.currentToken) {
        await query(
          'DELETE FROM auth_tokens WHERE user_id = $1 AND token <> $2',
          [data.userId, data.currentToken],
        );
        await query(
          'UPDATE auth_tokens SET expires_at = $1 WHERE token = $2 AND expires_at IS NULL',
          [new Date(Date.now() + TOKEN_TTL_MS), data.currentToken],
        );
      }
      return { hasPassword: true };
    }

    case 'logoutUser': {
      if (data.currentToken) {
        await query(
          'DELETE FROM auth_tokens WHERE token = $1 AND user_id = $2',
          [data.currentToken, data.userId],
        );
      }
      return { loggedOut: true };
    }

    case 'userExists': {
      const rows = await query('SELECT 1 FROM users WHERE id = $1 LIMIT 1', [data.userId]);
      return rows.length > 0;
    }

    // ---- Lists ----
    // Van tra ve dung 1 dong (client cu khong phai sua), nhung so lieu duoc
    // dem tren toan bo tu cua user theo word_type - khong con list rieng.
    case 'getListsByCategory': {
      const listId = await ensureCanonicalList(data.userId);
      const rows = await query(
        `SELECT COUNT(*) AS cat_word_count,
                COUNT(*) FILTER (WHERE vw.next_review_date IS NULL
                                   OR vw.next_review_date <= $2) AS due_count,
                ROUND(CASE WHEN COUNT(*) = 0 THEN 0
                      ELSE COUNT(*) FILTER (WHERE COALESCE(vw.mastery_level, 0) >= 3) * 100.0 / COUNT(*)
                 END) AS progress
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
           AND $3 = ANY(string_to_array(REPLACE(COALESCE(vw.word_type, ''), ' ', ''), ','))`,
        [data.userId, new Date(), data.category],
      );
      return [{
        id: listId,
        name: '',
        wordCount: asInt(rows[0].cat_word_count),
        progress: asInt(rows[0].progress),
        lastPracticed: null,
        dueCount: asInt(rows[0].due_count),
      }];
    }

    case 'getAllLists': {
      const listId = await ensureCanonicalList(data.userId);
      const rows = await query(
        `SELECT COUNT(*) AS word_count,
                COUNT(*) FILTER (WHERE vw.next_review_date IS NULL
                                   OR vw.next_review_date <= $2) AS due_count,
                ROUND(CASE WHEN COUNT(*) = 0 THEN 0
                      ELSE COUNT(*) FILTER (WHERE COALESCE(vw.mastery_level, 0) >= 3) * 100.0 / COUNT(*)
                 END) AS progress
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
           AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'`,
        [data.userId, new Date()],
      );
      return [{
        id: listId,
        name: '',
        category: '',
        wordCount: asInt(rows[0].word_count),
        progress: asInt(rows[0].progress),
        lastPracticed: null,
        dueCount: asInt(rows[0].due_count),
      }];
    }

    // Chi con 1 list/user: khong cho xoa de tranh mat toan bo tu.
    case 'deleteList':
      throw httpError(400, 'BAD_REQUEST', 'Chi co mot danh sach duy nhat nen khong the xoa.');

    // ---- Categories (aggregated stats) ----
    case 'getCategoryStats': {
      const now = new Date();
      const results = await Promise.all(CATEGORIES.map(async (cat) => {
        const rows = await query(
          `SELECT COUNT(DISTINCT vw.id) AS word_count,
                  COUNT(DISTINCT vl.id) AS list_count,
                  SUM(CASE WHEN vw.next_review_date IS NULL OR vw.next_review_date <= $2 THEN 1 ELSE 0 END) AS due_count,
                  ROUND(CASE WHEN COUNT(vw.id) = 0 THEN 0 ELSE SUM(CASE WHEN COALESCE(vw.mastery_level, 0) >= 3 THEN 1 ELSE 0 END) * 100.0 / COUNT(vw.id) END) AS progress
           FROM vocabulary_words vw
           JOIN vocabulary_lists vl ON vw.list_id = vl.id
           WHERE vl.user_id = $1
                 AND $3 = ANY(string_to_array(REPLACE(COALESCE(vw.word_type, ''), ' ', ''), ','))`,
          [data.userId, now, cat],
        );
        return { category: cat, row: rows[0] };
      }));
      const stats = {};
      for (const { category, row } of results) {
        stats[category] = {
          listCount: asInt(row.list_count),
          wordCount: asInt(row.word_count),
          dueCount: asInt(row.due_count),
          progress: asInt(row.progress),
        };
      }
      return stats;
    }

    // Gop getCategoryStats + getReviewStats: 17 query -> 3 query
    case 'getDashboardStats': {
      const now = new Date();
      const catRows = await query(
        // Tach word_type dang ghep ('noun,adjective') thanh tung category rieng
        // de tu da loai duoc dem dung cho moi the loai thay vi bi bo qua.
        `SELECT t.cat,
                COUNT(DISTINCT vl.id) AS list_count,
                COUNT(DISTINCT vw.id) AS word_count,
                COUNT(DISTINCT vw.id) FILTER (WHERE vw.next_review_date IS NULL OR vw.next_review_date <= $2) AS due_count,
                ROUND(CASE WHEN COUNT(DISTINCT vw.id) = 0 THEN 0
                           ELSE COUNT(DISTINCT vw.id) FILTER (WHERE COALESCE(vw.mastery_level, 0) >= 3) * 100.0 / COUNT(DISTINCT vw.id) END) AS progress
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         CROSS JOIN LATERAL unnest(string_to_array(REPLACE(COALESCE(vw.word_type, ''), ' ', ''), ',')) AS t(cat)
         WHERE vl.user_id = $1 AND t.cat = ANY($3::text[])
         GROUP BY t.cat`,
        [data.userId, now, CATEGORIES],
      );
      const categoryStats = {};
      for (const cat of CATEGORIES) {
        categoryStats[cat] = { listCount: 0, wordCount: 0, dueCount: 0, progress: 0 };
      }
      for (const row of catRows) {
        const cat = row.cat || '';
        if (!categoryStats[cat]) continue;
        categoryStats[cat] = {
          listCount: asInt(row.list_count),
          wordCount: asInt(row.word_count),
          dueCount: asInt(row.due_count),
          progress: asInt(row.progress),
        };
      }

      const reviewRows = await query(
        // Luu y: khong duoc de NOT LIKE '%grammar%' o WHERE vi se loai bo cac dong
        // grammar truoc khi FILTER (LIKE '%grammar%') chay -> grammar_due luon = 0.
        // Dieu kien NOT LIKE phai nam trong tung FILTER de dem tu vung, rieng grammar_due dem rieng.
        `SELECT COUNT(*) FILTER (WHERE (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
                                      AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%') AS due_today,
                COUNT(*) FILTER (WHERE vw.mastery_level = 3
                                      AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%') AS total_mastered,
                COUNT(*) FILTER (WHERE COALESCE(vw.word_type, '') NOT LIKE '%grammar%') AS total_words,
                COUNT(*) FILTER (WHERE vw.last_reviewed_at IS NOT NULL AND ${VN_TODAY_SQL}
                                      AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%') AS reviewed_today,
                COUNT(*) FILTER (WHERE (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
                                      AND COALESCE(vw.word_type, '') LIKE '%grammar%') AS grammar_due,
                COUNT(*) FILTER (WHERE vw.last_rating = 3
                                      AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%') AS hard_count,
                COUNT(*) FILTER (WHERE vw.is_favorite IS TRUE) AS favorite_count
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1`,
        [data.userId, now],
      );
      const breakdownRows = await query(
        `SELECT vw.mastery_level, COUNT(*) AS count
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1         AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'
         GROUP BY vw.mastery_level ORDER BY vw.mastery_level`,
        [data.userId],
      );
      const breakdown = {};
      for (const row of breakdownRows) breakdown[asInt(row.mastery_level)] = asInt(row.count);
      return {
        categoryStats,
        reviewStats: {
          dueToday: asInt(reviewRows[0].due_today),
          totalMastered: asInt(reviewRows[0].total_mastered),
          totalWords: asInt(reviewRows[0].total_words),
          reviewedToday: asInt(reviewRows[0].reviewed_today),
          grammarDue: asInt(reviewRows[0].grammar_due),
          favoriteCount: asInt(reviewRows[0].favorite_count),
          hardCount: asInt(reviewRows[0].hard_count),
          breakdown,
        },
      };
    }

    // ---- Words ----
    case 'addVocabularyWord': {
      // Mot list duy nhat cho moi user: bo hoan toan listId/category tu client.
      const listId = await ensureCanonicalList(data.userId);
      const cleanWord = String(data.word || '').trim();
      if (!cleanWord) {
        throw httpError(422, 'VALIDATION_ERROR', 'Tu khong duoc de trong');
      }
      // Chan trung tren toan bo tu cua user (truoc day chi chan trong 1 list).
      const userCheck = await query(
        `SELECT 1 FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND LOWER(vw.word) = LOWER($2) LIMIT 1`,
        [data.userId, cleanWord],
      );
      if (userCheck.length > 0) {
        throw httpError(409, 'CONFLICT', 'Tu nay da ton tai');
      }
      const wordType = (data.wordType || '').trim() || data.category || '';
      const topicTag = String(data.topicTag || '').trim().slice(0, 100);
      const collocations = normalizeCollocations(data.collocations);
      const aiConfigs = await getUserAiConfigs(data.userId);
      const style = await getUserAiExampleStyle(data.userId);
      const chain = createAiChain(aiConfigs);
      // AI lay luon trinh do CEFR + do thong dung (neu client chua gui).
      let wordLevel = normalizeCefrLevel(data.wordLevel);
      let commonness = normalizeCommonness(data.commonness);
      if (wordLevel == null && commonness == null) {
        try {
          const [classified] = await chain.classifyWords(
            { words: [{ word: cleanWord, meaning: data.meaning || '' }] },
            { timeoutMs: BULK_CLASSIFY_TIMEOUT_MS },
          );
          if (classified) {
            wordLevel = classified.level;
            commonness = classified.commonness;
          }
        } catch (_) {
          // AI loi -> van luu tu, chi thieu 2 thong so nay.
        }
      }
      // Sinh vi du truoc khi insert: AI loi -> chi dung cau da kiem duyet, tu van duoc luu.
      const example = await generateExampleOrFallback(
        { word: cleanWord, meaning: data.meaning || '', wordType, topicTag, style },
        { timeoutMs: 10000, chain },
      );
      const rows = await query(
        `INSERT INTO vocabulary_words (list_id, word, pronunciation, meaning, full_details, word_type, topic_tag, common_synonyms, example_sentence, example_translation, example_target, collocations, word_level, commonness)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id`,
        [listId, cleanWord, data.pronunciation || '', data.meaning || '', data.fullDetails || '', wordType, topicTag, (data.commonSynonyms || '').trim(), example.sentence, example.translation, example.target, collocations, wordLevel, commonness],
      );
      return asInt(rows[0].id);
    }

    case 'generateWordExample': {
      const wordId = asInt(data.wordId);
      if (!wordId) throw httpError(422, 'VALIDATION_ERROR', 'Thieu wordId');
      const rows = await query(
        `SELECT vw.word, vw.meaning, vw.word_type, vw.topic_tag, vw.collocations
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vw.id = $1 AND vl.user_id = $2
         LIMIT 1`,
        [wordId, data.userId],
      );
      if (rows.length === 0) throw httpError(404, 'NOT_FOUND', 'Khong tim thay tu nay');
      const row = rows[0];
      return generateExample(
        {
          word: row.word || '',
          meaning: row.meaning || '',
          wordType: row.word_type || '',
          topicTag: row.topic_tag || '',
          style: await getUserAiExampleStyle(data.userId),
        },
        { timeoutMs: 10000, aiConfigs: await getUserAiConfigs(data.userId) },
      );
    }

    case 'updateWordExample': {
      const wordId = asInt(data.wordId);
      if (!wordId) throw httpError(422, 'VALIDATION_ERROR', 'Thieu wordId');
      const sentence = String(data.sentence || '').trim();
      const translation = String(data.translation || '').trim();
      const target = String(data.target || '').trim();
      if (sentence.length > 1000 || translation.length > 1000 || target.length > 255) {
        throw httpError(422, 'VALIDATION_ERROR', 'Vi du qua dai');
      }
      if (sentence && !translation) throw httpError(422, 'VALIDATION_ERROR', 'Thieu ban dich');
      const rows = await query(
        `UPDATE vocabulary_words
         SET example_sentence = $1, example_translation = $2, example_target = $3
         WHERE id = $4
           AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $5)
         RETURNING id`,
        [sentence || null, translation || null, target || null, wordId, data.userId],
      );
      if (rows.length === 0) throw httpError(404, 'NOT_FOUND', 'Khong tim thay tu nay');
      return { sentence, translation, target };
    }

    case 'testAiProvider': {
      let apiKey = String(data.apiKey || '').trim();
      if (isMaskedApiKey(apiKey)) {
        const existing = await getUserAiConfigs(data.userId);
        try {
          apiKey = resolveIncomingAiKey(data, existing);
        } catch (err) {
          return { ok: false, latencyMs: 0, message: err.message };
        }
      }
      return testAiProvider({
        name: data.name,
        baseUrl: data.baseUrl,
        apiKey,
        model: data.model,
      });
    }

    case 'getAiConfigs': {
      const configs = await getUserAiConfigs(data.userId);
      return configs.map(maskAiConfigForClient);
    }

    case 'saveAiConfigs': {
      const existing = await getUserAiConfigs(data.userId);
      const rawList = Array.isArray(data.configs) ? data.configs.slice(0, MAX_AI_CONFIGS) : [];
      const resolvedList = rawList
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          ...item,
          apiKey: resolveIncomingAiKey(item, existing),
        }));
      const configs = normalizeStoredAiConfigs(resolvedList);
      await query('UPDATE users SET ai_configs = $1 WHERE id = $2', [
        JSON.stringify(configs),
        data.userId,
      ]);
      return configs.map(maskAiConfigForClient);
    }

    // Cach AI chon nghia va dat cau vi du (theo tai khoan).
    case 'getAiExampleStyle': {
      return getUserAiExampleStyle(data.userId);
    }

    case 'saveAiExampleStyle': {
      const style = normalizeExampleStyle(data.style);
      await query('UPDATE users SET ai_example_style = $1 WHERE id = $2', [
        JSON.stringify(style),
        data.userId,
      ]);
      return style;
    }

    case 'filterExistingWords': {
      const words = Array.isArray(data.words) ? data.words.map((w) => String(w || '').toLowerCase()).filter(Boolean) : [];
      if (words.length === 0) return [];
      const rows = await query(
        `SELECT DISTINCT LOWER(vw.word) AS w
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND LOWER(vw.word) = ANY($2)`,
        [data.userId, words],
      );
      return rows.map((row) => row.w);
    }

    // Nhu filterExistingWords nhung tra kem nghia + loai tu da luu, de bang
    // import hien duoc nghia cua tu bi trung ngay tai dong do.
    case 'filterExistingWordsDetailed': {
      const words = Array.isArray(data.words)
        ? data.words.map((w) => String(w || '').toLowerCase()).filter(Boolean)
        : [];
      if (words.length === 0) return [];
      const rows = await query(
        `SELECT DISTINCT ON (LOWER(vw.word))
                LOWER(vw.word) AS w, vw.word, vw.meaning, vw.word_type
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND LOWER(vw.word) = ANY($2)
         ORDER BY LOWER(vw.word), vw.id`,
        [data.userId, words],
      );
      return rows.map((row) => ({
        word: row.word || row.w,
        meaning: row.meaning || '',
        wordType: row.word_type || '',
      }));
    }

    // Nghia tieng Viet + loai tu cho danh sach tu nguoi dung dan vao (import).
    // Moi tu loi duoc tra rieng trong `error` de client bo qua va bao lai.
    case 'enrichWords': {
      const rawWords = Array.isArray(data.words) ? data.words : [];
      const words = [];
      const seen = new Set();
      for (const raw of rawWords) {
        const word = String(raw || '').trim().slice(0, 100);
        if (!word) continue;
        const key = word.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        words.push(word);
        if (words.length >= 60) break;
      }
      if (words.length === 0) return [];

      const chain = createAiChain(await getUserAiConfigs(data.userId));
      const style = await getUserAiExampleStyle(data.userId);
      const deadline = Date.now() + BULK_AI_BUDGET_MS;
      const results = [];
      let cursor = 0;
      async function worker() {
        while (true) {
          const index = cursor;
          cursor += 1;
          if (index >= words.length) return;
          const word = words[index];
          try {
            const info = await chain.generateWordInfo(
              { word },
              { timeoutMs: BULK_AI_TIMEOUT_MS, deadline, style },
            );
            results[index] = {
              word,
              meaning: info.meaning,
              wordType: info.wordType,
              collocations: info.collocations,
              synonyms: Array.isArray(info.synonyms) ? info.synonyms : [],
            };
          } catch (error) {
            results[index] = { word, meaning: '', wordType: '', error: error.message };
          }
        }
      }
      await Promise.all(
        Array.from({ length: Math.min(BULK_AI_CONCURRENCY, words.length) }, worker),
      );
      return words.map((word, index) => results[index] || {
        word,
        meaning: '',
        wordType: '',
        error: 'Hết thời gian lấy nghĩa.',
      });
    }

    // ---- Phan loai tu (trang admin tren web) ----
    // Cac tu chua phan loai: thieu CA trinh do (word_level) lan do thong dung.
    case 'getUnclassifiedWords': {
      const limit = Math.min(Math.max(asInt(data.limit) || 100, 1), 100);
      const rows = await query(
        `SELECT vw.id, vw.word, vw.meaning, vw.word_type
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND COALESCE(vw.word_level, '') = ''
               AND vw.commonness IS NULL
         ORDER BY vw.created_at DESC, vw.id DESC
         LIMIT $2`,
        [data.userId, limit],
      );
      return rows.map((row) => ({
        id: asInt(row.id),
        word: row.word || '',
        meaning: row.meaning || '',
        wordType: row.word_type || '',
      }));
    }

    // Dem so tu chua phan loai (thieu CA trinh do lan do thong dung).
    case 'getUnclassifiedCount': {
      const rows = await query(
        `SELECT COUNT(*)::int AS count
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND COALESCE(vw.word_level, '') = ''
               AND vw.commonness IS NULL`,
        [data.userId],
      );
      return { count: rows.length > 0 ? asInt(rows[0].count) : 0 };
    }

    // Phan loai 1 lo tu bang AI: do trinh do CEFR + do thong dung roi luu.
    // AI config gui kem theo request (khong luu vao tai khoan).
    case 'classifyWords': {
      const rawWords = Array.isArray(data.words) ? data.words : [];
      const words = [];
      for (const item of rawWords) {
        const id = asInt(item?.id);
        const word = String(item?.word || '').trim().slice(0, 100);
        if (!id || !word) continue;
        words.push({ id, word, meaning: String(item?.meaning || '').trim().slice(0, 200) });
        if (words.length >= 20) break;
      }
      if (words.length === 0) return { items: [], updated: 0 };

      const provided = data.ai ? sanitizeAiConfigs([data.ai]) : [];
      if (provided.length === 0) {
        throw httpError(422, 'VALIDATION_ERROR', 'Cấu hình AI không hợp lệ (Base URL, API key hoặc model).');
      }

      const chain = createAiChain(provided);
      let results;
      try {
        results = await chain.classifyWords(
          { words },
          { timeoutMs: 40000, deadline: Date.now() + 50000 },
        );
      } catch (error) {
        throw new Error(exampleErrorMessage(error));
      }

      let updated = 0;
      for (const item of results) {
        if (item.level == null && item.commonness == null) continue;
        await query(
          `UPDATE vocabulary_words SET word_level = $1, commonness = $2
           WHERE id = $3 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $4)`,
          [item.level, item.commonness, item.id, data.userId],
        );
        updated += 1;
      }
      return { items: results, updated };
    }

    case 'bulkAddWords': {
      const items = Array.isArray(data.words) ? data.words : [];
      if (items.length === 0) return { insertedCount: 0, updatedCount: 0, failed: [] };

      // Mot list duy nhat cho moi user: bo listId/category tu client.
      const listId = await ensureCanonicalList(data.userId);

      // Loai tu trung (theo user, khong phai chi trong list nay). Lay kem id +
      // nghia de dong thao tac "them nghia" ghi vao dung tu da co.
      const lowerWords = [...new Set(items.map((it) => String(it.word || '').toLowerCase()).filter(Boolean))];
      const existingRows = lowerWords.length > 0 ? await query(
        `SELECT DISTINCT ON (LOWER(vw.word))
                vw.id, LOWER(vw.word) AS w, vw.meaning
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND LOWER(vw.word) = ANY($2)
         ORDER BY LOWER(vw.word), vw.id`,
        [data.userId, lowerWords],
      ) : [];
      const existing = new Map(existingRows.map((row) => [
        row.w,
        { id: asInt(row.id), meaning: row.meaning || '' },
      ]));

      const candidates = [];
      const seenInPayload = new Set();
      let updatedCount = 0;
      for (const it of items) {
        const word = String(it.word || '').trim();
        if (!word) continue;
        const lower = word.toLowerCase();
        const hit = existing.get(lower);
        if (hit) {
          // Chi dong thao tac moi duoc bo sung nghia; dong AI / trung thuong
          // van bi bo qua nhu cu.
          if (it.appendMeaning === true) {
            const before = String(hit.meaning || '').trim();
            const merged = appendMeanings(before, it.meaning || '');
            if (merged !== before) {
              await query(
                `UPDATE vocabulary_words SET meaning = $1
                 WHERE id = $2 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $3)`,
                [merged, hit.id, data.userId],
              );
              hit.meaning = merged;
              updatedCount += 1;
            }
          }
          continue;
        }
        if (seenInPayload.has(lower)) continue;
        seenInPayload.add(lower);
        candidates.push({
          word,
          pronunciation: it.pronunciation || '',
          meaning: it.meaning || '',
          fullDetails: it.fullDetails || '',
          wordType: (it.wordType || '').trim(),
          topicTag: String(it.topicTag || '').trim().slice(0, 100),
          commonSynonyms: (it.commonSynonyms || '').trim(),
          collocations: normalizeCollocations(it.collocations),
          wordLevel: normalizeCefrLevel(it.wordLevel),
          commonness: normalizeCommonness(it.commonness),
        });
      }
      if (candidates.length === 0) return { insertedCount: 0, updatedCount, failed: [] };

      const aiChain = createAiChain(await getUserAiConfigs(data.userId));
      // Moi tu import duoc AI lay luon trinh do CEFR + do thong dung (neu chua co).
      await classifyMissingWords(aiChain, candidates);

      // Sinh vi du truoc khi insert, gioi han concurrency + tong thoi gian.
      const deadline = Date.now() + BULK_AI_BUDGET_MS;
      const usedSentences = new Set();
      // Also cover recently saved chunks of an import. Keep history local.
      const recent = await query(
        `SELECT vw.example_sentence AS sentence, COALESCE(NULLIF(vw.example_target, ''), vw.word) AS target
         FROM vocabulary_words vw JOIN vocabulary_lists vl ON vl.id = vw.list_id
         WHERE vl.user_id = $1 AND COALESCE(vw.example_sentence, '') <> ''
         ORDER BY vw.id DESC LIMIT 150`, [data.userId],
      );
      for (const row of recent) reserveExample(usedSentences, row, true);
      const style = await getUserAiExampleStyle(data.userId);
      const prepared = [];
      const failed = [];
      let cursor = 0;
      async function worker() {
        while (true) {
          const index = cursor;
          cursor += 1;
          if (index >= candidates.length) return;
          const info = candidates[index];
          if (Date.now() > deadline) {
            failed.push({
              word: info.word,
              message: 'Hết thời gian tạo ví dụ.',
              retryable: true,
            });
            continue;
          }
          try {
            const example = await aiChain.generate({ ...info, style }, {
              timeoutMs: BULK_AI_TIMEOUT_MS,
              used: usedSentences,
              deadline,
            });
            prepared.push({ ...info, example });
          } catch (_) {
            // Never replace a rejected example with a repeated template.
            prepared.push({ ...info, example: { sentence: '', translation: '', target: '' } });
          }
        }
      }
      await Promise.all(
        Array.from({ length: Math.min(BULK_AI_CONCURRENCY, candidates.length) }, worker),
      );

      let insertedCount = 0;
      const CHUNK = 100;
      for (let i = 0; i < prepared.length; i += CHUNK) {
        const chunk = prepared.slice(i, i + CHUNK);
        const params = [listId];
        const values = chunk.map((it) => {
          const base = params.length;
          params.push(
            it.word, it.pronunciation, it.meaning, it.fullDetails, it.wordType,
            it.topicTag, it.commonSynonyms,
            it.example.sentence, it.example.translation, it.example.target,
            it.collocations, it.wordLevel, it.commonness,
          );
          return `($1, $${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13})`;
        });
        try {
          const inserted = await query(
            `INSERT INTO vocabulary_words (list_id, word, pronunciation, meaning, full_details, word_type, topic_tag, common_synonyms, example_sentence, example_translation, example_target, collocations, word_level, commonness)
             VALUES ${values.join(', ')}
             RETURNING id`,
            params,
          );
          insertedCount += inserted.length;
        } catch (_) {
          // Loi ca lo - thu tung dong de giu toi da du lieu.
          for (const it of chunk) {
            try {
              await query(
                `INSERT INTO vocabulary_words (list_id, word, pronunciation, meaning, full_details, word_type, topic_tag, common_synonyms, example_sentence, example_translation, example_target, collocations, word_level, commonness)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
                [listId, it.word, it.pronunciation, it.meaning, it.fullDetails, it.wordType, it.topicTag, it.commonSynonyms, it.example.sentence, it.example.translation, it.example.target, it.collocations, it.wordLevel, it.commonness],
              );
              insertedCount += 1;
            } catch (rowError) {
              failed.push({
                word: it.word,
                message: `Lỗi lưu dữ liệu: ${rowError.message}`,
                retryable: false,
              });
            }
          }
        }
      }
      return { insertedCount, updatedCount, failed };
    }

    case 'bulkDeleteWords': {
      const ids = Array.isArray(data.wordIds) ? data.wordIds.map((id) => asInt(id)).filter((id) => id > 0) : [];
      if (ids.length === 0) return { deletedCount: 0 };
      const result = await pool.query(
        'DELETE FROM vocabulary_words WHERE id = ANY($1::int[]) AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $2)',
        [ids, data.userId],
      );
      return { deletedCount: result.rowCount };
    }

    case 'getVocabularyWords': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS}
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
         ORDER BY vw.created_at DESC, vw.id DESC`,
        [data.userId],
      );
      return rows.map(mapWordRow);
    }

    case 'getWordsByCategory': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND $2 = ANY(string_to_array(REPLACE(COALESCE(vw.word_type, ''), ' ', ''), ','))
         ORDER BY vw.created_at DESC`,
        [data.userId, data.category],
      );
      return rows.map(mapWordRow);
    }

    case 'getRecentWords': {
      const limit = Math.min(Math.max(asInt(data.limit) || 20, 1), 100);
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vw.created_at,
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
         ORDER BY vw.created_at DESC
         LIMIT $2`,
        [data.userId, limit],
      );
      return rows.map(mapWordRow);
    }

    case 'getFavoriteWords': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vw.created_at,
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND vw.is_favorite IS TRUE
         ORDER BY vw.created_at DESC, vw.id DESC`,
        [data.userId],
      );
      return rows.map(mapWordRow);
    }

    case 'getHardWords': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vw.last_rating, vw.created_at,
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND vw.last_rating = $2
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'
         ORDER BY vw.last_reviewed_at DESC NULLS LAST, vw.id DESC`,
        [data.userId, 3],
      );
      return rows.map(mapWordRow);
    }

    case 'getWordsMissingPronunciation': {
      const rows = await query(
        `SELECT vw.id, vw.word
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.pronunciation IS NULL OR vw.pronunciation = '')
         ORDER BY vw.created_at ASC`,
        [data.userId],
      );
      return rows;
    }

    case 'getUntaggedWords': {
      const rows = await query(
        `SELECT vw.id, vw.word, vw.pronunciation, vw.meaning, vw.full_details, vw.example_sentence, vw.example_translation, vw.example_target, vw.common_synonyms, vw.topic_tag
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.word_type IS NULL OR vw.word_type = '')
         ORDER BY vw.created_at ASC`,
        [data.userId],
      );
      return rows;
    }

    case 'updateWordPronunciation':
      await query(
        'UPDATE vocabulary_words SET pronunciation = $1 WHERE id = $2 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $3)',
        [data.pronunciation || '', data.wordId, data.userId]);
      return null;

    case 'updateWordFavorite': {
      const isFavorite = Boolean(data.isFavorite);
      await query(
        'UPDATE vocabulary_words SET is_favorite = $1 WHERE id = $2 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $3)',
        [isFavorite, data.wordId, data.userId]);
      return null;
    }

    case 'updateWordMastered':
      await query(
        'UPDATE vocabulary_words SET is_mastered = $1 WHERE id = $2 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $3)',
        [data.isMastered, data.wordId, data.userId]);
      return null;

    case 'deleteVocabularyWord':
      await query(
        'DELETE FROM vocabulary_words WHERE id = $1 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $2)',
        [data.wordId, data.userId]);
      return null;

    case 'updateVocabularyWordDetails': {
      const wordId = asInt(data.wordId);
      const current = await query(
        `SELECT vw.word
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vw.id = $1 AND vl.user_id = $2
         LIMIT 1`,
        [wordId, data.userId],
      );
      if (current.length === 0) throw httpError(404, 'NOT_FOUND', 'Khong tim thay tu nay');

      const meaning = (data.meaning || '').trim();
      const pronunciation = (data.pronunciation || '').trim();
      const fullDetails = (data.fullDetails || '').trim();
      const wordType = (data.wordType || '').trim();
      const topicTag = String(data.topicTag || '').trim().slice(0, 100);
      const commonSynonyms = (data.commonSynonyms || '').trim();
      const refreshExample = data.refreshExample === true;
      const example = refreshExample
        ? await generateExampleOrFallback(
            {
              word: current[0].word,
              meaning,
              wordType,
              topicTag,
              style: await getUserAiExampleStyle(data.userId),
            },
            { timeoutMs: 10000, aiConfigs: await getUserAiConfigs(data.userId) },
          )
        : null;
      const values = [meaning, pronunciation, fullDetails, wordType, topicTag, commonSynonyms];
      let sql = `UPDATE vocabulary_words SET meaning = $1, pronunciation = $2, full_details = $3, word_type = $4, topic_tag = $5,
         common_synonyms = $6`;
      if (example?.sentence) {
        values.push(example.sentence, example.translation, example.target);
        sql += ', example_sentence = $7, example_translation = $8, example_target = $9';
      }
      const idParam = values.length + 1;
      const userParam = values.length + 2;
      sql += ` WHERE id = $${idParam} AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $${userParam})`;
      values.push(wordId, data.userId);
      await query(sql, values);
      return example?.sentence ? example : null;
    }

    case 'updateVocabularyWord': {
      const word = (data.word || '').trim();
      if (!word) throw httpError(422, 'VALIDATION_ERROR', 'Tu khong duoc de trong');
      const wordId = asInt(data.wordId);
      if (!wordId) throw httpError(422, 'VALIDATION_ERROR', 'Thieu wordId');
      const dupCheck = await query(
        `SELECT 1 FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND LOWER(vw.word) = LOWER($2) AND vw.id <> $3
         LIMIT 1`,
        [data.userId, word, wordId],
      );
      if (dupCheck.length > 0) {
        throw httpError(409, 'CONFLICT', 'Tu nay da ton tai');
      }
      const pronunciation = (data.pronunciation || '').trim();
      const meaning = (data.meaning || '').trim();
      const fullDetails = (data.fullDetails || '').trim();
      const wordType = (data.wordType || '').trim();
      const topicTag = String(data.topicTag || '').trim().slice(0, 100);
      const commonSynonyms = (data.commonSynonyms || '').trim();
      // Cho phep sua cum tu khi sua tu; khong gui -> giu nguyen.
      const collocations = data.collocations === undefined
        ? null
        : normalizeCollocations(data.collocations);
      // v9: do thong dung (1-10) + trinh do CEFR. Cap nhat doc lap tung key:
      // khong gui key -> giu nguyen gia tri cu trong DB (tranh ghi de NULL).
      const commonness = data.commonness === undefined
        ? undefined
        : normalizeCommonness(data.commonness);
      const wordLevel = data.wordLevel === undefined
        ? undefined
        : normalizeCefrLevel(data.wordLevel);
      const example = await generateExampleOrFallback(
        { word, meaning, wordType, topicTag, style: await getUserAiExampleStyle(data.userId) },
        { timeoutMs: 10000, aiConfigs: await getUserAiConfigs(data.userId) },
      );

      const values = [word, pronunciation, meaning, fullDetails, wordType, topicTag, commonSynonyms,
        example.sentence, example.translation, example.target, wordId, data.userId,
        collocations];
      const metaClauses = [];
      if (commonness !== undefined) {
        values.push(commonness);
        metaClauses.push(`commonness = $${values.length}`);
      }
      if (wordLevel !== undefined) {
        values.push(wordLevel);
        metaClauses.push(`word_level = $${values.length}`);
      }
      const metaSql = metaClauses.length > 0 ? `, ${metaClauses.join(', ')}` : '';
      const rows = await query(
        `UPDATE vocabulary_words SET word = $1, pronunciation = $2, meaning = $3, full_details = $4, word_type = $5, topic_tag = $6,
         common_synonyms = $7,
         example_sentence = CASE WHEN $8 = '' AND word = $1 THEN example_sentence ELSE $8 END,
         example_translation = CASE WHEN $8 = '' AND word = $1 THEN example_translation ELSE $9 END,
         example_target = CASE WHEN $8 = '' AND word = $1 THEN example_target ELSE $10 END,
         collocations = COALESCE($13, collocations)${metaSql}
         WHERE id = $11 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $12)
         RETURNING id`,
        values,
      );
      if (rows.length === 0) throw httpError(404, 'NOT_FOUND', 'Khong tim thay tu nay');
      return example.sentence ? example : null;
    }

    // v9: chi cap nhat 2 field phu (do thong dung + trinh do) - dung khi nguoi
    // dung cham chip ngay tren the on tap/luyen tap. Khong dung toi field khac.
    case 'updateWordMeta': {
      const commonness = normalizeCommonness(data.commonness);
      const wordLevel = normalizeCefrLevel(data.wordLevel);
      await query(
        `UPDATE vocabulary_words SET commonness = $1, word_level = $2
         WHERE id = $3 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $4)`,
        [commonness, wordLevel, data.wordId, data.userId],
      );
      return null;
    }

    case 'updateWordReview': {
      const wordId = asInt(data.wordId);
      if (wordId <= 0) throw httpError(422, 'VALIDATION_ERROR', 'Thieu wordId hop le');
      const reviewCount = asInt(data.reviewCount);
      const correctStreak = asInt(data.correctStreak);
      const intervalDays = asInt(data.intervalDays);
      const masteryLevel = asInt(data.masteryLevel);
      const lapseCount = asInt(data.lapseCount);
      const lastRating = asInt(data.lastRating);
      const easeFactor = Number(data.easeFactor);
      if (
        reviewCount < 0 ||
        correctStreak < 0 ||
        lapseCount < 0 ||
        intervalDays < 0 ||
        intervalDays > 3650 ||
        masteryLevel < 0 ||
        masteryLevel > 3 ||
        lastRating < 0 ||
        lastRating > 5 ||
        !Number.isFinite(easeFactor) ||
        easeFactor < 1.3 ||
        easeFactor > 5.0
      ) {
        throw httpError(422, 'VALIDATION_ERROR', 'Thong so SRS khong hop le');
      }
      if (!data.nextReviewDate) {
        throw httpError(422, 'VALIDATION_ERROR', 'Thieu nextReviewDate');
      }
      const nextReviewDate = new Date(data.nextReviewDate);
      if (Number.isNaN(nextReviewDate.getTime())) {
        throw httpError(422, 'VALIDATION_ERROR', 'nextReviewDate khong hop le');
      }
      await query(
        `UPDATE vocabulary_words
         SET review_count = $1, correct_streak = $2, ease_factor = $3, interval_days = $4,
             next_review_date = $5, last_reviewed_at = CURRENT_TIMESTAMP, mastery_level = $6,
             is_mastered = $7, lapse_count = $8, last_rating = $9
         WHERE id = $10 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $11)`,
        [reviewCount, correctStreak, easeFactor, intervalDays, nextReviewDate, masteryLevel, masteryLevel >= 3, lapseCount, lastRating, wordId, data.userId],
      );
      return null;
    }

    // ---- Review ----
    case 'getWordsDueForReview': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS}
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'
         ORDER BY COALESCE(vw.next_review_date, CURRENT_TIMESTAMP) ASC`,
        [data.userId, new Date()],
      );
      return rows.map(mapWordRow);
    }

    case 'getAllWordsDueForReview': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'
         ORDER BY COALESCE(vw.next_review_date, CURRENT_TIMESTAMP) ASC`,
        [data.userId, new Date()],
      );
      return rows.map(mapWordRow);
    }

    case 'getWordsDueForReviewByCategory': {
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND $2 = ANY(string_to_array(REPLACE(COALESCE(vw.word_type, ''), ' ', ''), ','))
               AND (vw.next_review_date IS NULL OR vw.next_review_date <= $3)
         ORDER BY COALESCE(vw.next_review_date, CURRENT_TIMESTAMP) ASC`,
        [data.userId, data.category, new Date()],
      );
      return rows.map(mapWordRow);
    }

    case 'getWordsDueForReviewGrammar': {
      // ON tap cau truc: lay cac tu co 'grammar' trong word_type (bao gom tu lai loai
      // nhu 'noun,grammar' - nhung tu nay da bi loai khoi on tap tu vung).
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
               AND COALESCE(vw.word_type, '') LIKE '%grammar%'
         ORDER BY COALESCE(vw.next_review_date, CURRENT_TIMESTAMP) ASC`,
        [data.userId, new Date()],
      );
      return rows.map(mapWordRow);
    }


    case 'getReviewStats': {
      const due = await query(
        `SELECT COUNT(*) AS count FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'`,
        [data.userId, new Date()],
      );
      const mastered = await query(
        `SELECT COUNT(*) AS count FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND vw.mastery_level = 3
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'`,
        [data.userId],
      );
      const total = await query(
        `SELECT COUNT(*) AS count FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'`,
        [data.userId],
      );
      const reviewedToday = await query(
        `SELECT COUNT(*) AS count FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND vw.last_reviewed_at IS NOT NULL AND ${VN_TODAY_SQL}
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'`,
        [data.userId],
      );
      const breakdownRows = await query(
        `SELECT vw.mastery_level, COUNT(*) AS count
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND COALESCE(vw.word_type, '') NOT LIKE '%grammar%'
         GROUP BY vw.mastery_level ORDER BY vw.mastery_level`,
        [data.userId],
      );
      const breakdown = {};
      for (const row of breakdownRows) breakdown[asInt(row.mastery_level)] = asInt(row.count);
      const grammarDue = await query(
        `SELECT COUNT(*) AS count FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND (vw.next_review_date IS NULL OR vw.next_review_date <= $2)
               AND COALESCE(vw.word_type, '') LIKE '%grammar%'`,
        [data.userId, new Date()],
      );
      return {
        dueToday: asInt(due[0].count),
        totalMastered: asInt(mastered[0].count),
        totalWords: asInt(total[0].count),
        reviewedToday: asInt(reviewedToday[0].count),
        grammarDue: asInt(grammarDue[0].count),
        breakdown,
      };
    }

    // Read-only: dung luong DB (toan DB + cua user hien tai)
    case 'getStorageStats': {
      const db = await query('SELECT pg_database_size(current_database()) AS bytes');
      const tables = await query(
        `SELECT relname AS name, pg_total_relation_size(relid) AS bytes
         FROM pg_catalog.pg_statio_user_tables
         ORDER BY pg_total_relation_size(relid) DESC`,
      );
      const counts = await query(
        `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM vocabulary_lists) AS lists,
                (SELECT COUNT(*) FROM vocabulary_words) AS words`,
      );
      const mine = await query(
        `SELECT COUNT(vw.id) AS words, COALESCE(SUM(pg_column_size(vw)), 0) AS bytes
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1`,
        [data.userId],
      );
      return {
        dbBytes: Number(db[0].bytes),
        tables: tables.map((t) => ({ name: t.name, bytes: Number(t.bytes) })),
        totalUsers: asInt(counts[0].users),
        totalLists: asInt(counts[0].lists),
        totalWords: asInt(counts[0].words),
        myWords: asInt(mine[0].words),
        myBytes: Number(mine[0].bytes),
      };
    }

    case 'getListMasteryBreakdown': {
      const rows = await query(
        `SELECT vw.mastery_level, COUNT(*) AS count FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 GROUP BY vw.mastery_level ORDER BY vw.mastery_level`,
        [data.userId],
      );
      const breakdown = {};
      for (const row of rows) breakdown[asInt(row.mastery_level)] = asInt(row.count);
      return breakdown;
    }

    case 'getCategoryMasteryBreakdown': {
      const rows = await query(
        `SELECT vw.mastery_level, COUNT(*) AS count
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND vw.word_type = $2
         GROUP BY vw.mastery_level ORDER BY vw.mastery_level`,
        [data.userId, data.category],
      );
      const breakdown = {};
      for (const row of rows) breakdown[asInt(row.mastery_level)] = asInt(row.count);
      return breakdown;
    }

    // ---- Search ----
    // Toan bo tu cua user voi payload nhe -> client loc ngay tai may.
    case 'getWordIndex': {
      const rows = await query(
        `SELECT vw.id, vw.word, vw.meaning, vw.word_type, vw.topic_tag, vw.collocations,
                vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
         ORDER BY vw.word ASC`,
        [data.userId],
      );
      return rows.map((row) => ({
        id: asInt(row.id),
        word: row.word || '',
        meaning: row.meaning || '',
        word_type: row.word_type || '',
        topic_tag: row.topic_tag || '',
        list_id: asInt(row.list_id),
      }));
    }

    // Lay field nang (khong co trong getWordIndex) khi mo sheet sua tu.
    case 'getWordDetails': {
      const rows = await query(
        `SELECT vw.full_details, vw.common_synonyms, vw.commonness, vw.word_level
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vw.id = $1 AND vl.user_id = $2 LIMIT 1`,
        [data.wordId, data.userId],
      );
      if (rows.length === 0) return null;
      return {
        full_details: rows[0].full_details || '',
        common_synonyms: rows[0].common_synonyms || '',
        commonness: (rows[0].commonness === null || rows[0].commonness === undefined) ? null : asInt(rows[0].commonness),
        word_level: rows[0].word_level || null,
      };
    }

    // Tim kiem tren toan bo tu da luu cua user (word / meaning / topic_tag).
    case 'searchWord': {
      const q = String(data.query || '').trim().toLowerCase();
      if (!q) return [];
      const rows = await query(
        `SELECT ${WORD_SELECT_COLS},
                vw.created_at, vl.id AS list_id
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1
               AND (LOWER(vw.word) LIKE $2 OR LOWER(vw.meaning) LIKE $2 OR LOWER(vw.topic_tag) LIKE $2)
         ORDER BY vw.word ASC
         LIMIT 200`,
        [data.userId, `%${q}%`],
      );
      return rows.map(mapWordRow);
    }

    case 'findWordByText': {
      const rows = await query(
        `SELECT vw.word, vw.pronunciation, vw.meaning
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND LOWER(vw.word) = LOWER($2)
         LIMIT 1`,
        [data.userId, data.word],
      );
      if (rows.length === 0) return { found: false };
      return {
        found: true,
        word: rows[0].word || '',
        pronunciation: rows[0].pronunciation || '',
        meaning: rows[0].meaning || '',
      };
    }

    // Sua cau vi du bi trung cho chinh user dang dang nhap. Truoc day
    // templateExample() chi co 1 cau co dinh cho moi loai tu, nen mot lo
    // import lon tao ra nhieu cau giong het nhau ("The X was easy to
    // recognize."). Action nay sinh lai bang template bank da da dang.
    case 'repairDuplicateExamples': {
      const apply = Boolean(data.apply);
      const limit = asInt(data.limit) || 0;

      const rows = await query(
        `SELECT vw.id, vw.word, vw.meaning, vw.word_type, vw.example_sentence
         FROM vocabulary_words vw
         JOIN vocabulary_lists vl ON vw.list_id = vl.id
         WHERE vl.user_id = $1 AND COALESCE(vw.example_sentence, '') <> ''
         ORDER BY vw.id
         ${limit > 0 ? 'LIMIT ' + Math.min(limit, 2000) : ''}`,
        [data.userId],
      );

      // Nhom theo "skeleton" = cau da bo tu di chinh -> hai tu cung khuon
      // cau se ra cung mot skeleton.
      const groups = new Map();
      for (const row of rows) {
        const word = String(row.word || '').toLowerCase().replace(/\s+/g, ' ').trim();
        let skeleton = normalizeSentenceKey(row.example_sentence);
        if (word) {
          const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          skeleton = skeleton.replace(new RegExp(escaped, 'g'), '{w}');
        }
        if (!groups.has(skeleton)) groups.set(skeleton, []);
        groups.get(skeleton).push(row);
      }

      const duplicateGroups = [...groups.entries()].filter(([, list]) => list.length > 1);
      const clicheGroups = [...groups.entries()].filter(([skeleton]) => LEGACY_CLICHES.includes(skeleton));

      const targets = new Map();
      for (const [skeleton, list] of [...duplicateGroups, ...clicheGroups]) {
        for (const row of list) targets.set(asInt(row.id), row);
      }

      const report = {
        scanned: rows.length,
        duplicateGroups: duplicateGroups.length,
        clicheGroups: clicheGroups.length,
        toFix: targets.size,
        applied: false,
        updated: 0,
        preview: [],
      };

      if (targets.size === 0) return report;

      // Cau cua tu khong sua duoc giu vao `used` de cau moi sinh ra khong
      // trung voi chung (vd tu do co cau rieng tu AI).
      const used = new Set();
      for (const row of rows) {
        if (!targets.has(asInt(row.id))) used.add(normalizeSentenceKey(row.example_sentence));
      }

      const plan = [];
      for (const row of targets.values()) {
        const next = templateExample(
          { word: row.word, meaning: row.meaning || '', wordType: row.word_type || '' },
          { used },
        );
        plan.push({ id: asInt(row.id), word: row.word, before: row.example_sentence, next });
      }

      report.preview = plan.slice(0, 8).map((item) => ({
        word: item.word,
        before: item.before,
        after: item.next.sentence,
        translation: item.next.translation,
      }));

      if (!apply) return report;

      for (const item of plan) {
        await query(
          `UPDATE vocabulary_words
           SET example_sentence = $1, example_translation = $2, example_target = $3
           WHERE id = $4 AND list_id IN (SELECT id FROM vocabulary_lists WHERE user_id = $5)`,
          [item.next.sentence, item.next.translation, item.next.target, item.id, data.userId],
        );
        report.updated += 1;
      }
      report.applied = true;
      return report;
    }

    case 'syncObsidianVocab':
      return syncObsidianVocab({ query, userId: data.userId });

    default:
      throw httpError(400, 'BAD_REQUEST', 'Unknown action: ' + action);
  }
}

const PUBLIC_ACTIONS = new Set(['init', 'registerUser', 'loginUser']);
const VERCEL_REQ_CTX_SYMBOL = Symbol.for('@vercel/request-context');

function runInBackground(promise) {
  const task = Promise.resolve(promise).catch((err) => {
    console.error('Background task error:', err);
  });
  const ctxHolder = globalThis[VERCEL_REQ_CTX_SYMBOL];
  const ctx = ctxHolder && typeof ctxHolder.get === 'function' ? ctxHolder.get() : null;
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(task);
  }
  return task;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const payload = readPayload(req);
    let data = payload.data || {};

    if (!PUBLIC_ACTIONS.has(payload.action)) {
      const header = req.headers['authorization'] || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Thieu token xac thuc' });
        return;
      }
      const rows = await query(
        'SELECT user_id FROM auth_tokens WHERE token = $1 AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP) LIMIT 1',
        [token],
      );
      if (rows.length === 0) {
        res.status(401).json({ error: 'Phien dang nhap het han. Vui long dang nhap lai.' });
        return;
      }
      // userId luon lay tu token - khong tin client gui len
      data = { ...data, userId: asInt(rows[0].user_id), currentToken: token };
    }

    const result = await handleAction(payload.action, data);
    if (shouldSyncObsidian(payload.action, result)) {
      runInBackground(syncObsidianForUserSafe({ query, userId: data.userId }));
    }
    res.status(200).json({ data: result });
  } catch (error) {
    console.error(error);
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON body.' });
      return;
    }
    const status = Number.isInteger(error?.status) ? error.status : 500;
    const message = status === 500 ? 'Internal server error.' : (error.message || 'Request failed.');
    res.status(status).json({ error: message });
  }
};
