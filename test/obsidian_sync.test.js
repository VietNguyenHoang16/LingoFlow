const assert = require('node:assert/strict');
const test = require('node:test');

const {
  formatVocabMarkdown,
  shouldSyncObsidian,
  syncObsidianVocab,
} = require('../api/_lib/obsidianSync');

test('formatVocabMarkdown renders one word and meaning per line', () => {
  const md = formatVocabMarkdown([
    { word: 'resilient', meaning: 'kiên cường\ncó sức bật' },
    { word: 'pragmatic', meaning: 'thực tế' },
    { word: '   ', meaning: 'ignored' },
  ]);

  assert.match(md, /Tổng số từ: \*\*2\*\*/);
  assert.match(md, /#vocabulary/);
  assert.match(md, /\n- \*\*resilient\*\* — kiên cường; có sức bật\n/);
  assert.match(md, /\n- \*\*pragmatic\*\* — thực tế\n$/);
});

test('shouldSyncObsidian only triggers on vocab add/edit/delete mutations', () => {
  assert.equal(shouldSyncObsidian('addVocabularyWord', 1), true);
  assert.equal(shouldSyncObsidian('deleteVocabularyWord', null), true);
  assert.equal(shouldSyncObsidian('updateVocabularyWord', {}), true);
  assert.equal(shouldSyncObsidian('updateVocabularyWordDetails', null), true);
  assert.equal(shouldSyncObsidian('bulkAddWords', { insertedCount: 0, updatedCount: 0 }), false);
  assert.equal(shouldSyncObsidian('bulkAddWords', { insertedCount: 2, updatedCount: 0 }), true);
  assert.equal(shouldSyncObsidian('bulkAddWords', { insertedCount: 0, updatedCount: 1 }), true);
  assert.equal(shouldSyncObsidian('bulkDeleteWords', { deletedCount: 0 }), false);
  assert.equal(shouldSyncObsidian('bulkDeleteWords', { deletedCount: 3 }), true);
  assert.equal(shouldSyncObsidian('updateWordReview', null), false);
  assert.equal(shouldSyncObsidian('updateWordFavorite', null), false);
});

test('syncObsidianVocab skips when token, config, or phone mismatches', async () => {
  const noToken = await syncObsidianVocab({
    query: async () => [],
    userId: 1,
    env: {},
  });
  assert.equal(noToken.skipped, true);
  assert.equal(noToken.reason, 'missing_token');

  const noConfig = await syncObsidianVocab({
    query: async () => [],
    userId: 1,
    env: { GITHUB_TOKEN: 'tok' },
  });
  assert.equal(noConfig.skipped, true);
  assert.equal(noConfig.reason, 'missing_config');

  const wrongUser = await syncObsidianVocab({
    query: async () => [{ phone_number: '0999999999' }],
    userId: 2,
    env: {
      GITHUB_TOKEN: 'tok',
      OBSIDIAN_REPO: 'example/vault',
      OBSIDIAN_SYNC_PHONE: '0912345678',
    },
  });
  assert.equal(wrongUser.skipped, true);
  assert.equal(wrongUser.reason, 'user_mismatch');
});

test('syncObsidianVocab creates new file on 404 and skips PUT when unchanged', async () => {
  const calls = [];
  const rows = [{ word: 'abandon', meaning: 'từ bỏ' }];
  const fakeQuery = async (sql) => {
    if (sql.includes('FROM users')) return [{ phone_number: '+84912345678' }];
    return rows;
  };
  const syncEnv = {
    GITHUB_TOKEN: 'tok',
    OBSIDIAN_REPO: 'example/vault',
    OBSIDIAN_SYNC_PHONE: '0912345678',
  };

  const createRes = await syncObsidianVocab({
    query: fakeQuery,
    userId: 1,
    env: syncEnv,
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
      if (init.method === 'GET') {
        return { status: 404, ok: false };
      }
      return { status: 201, ok: true };
    },
  });

  assert.equal(createRes.synced, true);
  assert.equal(createRes.count, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[1].body.sha, undefined);

  const expectedContent = formatVocabMarkdown(rows);
  const noopCalls = [];
  const noopRes = await syncObsidianVocab({
    query: fakeQuery,
    userId: 1,
    env: syncEnv,
    fetchImpl: async (url, init) => {
      noopCalls.push(init.method);
      return {
        status: 200,
        ok: true,
        json: async () => ({
          sha: 'abc123',
          content: Buffer.from(expectedContent, 'utf8').toString('base64'),
        }),
      };
    },
  });

  assert.equal(noopRes.synced, false);
  assert.equal(noopRes.unchanged, true);
  assert.deepEqual(noopCalls, ['GET']);
});
