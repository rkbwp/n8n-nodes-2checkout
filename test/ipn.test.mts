// Unit tests for IPN signature verification and the read receipt. Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
	buildIpnSourceString,
	buildReadReceipt,
	computeIpnSignature,
	formatIpnDate,
	ipnPairsToObject,
	parseFormBody,
	serializeValue,
	verifyIpnSignature,
	type IpnPairs,
} from '../nodes/TwoCheckout/IpnFunctions.ts';

const receiptPayload: IpnPairs = [
	['IPN_PID[]', '1'],
	['IPN_PNAME[]', 'Software program'],
	['IPN_DATE', '20050303123434'],
];
// 2005-03-03 12:34:34 UTC, the DATE used in the docs' examples.
const docsDate = new Date(Date.UTC(2005, 2, 3, 12, 34, 34));

test('read receipt matches the docs example (key AABBCCDDEEFF)', () => {
	// Expected value published on the "IPN read receipt response" page.
	assert.equal(
		buildReadReceipt(receiptPayload, 'AABBCCDDEEFF', docsDate),
		'<sig algo="sha256" date="20050303123434">ea6f44c39b3d204b59500998fcb9221c92744d9721a94b45fc6d5cda99980176</sig>',
	);
});

test('read receipt matches the docs C# unit test (key "test")', () => {
	// Expected value published in the C# sample on the "IPN code samples" page.
	assert.match(
		buildReadReceipt(receiptPayload, 'test', docsDate),
		/>7efee0c4b7b129f9b96ab279366c1ded92578d947596fb639060d1796ac431b3</,
	);
});

test('formats the receipt date as YmdHis in UTC', () => {
	assert.equal(formatIpnDate(docsDate), '20050303123434');
});

test('serializes values as byte length + value, empty as "0"', () => {
	assert.equal(serializeValue('1000037'), '71000037');
	assert.equal(serializeValue('0'), '10');
	assert.equal(serializeValue(''), '0');
	assert.equal(serializeValue('é'), '2é'); // 2 bytes in UTF-8
});

// A small IPN in received order: arrays repeat, one empty value, and the signature fields.
const body =
	'REFNO=1000037&REFNOEXT=&ORDERSTATUS=COMPLETE&IPN_PID%5B%5D=1&IPN_PID%5B%5D=2' +
	'&IPN_PNAME%5B%5D=Software+program&IPN_PNAME%5B%5D=Add-on&IPN_DATE=20050303123434' +
	'&HASH=abc&SIGNATURE_SHA3_256=def';

test('builds the source string in received order, skipping signature fields', () => {
	assert.equal(
		buildIpnSourceString(parseFormBody(body)),
		'710000370' + '8COMPLETE' + '11' + '12' + '16Software program' + '6Add-on' + '1420050303123434',
	);
});

test('computes the IPN signature', () => {
	// Computed independently (the docs' full example payload is too long to copy here):
	//   printf '%s' '7100003708COMPLETE111216Software program6Add-on1420050303123434' \
	//     | openssl dgst -sha256 -hmac 'AABBCCDDEEFF'
	assert.equal(
		computeIpnSignature(parseFormBody(body), 'AABBCCDDEEFF'),
		'b82d1eb767516aab19b115a0523a22865323d78ddfe2f0ac4408e84081dac79e',
	);
});

test('accepts a valid signature and rejects a wrong or missing one', () => {
	const pairs = parseFormBody(body);
	const signature = computeIpnSignature(pairs, 'AABBCCDDEEFF');

	assert.equal(verifyIpnSignature([...pairs, ['SIGNATURE_SHA2_256', signature]], 'AABBCCDDEEFF'), true);
	assert.equal(verifyIpnSignature([...pairs, ['SIGNATURE_SHA2_256', signature]], 'WRONGKEY'), false);
	assert.equal(verifyIpnSignature([...pairs, ['SIGNATURE_SHA2_256', '00']], 'AABBCCDDEEFF'), false);
	assert.equal(verifyIpnSignature(pairs, 'AABBCCDDEEFF'), false);
});

test('turns array fields into arrays for the workflow output', () => {
	const json = ipnPairsToObject(parseFormBody(body));
	assert.deepEqual(json.IPN_PID, ['1', '2']);
	assert.equal(json.REFNO, '1000037');
	assert.equal(json.REFNOEXT, '');
});
