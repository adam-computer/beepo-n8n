import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { verifyBeepoSignature } = require('../dist/nodes/BeepoTrigger/BeepoTrigger.node.js');
const { coerceValue, parseJsonParameter } = require('../dist/nodes/Beepo/GenericFunctions.js');

const secret = 'beepo_sk_test';
const body = JSON.stringify({ action_id: 'approve', payload: { id: 1 } });
const sign = (t, b = body) =>
	`t=${t},v1=${createHmac('sha256', secret).update(`${t}.${b}`).digest('hex')}`;

test('accepts a fresh, correct signature', () => {
	const now = 1_800_000_000;
	assert.equal(verifyBeepoSignature(body, sign(now), secret, now), true);
});

test('rejects a wrong secret, a changed body, an old timestamp and a missing header', () => {
	const now = 1_800_000_000;
	assert.equal(verifyBeepoSignature(body, sign(now), 'other', now), false);
	assert.equal(verifyBeepoSignature(body + ' ', sign(now), secret, now), false);
	assert.equal(verifyBeepoSignature(body, sign(now - 301), secret, now), false);
	assert.equal(verifyBeepoSignature(body, undefined, secret, now), false);
	assert.equal(verifyBeepoSignature(body, 'garbage', secret, now), false);
});

test('coerces numbers and booleans in data fields', () => {
	assert.equal(coerceValue('42'), 42);
	assert.equal(coerceValue('-4.5'), -4.5);
	assert.equal(coerceValue('true'), true);
	assert.equal(coerceValue('0042a'), '0042a');
	assert.equal(coerceValue(''), '');
});

test('parses JSON objects and refuses other JSON', () => {
	assert.deepEqual(parseJsonParameter('{"a":1}', 'x'), { a: 1 });
	assert.deepEqual(parseJsonParameter('', 'x'), {});
	assert.deepEqual(parseJsonParameter({ b: 2 }, 'x'), { b: 2 });
	assert.throws(() => parseJsonParameter('[1]', 'x'));
	assert.throws(() => parseJsonParameter('nope', 'x'));
});
