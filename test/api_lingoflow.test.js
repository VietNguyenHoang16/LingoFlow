const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const dbPath = path.resolve(__dirname, '../api/_lib/db.js');
const xaiPath = path.resolve(__dirname, '../api/_lib/xai.js');
const obsidianPath = path.resolve(__dirname, '../api/_lib/obsidianSync.js');
const handlerPath = path.resolve(__dirname, '../api/lingoflow.js');

function loadHandlerWithMockDb(queryImpl, obsidianOverrides = {}) {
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
      ...obsidianOverrides,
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

test('updateWordReview validates SRS payload and rejects malformed fields with 422', async () => {
  let updateCall = null;
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s, p) => {
      if (s.includes('UPDATE vocabulary_words') && s.includes('SET review_count')) {
        updateCall = { sql: s, params: p };
        return [];
      }
      return [];
    });
  });

  const validPayload = {
    wordId: 11,
    reviewCount: 5,
    correctStreak: 3,
    easeFactor: 2.5,
    intervalDays: 14,
    nextReviewDate: '2027-01-12T21:00:00.000Z',
    masteryLevel: 2,
    lapseCount: 0,
    lastRating: 4,
  };

  const ok = await invoke(handler, { action: 'updateWordReview', data: validPayload });
  assert.equal(ok.statusCode, 200);
  assert.ok(updateCall);
  assert.ok(updateCall.params[4] instanceof Date);
  assert.equal(updateCall.params[9], 11);
  assert.equal(updateCall.params[10], 42);

  for (const bad of [
    { ...validPayload, wordId: 0 },
    { ...validPayload, easeFactor: 0.5 },
    { ...validPayload, easeFactor: 'NaN' },
    { ...validPayload, intervalDays: -1 },
    { ...validPayload, masteryLevel: 9 },
    { ...validPayload, lastRating: 7 },
    { ...validPayload, nextReviewDate: 'not-a-date' },
    { ...validPayload, nextReviewDate: '' },
  ]) {
    const res = await invoke(handler, { action: 'updateWordReview', data: bad });
    assert.equal(res.statusCode, 422);
  }
});

