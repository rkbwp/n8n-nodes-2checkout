// Unit tests for the 2Checkout auth header. Uses Node's built-in test runner, so no dependency is needed.
// Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
	buildAuthHeader,
	buildSourceString,
	formatUtcDate,
} from '../credentials/twoCheckoutAuth.ts';

// Example from the 2Checkout "API Authentication" guide:
// merchant code YOURCODE123, time 2020-06-18 08:05:46 GMT.
const exampleDate = new Date(Date.UTC(2020, 5, 18, 8, 5, 46));

test('formats the date as YYYY-MM-DD HH:MM:SS in UTC', () => {
	assert.equal(formatUtcDate(exampleDate), '2020-06-18 08:05:46');
});

test('builds the source string exactly like the docs example', () => {
	assert.equal(
		buildSourceString('YOURCODE123', '2020-06-18 08:05:46'),
		'11YOURCODE123192020-06-18 08:05:46',
	);
});

test('builds the full header with an HMAC-SHA256 hash', () => {
	// The docs give no expected hash, so this value was computed independently with:
	//   printf '%s' '11YOURCODE123192020-06-18 08:05:46' | openssl dgst -sha256 -hmac 'SECRET_KEY_123'
	const expectedHash = 'a26b91a8bca9fa25968fa5ee30f0a2a371493876708de22e416c23c2d9f33bce';

	assert.equal(
		buildAuthHeader('YOURCODE123', 'SECRET_KEY_123', exampleDate),
		`code="YOURCODE123" date="2020-06-18 08:05:46" hash="${expectedHash}" algo="sha256"`,
	);
});
