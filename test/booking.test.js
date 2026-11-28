import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';

const baseUrl = process.env.BOOKER_BASE_URL ?? 'https://restful-booker.herokuapp.com';
const requestTimeout = 15_000;
let token;
let authResponse;

function request(path, { method = 'GET', body, authenticated = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authenticated) headers.Cookie = 'token=' + token;

  return fetch(new URL(path, baseUrl), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(requestTimeout),
  });
}

function assertResponse(response, status, contentType) {
  assert.equal(response.status, status, response.url + ' returned an unexpected status');
  assert.match(response.headers.get('content-type') ?? '', contentType);
}

async function readBooking(response) {
  assertResponse(response, 200, /^application\/json\b/i);
  return response.json();
}

function bookingDetails() {
  const dateAt = days => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  return {
    firstname: 'Alex',
    lastname: 'Booker-' + randomUUID().slice(0, 8),
    totalprice: 150,
    depositpaid: true,
    bookingdates: { checkin: dateAt(14), checkout: dateAt(17) },
    additionalneeds: 'Breakfast',
  };
}

async function createBooking(context) {
  assert.ok(token, 'A token is required to clean up the test booking');
  const booking = bookingDetails();
  const response = await request('/booking', { method: 'POST', body: booking });
  const result = await readBooking(response);
  assert.ok(Number.isSafeInteger(result.bookingid) && result.bookingid > 0, 'Booking has a positive integer ID');

  const path = '/booking/' + result.bookingid;
  const record = { booking, result, path, removed: false };
  context.after(async () => {
    if (record.removed) return;

    const existing = await request(path);
    if (existing.status === 404) {
      await existing.text();
      return;
    }
    const current = await readBooking(existing);
    if (current.lastname !== booking.lastname) return;

    const removed = await request(path, { method: 'DELETE', authenticated: true });
    assertResponse(removed, 201, /^text\/plain\b/i);
    assert.equal(await removed.text(), 'Created');
  });
  return record;
}

before(async () => {
  authResponse = await request('/auth', {
    method: 'POST',
    // Public credentials published in the Restful Booker demo documentation.
    body: { username: 'admin', password: 'password123' },
  });
  token = (await authResponse.json()).token;
});

test('Create an authentication token', () => {
  assertResponse(authResponse, 200, /^application\/json\b/i);
  assert.equal(typeof token, 'string');
  assert.ok(token.trim().length > 0, 'Authentication returned a nonempty token');
});

test('Create a booking', async context => {
  const { result, booking } = await createBooking(context);
  assert.deepEqual(result.booking, booking);
});

test('Get a created booking by ID', async context => {
  const { path, booking } = await createBooking(context);
  assert.deepEqual(await readBooking(await request(path)), booking);
});

test('Update a booking and verify the changes were saved', async context => {
  const { path, booking } = await createBooking(context);
  const updatedBooking = { ...booking, totalprice: 190, additionalneeds: 'Late checkout' };

  const updated = await request(path, { method: 'PUT', body: updatedBooking, authenticated: true });
  assert.deepEqual(await readBooking(updated), updatedBooking);
  assert.deepEqual(await readBooking(await request(path)), updatedBooking);
});

test('Delete a booking and verify it can no longer be retrieved', async context => {
  const record = await createBooking(context);
  const deleted = await request(record.path, { method: 'DELETE', authenticated: true });
  assertResponse(deleted, 201, /^text\/plain\b/i);
  record.removed = true;
  assert.equal(await deleted.text(), 'Created');

  const missing = await request(record.path);
  assertResponse(missing, 404, /^text\/plain\b/i);
  assert.equal(await missing.text(), 'Not Found');
});
