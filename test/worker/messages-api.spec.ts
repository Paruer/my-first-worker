import { messageStore, type MessageRecord } from '../../src/infrastructure/messages';
import { applyD1Migrations, reset } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeEach, expect, it } from 'vitest';

const url = 'https://test.foo/api/message';

beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

it('creates a message and retrieves the stored record from its Location', async () => {
  const data = { from: 'Pilot', message: 'Requesting clearance.' };
  const response = await exports.default.fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  expect(response.status).toBe(201);
  const record = await response.json<MessageRecord>();
  expect(record).toEqual({ id: expect.any(Number), data });
  const location = response.headers.get('Location');
  expect(location).toBe('/api/message/' + record.id);
  const found = await exports.default.fetch(new URL(location!, url));
  expect(found.status).toBe(200);
  expect(await found.json()).toEqual(record);

  const head = await exports.default.fetch(new URL(location!, url), { method: 'HEAD' });
  expect(head.status).toBe(200);
  expect(await head.text()).toBe('');
});

it('lists all messages in ID order and returns an empty array before any are created', async () => {
  const empty = await exports.default.fetch(url);
  expect(empty.status).toBe(200);
  expect(await empty.json()).toEqual([]);

  const store = messageStore(env.DB);
  const first = await store.create({ from: 'Pilot', message: 'Ready.' });
  const second = await store.create({ from: 'Tower', message: 'Proceed.' });

  const response = await exports.default.fetch(url);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([first, second]);
});

it('rejects invalid payloads and reports missing messages', async () => {
  for (const body of ['{', '{"from":"Pilot"}']) {
    const response = await exports.default.fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Expected a JSON object with string fields from and message' });
  }
  expect((await exports.default.fetch(url + '/1')).status).toBe(404);
});

it('rejects a message sent as plain text', async () => {
  const response = await exports.default.fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ from: 'Pilot', message: 'Ready.' }),
  });
  expect(response.status).toBe(415);
  expect(await response.json()).toEqual({ error: 'Expected application/json' });
});

it.each([
  ['', 'DELETE', 405, 'GET, POST'],
  ['', 'HEAD', 405, 'GET, POST'],
  ['/1', 'POST', 405, 'GET, HEAD'],
  ['/1', 'HEAD', 404, null],
  ['/01', 'POST', 400, null],
  ['/9007199254740992', 'POST', 422, null],
] as const)('handles %s with method %s', async (path, method, status, allow) => {
  const response = await exports.default.fetch(url + path, { method });
  expect(response.status).toBe(status);
  expect(response.headers.get('Allow')).toBe(allow);
});
