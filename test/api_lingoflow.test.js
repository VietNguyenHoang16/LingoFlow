const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const dbPath = path.resolve(__dirname, '../api/_lib/db.js');
const xaiPath = path.resolve(__dirname, '../api/_lib/xai.js');
const obsidianPath = path.resolve(__dirname, '../api/_lib/obsidianSync.js');
const handlerPath = path.resolve(__dirname, '../api/lingoflow.js');

function loadHandlerWithMockDb(queryImpl) {
  delete require.cache[handlerPath];
  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      pool: { query: async (sql, params) => ({ rows: await queryImpl(sql, params), rowCount: 0 }) },
      query: queryImpl,
    },
  };
  require.cache[obsidianPath] = {
    id: obsidianPath,
    filename: obsidianPath,
    loaded: true,
    exports: {
      shouldSyncObsidian: () => false,
      syncObsidianForUserSafe: async () => ({ synced: false }),
      syncObsidianVocab: async () => ({ synced: false }),
    },
  };
  const realXai = require(xaiPath);
  require.cache[xaiPath] = {
    id: xaiPath,
    filename: xaiPath,
    loaded: true,
    exports: {
      ...realXai,
      generateExample: async ({ word }) => ({
        sentence: `I practice ${word} daily.`,
        translation: `Toi luyen ${word} moi ngay.`,
        target: word,
      }),
    },
  };
  return require(handlerPath);
}

async function invoke(handler, { action, data, token = 'tok-123', rawBody } = {}) {
  let statusCode = 200;
  let body = null;
  const req = {
    method: 'POST',
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: rawBody !== undefined ? rawBody : { action, data },
  };
  const res = {
    setHeader() {},
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
  await handler(req, res);
  return { statusCode, body };
}

function baseMock(sql, params, custom) {
  if (sql.includes('FROM auth_tokens')) return [{ user_id: 42 }];
  if (sql.includes('CREATE TABLE IF NOT EXISTS schema_meta')) return [];
  if (sql.includes('SELECT version FROM schema_meta')) return [{ version: 99 }];
  if (sql.includes('FROM information_schema.columns')) return [{ column_name: 'ok' }];
  if (sql.includes('SELECT ai_configs FROM users')) return [{ ai_configs: null }];
  if (sql.includes('SELECT ai_example_style FROM users')) return [{ ai_example_style: null }];
  return custom(sql, params);
}

test('findWordByText scopes query to authenticated userId', async () => {
  const calls = [];
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    calls.push({ sql, params });
    return baseMock(sql, params, (s) => {
      if (s.includes('FROM vocabulary_words vw') && s.includes('LOWER(vw.word) = LOWER($2)')) {
        return [{ word: 'focus', pronunciation: 'fəʊkəs', meaning: 'tập trung' }];
      }
      return [];
    });
  });

  const res = await invoke(handler, { action: 'findWordByText', data: { word: 'focus' } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.found, true);

  const findCall = calls.find((c) => c.sql.includes('LOWER(vw.word) = LOWER($2)'));
  assert.ok(findCall, 'expected user-scoped findWordByText SQL');
  assert.match(findCall.sql, /vl\.user_id\s*=\s*\$1/);
  assert.deepEqual(findCall.params, [42, 'focus']);
});

test('repairDuplicateExamples repairs clichés and scopes UPDATE by user_id', async () => {
  const updates = [];
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s, p) => {
      if (s.includes('SELECT vw.id, vw.word, vw.meaning, vw.word_type, vw.example_sentence')) {
        return [
          {
            id: 1,
            word: 'apple',
            meaning: 'quả táo',
            word_type: 'noun',
            example_sentence: 'The apple was easy to recognize.',
          },
          {
            id: 2,
            word: 'run',
            meaning: 'chạy',
            word_type: 'verb',
            example_sentence: 'I try to run every day.',
          },
        ];
      }
      if (s.startsWith('UPDATE vocabulary_words')) {
        updates.push({ sql: s, params: p });
        return [{ id: p[3] }];
      }
      return [];
    });
  });

  const res = await invoke(handler, {
    action: 'repairDuplicateExamples',
    data: { apply: true },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.clicheGroups, 2);
  assert.equal(res.body.data.updated, 2);
  assert.equal(updates.length, 2);
  for (const u of updates) {
    assert.match(u.sql, /vocabulary_lists WHERE user_id = \$5/);
    assert.equal(u.params[4], 42);
  }
});

test('updateVocabularyWord updates commonness without wiping word_level', async () => {
  let updateCall = null;
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s, p) => {
      if (s.includes('AND vw.id <> $3')) return [];
      if (s.startsWith('UPDATE vocabulary_words')) {
        updateCall = { sql: s, params: p };
        return [{ id: 10 }];
      }
      return [];
    });
  });

  const res = await invoke(handler, {
    action: 'updateVocabularyWord',
    data: { wordId: 10, word: 'focus', meaning: 'tập trung', commonness: 8 },
  });
  assert.equal(res.statusCode, 200);
  assert.ok(updateCall);
  assert.match(updateCall.sql, /commonness\s*=\s*\$14/);
  assert.doesNotMatch(updateCall.sql, /word_level\s*=/);
  assert.equal(updateCall.params[13], 8);
});

test('updateVocabularyWord rejects empty word with 422 and duplicate with 409', async () => {
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s) => {
      if (s.includes('AND vw.id <> $3')) return [{ '?column?': 1 }];
      return [];
    });
  });

  const emptyRes = await invoke(handler, {
    action: 'updateVocabularyWord',
    data: { wordId: 10, word: '   ', meaning: 'test' },
  });
  assert.equal(emptyRes.statusCode, 422);

  const dupRes = await invoke(handler, {
    action: 'updateVocabularyWord',
    data: { wordId: 10, word: 'focus', meaning: 'test' },
  });
  assert.equal(dupRes.statusCode, 409);
});

test('updateWordMeta normalizes invalid CEFR level to null', async () => {
  let updateCall = null;
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s, p) => {
      if (s.startsWith('UPDATE vocabulary_words SET commonness')) {
        updateCall = { sql: s, params: p };
        return [];
      }
      return [];
    });
  });

  const res = await invoke(handler, {
    action: 'updateWordMeta',
    data: { wordId: 5, commonness: 12, wordLevel: 'invalid' },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(updateCall.params[0], 10);
  assert.equal(updateCall.params[1], null);
});

test('handler maps invalid JSON, unknown action, and raw DB error safely', async () => {
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s) => {
      if (s.includes('SELECT vw.id, vw.word, vw.pronunciation')) {
        throw new Error('SECRET_DB_STACK_DETAIL');
      }
      return [];
    });
  });

  const badJson = await invoke(handler, { rawBody: '{not-json' });
  assert.equal(badJson.statusCode, 400);

  const unknown = await invoke(handler, { action: 'doesNotExist', data: {} });
  assert.equal(unknown.statusCode, 400);

  const dbFail = await invoke(handler, { action: 'getVocabularyWords', data: {} });
  assert.equal(dbFail.statusCode, 500);
  assert.equal(dbFail.body.error, 'Internal server error.');
});