test('Obsidian sync runs via waitUntil without blocking HTTP 200 response', async () => {
  let resolveSync;
  const pendingSync = new Promise((r) => {
    resolveSync = r;
  });
  const waitedTasks = [];
  const sym = Symbol.for('@vercel/request-context');
  const prevCtx = globalThis[sym];
  globalThis[sym] = {
    get: () => ({
      waitUntil: (task) => waitedTasks.push(task),
    }),
  };

  try {
    const handler = loadHandlerWithMockDb(
      async (sql, params) => baseMock(sql, params, () => []),
      {
        shouldSyncObsidian: () => true,
        syncObsidianForUserSafe: () => pendingSync,
      },
    );

    const res = await invoke(handler, {
      action: 'deleteVocabularyWord',
      data: { wordId: 9 },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(waitedTasks.length, 1);
    resolveSync({ synced: true });
    await waitedTasks[0];
  } finally {
    if (prevCtx === undefined) delete globalThis[sym];
    else globalThis[sym] = prevCtx;
  }
});

test('removed legacy actions return 400 and mapWordRow omits is_difficult', async () => {
  const handler = loadHandlerWithMockDb(async (sql, params) => {
    return baseMock(sql, params, (s) => {
      if (s.includes('FROM vocabulary_words vw')) {
        return [{ id: 1, word: 'keen', meaning: 'sắc sảo', is_favorite: true }];
      }
      return [];
    });
  });

  for (const legacyAction of ['getUserId', 'createList', 'updateWordDifficult', 'updateListProgress']) {
    const res = await invoke(handler, { action: legacyAction, data: {} });
    assert.equal(res.statusCode, 400);
  }

  const wordsRes = await invoke(handler, { action: 'getVocabularyWords', data: {} });
  assert.equal(wordsRes.statusCode, 200);
  assert.equal(wordsRes.body.data.length, 1);
  assert.equal(wordsRes.body.data[0].is_favorite, true);
  assert.equal('is_difficult' in wordsRes.body.data[0], false);
});

test('registerUser, loginUser, changePassword, and logoutUser enforce scrypt password & lockout', async () => {
  let storedUser = null;
  const activeTokens = new Map([['tok-123', { user_id: 42, expires_at: null }]]);

  const handler = loadHandlerWithMockDb(async (sql, params) => {
    if (sql.includes('CREATE TABLE IF NOT EXISTS schema_meta')) return [];
    if (sql.includes('SELECT version FROM schema_meta')) return [{ version: 99 }];
    if (sql.includes('FROM information_schema.columns')) return [{ column_name: 'ok' }];
    if (sql.includes('SELECT user_id FROM auth_tokens')) {
      const tok = activeTokens.get(params[0]);
      if (!tok) return [];
      return [{ user_id: tok.user_id }];
    }
    if (sql.startsWith('INSERT INTO users (phone_number, password_hash)')) {
      storedUser = {
        id: 77,
        phone_number: params[0],
        password_hash: params[1],
        failed_login_count: 0,
        locked_until: null,
      };
      return [];
    }
    if (sql.startsWith('SELECT id, password_hash, failed_login_count, locked_until FROM users')) {
      return storedUser && storedUser.phone_number === params[0] ? [storedUser] : [];
    }
    if (sql.startsWith('SELECT password_hash, failed_login_count, locked_until FROM users')) {
      return storedUser ? [storedUser] : [];
    }
    if (sql.includes('SET failed_login_count = 0') && sql.includes('INTERVAL')) {
      storedUser.failed_login_count = 0;
      storedUser.locked_until = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      return [];
    }
    if (sql.startsWith('UPDATE users SET failed_login_count = $1')) {
      storedUser.failed_login_count = params[0];
      return [];
    }
    if (sql.startsWith('UPDATE users SET failed_login_count = 0, locked_until = NULL')) {
      storedUser.failed_login_count = 0;
      storedUser.locked_until = null;
      return [];
    }
    if (sql.startsWith('UPDATE users SET password_hash = $1')) {
      storedUser.password_hash = params[0];
      storedUser.failed_login_count = 0;
      storedUser.locked_until = null;
      return [];
    }
    if (sql.startsWith('INSERT INTO auth_tokens (token, user_id, expires_at)')) {
      activeTokens.set(params[0], { user_id: params[1], expires_at: params[2] });
      return [];
    }
    if (sql.startsWith('DELETE FROM auth_tokens WHERE user_id = $1 AND token <> $2')) {
      for (const [k, v] of [...activeTokens.entries()]) {
        if (v.user_id === params[0] && k !== params[1]) activeTokens.delete(k);
      }
      return [];
    }
    if (sql.startsWith('DELETE FROM auth_tokens WHERE user_id = $1') && !sql.includes('expires_at')) {
      for (const [k, v] of [...activeTokens.entries()]) {
        if (v.user_id === params[0]) activeTokens.delete(k);
      }
      return [];
    }
    if (sql.startsWith('DELETE FROM auth_tokens WHERE token = $1 AND user_id = $2')) {
      activeTokens.delete(params[0]);
      return [];
    }
    return [];
  });

  // Passwordless login / register is immediately rejected with 422
  const noPwdLogin = await invoke(handler, {
    action: 'loginUser',
    data: { phoneNumber: '+84912345678' },
    token: '',
  });
  assert.equal(noPwdLogin.statusCode, 422);

  const regRes = await invoke(handler, {
    action: 'registerUser',
    data: { phoneNumber: '+84912345678', password: 'my-secret-pin' },
    token: '',
  });
  assert.equal(regRes.statusCode, 200);
  assert.equal(regRes.body.data, true);
  assert.match(storedUser.password_hash, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);

  // Wrong password -> 401, 5th attempt -> 429 lockout
  for (let i = 1; i <= 4; i += 1) {
    const bad = await invoke(handler, {
      action: 'loginUser',
      data: { phoneNumber: '+84912345678', password: 'wrong-password' },
      token: '',
    });
    assert.equal(bad.statusCode, 401);
  }
  const locked = await invoke(handler, {
    action: 'loginUser',
    data: { phoneNumber: '+84912345678', password: 'wrong-password' },
    token: '',
  });
  assert.equal(locked.statusCode, 429);

  // Even right password rejected while locked
  const whileLocked = await invoke(handler, {
    action: 'loginUser',
    data: { phoneNumber: '+84912345678', password: 'my-secret-pin' },
    token: '',
  });
  assert.equal(whileLocked.statusCode, 429);

  // Unlock and verify right password succeeds & issues token with expires_at
  storedUser.locked_until = null;
  const good = await invoke(handler, {
    action: 'loginUser',
    data: { phoneNumber: '+84912345678', password: 'my-secret-pin' },
    token: '',
  });
  assert.equal(good.statusCode, 200);
  assert.equal(good.body.data.userId, 77);
  const newTok = good.body.data.token;
  assert.ok(activeTokens.get(newTok).expires_at instanceof Date);

  // Legacy account (password_hash = null): first login sets password & revokes old tokens
  storedUser.password_hash = null;
  activeTokens.set('old-leaked-tok', { user_id: 77, expires_at: null });
  const mig = await invoke(handler, {
    action: 'loginUser',
    data: { phoneNumber: '+84912345678', password: 'first-pin' },
    token: '',
  });
  assert.equal(mig.statusCode, 200);
  assert.equal(mig.body.data.passwordInitialized, true);
  assert.equal(activeTokens.has('old-leaked-tok'), false);

  // Logout deletes current token from server
  const migTok = mig.body.data.token;
  const out = await invoke(handler, { action: 'logoutUser', data: {}, token: migTok });
  assert.equal(out.statusCode, 200);
  assert.equal(activeTokens.has(migTok), false);
});

test('getAiConfigs and saveAiConfigs mask API keys and block Base URL SSRF key reuse', async () => {
  let savedJson = JSON.stringify([
    {
      name: 'Primary',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-real-secret-key-9876',
      model: 'gpt-4o-mini',
    },
  ]);

  const handler = loadHandlerWithMockDb(async (sql, params) => {
    if (sql.includes('FROM auth_tokens')) return [{ user_id: 42 }];
    if (sql.includes('CREATE TABLE IF NOT EXISTS schema_meta')) return [];
    if (sql.includes('SELECT version FROM schema_meta')) return [{ version: 99 }];
    if (sql.includes('FROM information_schema.columns')) return [{ column_name: 'ok' }];
    if (sql.includes('SELECT ai_configs FROM users')) return [{ ai_configs: savedJson }];
    if (sql.startsWith('UPDATE users SET ai_configs = $1')) {
      savedJson = params[0];
      return [];
    }
    return [];
  });

  // getAiConfigs masks raw key
  const getRes = await invoke(handler, { action: 'getAiConfigs', data: {} });
  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.body.data[0].apiKey, '••••••••9876');
  assert.equal(JSON.stringify(getRes.body).includes('sk-real-secret-key'), false);

  // Updating model while keeping masked key on SAME baseUrl preserves real key in DB
  const saveSameUrl = await invoke(handler, {
    action: 'saveAiConfigs',
    data: {
      configs: [
        {
          name: 'Primary',
          baseUrl: 'https://api.openai.com/v1',
          apiKey: '••••••••9876',
          model: 'gpt-4.1-mini',
        },
      ],
    },
  });
  assert.equal(saveSameUrl.statusCode, 200);
  assert.equal(saveSameUrl.body.data[0].apiKey, '••••••••9876');
  assert.equal(JSON.parse(savedJson)[0].apiKey, 'sk-real-secret-key-9876');
  assert.equal(JSON.parse(savedJson)[0].model, 'gpt-4.1-mini');

  // Changing baseUrl while keeping masked key is rejected (SSRF protection)
  const saveDifferentUrl = await invoke(handler, {
    action: 'saveAiConfigs',
    data: {
      configs: [
        {
          name: 'Evil',
          baseUrl: 'https://evil.attacker.example/v1',
          apiKey: '••••••••9876',
          model: 'gpt-4.1-mini',
        },
      ],
    },
  });
  assert.equal(saveDifferentUrl.statusCode, 422);
});
