import test from 'node:test';
import assert from 'node:assert/strict';
import { rememberSession, savedRole, forgetSession, fetchProfile, matchesUser, profileError } from '../src/context/session.js';

const user = { uid: 'test-user', getIdToken: async () => 'test-token' };
const profile = { _id: 'test-profile', firebaseUid: user.uid };

test('no session, a mismatched account and logout never restore a role', () => {
  const store = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  } });
  assert.equal(savedRole(user.uid), null);
  rememberSession('patient', user.uid);
  assert.equal(savedRole(user.uid), 'patient');
  assert.equal(savedRole('different'), null);
  rememberSession('hospital', user.uid);
  assert.equal(savedRole(user.uid), 'hospital');
  forgetSession();
  assert.equal(savedRole(user.uid), null);
  assert.ok(!matchesUser(profile, null));
});

for (const role of ['patient', 'hospital']) {
  test(role + ' requires a token and matching database profile', async () => {
    const client = { get: async (url, options) => {
      assert.equal(url, '/api/' + role + '/profile');
      assert.equal(options.headers.Authorization, 'Bearer test-token');
      return { data: profile };
    } };
    assert.equal(await fetchProfile(role, user, client), profile);
    for (const data of [null, '<html>', {}, { ...profile, firebaseUid: 'another' }]) {
      await assert.rejects(fetchProfile(role, user, { get: async () => ({ data }) }));
    }
  });
  test(role + ' profile errors are not treated as successful logins', async () => {
    for (const status of [401, 403, 404, 503]) {
      const error = { response: { status } };
      await assert.rejects(fetchProfile(role, user, { get: async () => { throw error; } }));
      assert.ok(profileError(role, error));
    }
  });
}
