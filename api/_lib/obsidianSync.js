const DEFAULT_BRANCH = 'main';
const DEFAULT_PATH = 'Vocab/LingoFlow.md';
const GITHUB_TIMEOUT_MS = 5000;

function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 11) {
    return digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return digits.slice(1);
  }
  return digits;
}

const SYNC_ACTIONS = new Set([
  'addVocabularyWord',
  'bulkAddWords',
  'deleteVocabularyWord',
  'bulkDeleteWords',
  'updateVocabularyWord',
  'updateVocabularyWordDetails',
]);

function cleanSingleLine(value) {
  return String(value || '')
    .replace(/\r?\n+/g, '; ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatVocabMarkdown(rows) {
  const lines = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const word = cleanSingleLine(row && row.word);
    if (!word) continue;
    const meaning = cleanSingleLine(row && row.meaning);
    lines.push(meaning ? `- **${word}** — ${meaning}` : `- **${word}**`);
  }

  const header = [
    '# LingoFlow Vocabulary',
    '',
    `Tổng số từ: **${lines.length}**`,
    '',
    '#vocabulary',
    '',
  ];

  if (lines.length === 0) {
    return `${header.join('\n')}_Chưa có từ vựng nào._\n`;
  }
  return `${header.join('\n')}${lines.join('\n')}\n`;
}

function shouldSyncObsidian(action, result) {
  if (!SYNC_ACTIONS.has(action)) return false;
  if (action === 'bulkAddWords') {
    return Boolean(result && (result.insertedCount > 0 || result.updatedCount > 0));
  }
  if (action === 'bulkDeleteWords') {
    return Boolean(result && result.deletedCount > 0);
  }
  return true;
}

function encodeGitHubPath(filePath) {
  return String(filePath || '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'LingoFlow-Obsidian-Sync',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function fetchGitHubFile({ repo, branch, filePath, token, fetchImpl }) {
  const encodedPath = encodeGitHubPath(filePath);
  const url = `https://api.github.com/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    cache: 'no-store',
    headers: githubHeaders(token),
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  if (res.status === 404) {
    return { exists: false, sha: null, content: null };
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`GitHub GET failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data.content
    ? Buffer.from(String(data.content).replace(/\n/g, ''), 'base64').toString('utf8')
    : '';
  return {
    exists: true,
    sha: data.sha || null,
    content,
  };
}

async function putGitHubFile({ repo, branch, filePath, token, markdown, sha, wordCount, fetchImpl }) {
  const encodedPath = encodeGitHubPath(filePath);
  const url = `https://api.github.com/repos/${repo}/contents/${encodedPath}`;
  const body = {
    message: `chore(vocab): sync LingoFlow vocabulary (${wordCount} words)`,
    content: Buffer.from(markdown, 'utf8').toString('base64'),
    branch,
    ...(sha ? { sha } : {}),
  };
  const res = await fetchImpl(url, {
    method: 'PUT',
    headers: {
      ...githubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  return res;
}

async function syncObsidianVocab({
  query,
  userId,
  fetchImpl = globalThis.fetch,
  env = process.env,
  batch = false,
}) {
  const token = String(env.GITHUB_TOKEN || '').trim();
  if (!token) {
    return { synced: false, skipped: true, reason: 'missing_token' };
  }
  if (!userId) {
    return { synced: false, skipped: true, reason: 'missing_user' };
  }

  const repo = String(env.OBSIDIAN_REPO || '').trim();
  const syncPhone = String(env.OBSIDIAN_SYNC_PHONE || '').trim();
  if (!repo || !syncPhone) {
    return { synced: false, skipped: true, reason: 'missing_config' };
  }

  const users = await query('SELECT phone_number FROM users WHERE id = $1 LIMIT 1', [userId]);
  const phone = users.length > 0 ? String(users[0].phone_number || '').trim() : '';
  if (normalizePhone(phone) !== normalizePhone(syncPhone)) {
    return { synced: false, skipped: true, reason: 'user_mismatch' };
  }

  const exportNow = () => exportLatest({ query, userId, fetchImpl, env, repo, token });
  return batch ? enqueue(userId, exportNow) : exportNow();
}

async function exportLatest({ query, userId, fetchImpl, env, repo, token }) {
  const branch = String(env.OBSIDIAN_BRANCH || DEFAULT_BRANCH).trim();
  const filePath = String(env.OBSIDIAN_VOCAB_PATH || DEFAULT_PATH).trim();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await fetchGitHubFile({ repo, branch, filePath, token, fetchImpl });
    // Bind the DB snapshot to the GitHub version observed BEFORE reading it.
    // A competing write invalidates that SHA. Never reuse rows on retry.
    if (current.exists && !current.sha) throw new Error('Missing GitHub file SHA');
    const rows = await query(
      `SELECT vw.word, vw.meaning
       FROM vocabulary_words vw
       JOIN vocabulary_lists vl ON vw.list_id = vl.id
       WHERE vl.user_id = $1
       ORDER BY vw.created_at DESC, vw.id DESC`,
      [userId],
    );
    const markdown = formatVocabMarkdown(rows);
    if (current.exists && current.content === markdown) {
      return {
        synced: false,
        unchanged: true,
        count: rows.length,
        path: filePath,
      };
    }

    const putRes = await putGitHubFile({
      repo,
      branch,
      filePath,
      token,
      markdown,
      sha: current.sha,
      wordCount: rows.length,
      fetchImpl,
    });
    if (putRes.ok) {
      return {
        synced: true,
        count: rows.length,
        path: filePath,
      };
    }
    // Concurrent creation can return 422 when the file now requires a SHA.
    if (attempt < 2 && (putRes.status === 409 || (!current.exists && putRes.status === 422))) {
      continue;
    }
    const errText = await putRes.text().catch(() => '');
    throw new Error(`GitHub PUT failed (${putRes.status}): ${errText.slice(0, 200)}`);
  }

  return { synced: false, skipped: true, reason: 'conflict' };
}

// Fixed window, not a resettable timer: continuous edits cannot starve the
// export or keep extending the first request's background lifetime.
// Each Vercel instance has its own map. Cross-instance safety relies on SHA.
const pending = new Map();
const BATCH_MS = 11000;

function enqueue(userId, exportNow) {
  const key = String(userId);
  if (pending.has(key)) return pending.get(key);
  const task = new Promise(resolve => setTimeout(resolve, BATCH_MS)).then(() => {
    // Detach BEFORE the first read. Edits during export need a new batch.
    pending.delete(key);
    return exportNow();
  });
  pending.set(key, task);
  return task;
}

async function syncObsidianForUserSafe(opts) {
  try {
    return await syncObsidianVocab({ ...opts, batch: true });
  } catch (error) {
    console.error('Obsidian vocab sync failed:', error);
    return { synced: false, error: error.message || 'sync_failed' };
  }
}

module.exports = {
  formatVocabMarkdown,
  shouldSyncObsidian,
  syncObsidianVocab,
  syncObsidianForUserSafe,
};
