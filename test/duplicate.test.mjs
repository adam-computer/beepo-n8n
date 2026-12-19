import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { duplicateOf } = require('../dist/nodes/Beepo/GenericFunctions.js');

test('a 409 duplicate idempotency key counts as the first event', () => {
	const body = { error: 'duplicate idempotency key', duplicate: true, id: 'e1' };
	// As httpRequestWithAuthentication throws it: a NodeApiError with the HTTP error as its cause.
	assert.deepEqual(
		duplicateOf({ httpCode: '409', cause: { response: { status: 409, data: body } } }),
		body,
	);
	assert.deepEqual(duplicateOf({ response: { status: 409, body: JSON.stringify(body) } }), body);
});

test('other errors stay errors', () => {
	assert.equal(
		duplicateOf({ httpCode: '409', cause: { response: { status: 409, data: { error: 'x' } } } }),
		undefined,
	);
	assert.equal(
		duplicateOf({
			httpCode: '429',
			cause: { response: { status: 429, data: { duplicate: true } } },
		}),
		undefined,
	);
	assert.equal(duplicateOf(new Error('boom')), undefined);
});
