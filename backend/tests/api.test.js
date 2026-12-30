const { test, after, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const mongoose = require('mongoose');
const app = require('../../api');
const { connectMongo } = require('../database');
const request = global.fetch;
const messages = [{ role: 'user', content: 'Example for a software test' }];
let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());
afterEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.MONGODB_URI;
  delete mongoose.connection.db;
});

function post(body = { messages }) {
  return request(base + '/api/symptoms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('concurrent requests share one MongoDB attempt and retry on failure', async t => {
  process.env.MONGODB_URI = 'stub';
  const connect = t.mock.method(mongoose, 'connect', async () => { throw new Error('offline'); });
  const attempts = await Promise.allSettled([connectMongo(), connectMongo()]);
  assert.equal(connect.mock.callCount(), 1);
  assert.ok(attempts.every(a => a.status === 'rejected'));
  connect.mock.mockImplementation(async () => {});
  await connectMongo();
  assert.equal(connect.mock.callCount(), 2);
});

test('health and database routes return 503 if the database is missing', async () => {
  delete process.env.MONGODB_URI;
  for (const path of ['/api/health', '/api/hospitals']) {
    const res = await request(base + path);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).status, 'unavailable');
  }
});

test('health checks a ping, including a failure on an existing connection', async t => {
  process.env.MONGODB_URI = 'stub';
  t.mock.method(mongoose, 'connect', async () => {});
  mongoose.connection.db = { command: async cmd => assert.deepEqual(cmd, { ping: 1 }) };
  const res = await request(base + '/api/health');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'ok');
  mongoose.connection.db.command = async () => { throw new Error('private details'); };
  const offline = await request(base + '/api/health');
  assert.equal(offline.status, 503);
  assert.doesNotMatch(await offline.text(), /private details/);
});

test('invalid history and missing Gemini configuration fail before any provider request', async t => {
  delete process.env.GEMINI_API_KEY;
  const spy = t.mock.method(global, 'fetch', async () => { throw new Error('unexpected request'); });
  assert.equal((await post({ messages: [] })).status, 400);
  assert.equal((await post({ messages: [{ role: 'system', content: 'bad' }] })).status, 400);
  assert.equal((await post({ messages: [{ role: 'user', content: 'x'.repeat(2001) }] })).status, 400);
  assert.equal((await post()).status, 503);
  assert.equal(spy.mock.callCount(), 0);
});

test('server uses a private key header and returns only the parsed response', async t => {
  process.env.GEMINI_API_KEY = 'fake-test-only';
  const reply = { clarifyingQuestion: 'Test question?' };
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.ok(!url.includes('fake-test-only'));
    assert.equal(options.headers['x-goog-api-key'], 'fake-test-only');
    const data = JSON.parse(options.body);
    assert.ok(data.systemInstruction.parts[0].text.includes('DocNest'));
    assert.equal(data.contents[0].parts[0].text, messages[0].content);
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] });
  });
  const res = await post();
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { reply });
});

test('malformed or unavailable upstream responses are handled without leaking raw data', async t => {
  process.env.GEMINI_API_KEY = 'fake-test-only';
  const mocked = t.mock.method(global, 'fetch', async () => Response.json({
    candidates: [{ content: { parts: [{ text: '{"emergency":true,"message":{"unexpected":true}}' }] } }],
  }));
  assert.equal((await post()).status, 502);
  mocked.mock.mockImplementation(async () => new Response('sensitive', { status: 429 }));
  const res = await post();
  assert.equal(res.status, 429);
  assert.doesNotMatch(await res.text(), /sensitive/);
});
const admin = require('firebase-admin');
const Hospital = require('../models/Hospital');
const User = require('../models/User');

function mockDatabase(t) {
  process.env.MONGODB_URI = 'stub';
  t.mock.method(mongoose, 'connect', async () => {});
}

test('both portals require a valid Firebase token for profiles and registration', async t => {
  mockDatabase(t);
  for (const role of ['patient', 'hospital']) {
    const path = base + '/api/' + role;
    assert.equal((await request(path + '/profile')).status, 401);
    assert.equal((await request(path + '/register', { method: 'POST' })).status, 401);
  }
});

test('the verified identity selects the profile, and the wrong portal is rejected', async t => {
  mockDatabase(t);
  if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-tests' });
  t.mock.method(admin.auth(), 'verifyIdToken', async () => ({ uid: 'example' }));
  t.mock.method(User, 'findOne', query => ({
    lean: async () => ({ _id: 'example-id', firebaseUid: query.firebaseUid }),
  }));
  t.mock.method(Hospital, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(User, 'exists', async () => true);
  const options = { headers: { Authorization: 'Bearer stub' } };
  const res = await request(base + '/api/patient/profile', options);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).firebaseUid, 'example');
  assert.equal((await request(base + '/api/hospital/profile', options)).status, 403);
});

test('admin sign-in requires server configuration and server approval', async t => {
  mockDatabase(t);
  t.mock.method(Hospital, 'find', () => ({ lean: async () => [] }));
  const path = base + '/api/hospitals/admin/doctors/pending';
  delete process.env.ADMIN_PASSWORD;
  assert.equal((await request(path)).status, 503);
  process.env.ADMIN_PASSWORD = 'test-fixture';
  assert.equal((await request(path)).status, 401);
  const res = await request(path, { headers: { 'x-admin-password': 'test-fixture' } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
  delete process.env.ADMIN_PASSWORD;
});
