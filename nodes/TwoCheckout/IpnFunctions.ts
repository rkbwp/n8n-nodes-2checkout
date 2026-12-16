import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * 2Checkout IPN (Instant Payment Notification) helpers. Pure functions, no n8n imports,
 * so they can be unit-tested directly.
 *
 * Docs:
 * - Signature: https://docs.2checkout.com/2checkout-apis/2checkout-apis/webhooks/instant-payment-notification-ipn/calculate-the-ipn-hash-signature.md
 * - Read receipt: https://docs.2checkout.com/2checkout-apis/2checkout-apis/webhooks/instant-payment-notification-ipn/ipn-read-receipt-response-for-2checkout.md
 */

/** The IPN body as ordered [name, value] pairs, exactly as received. Array fields repeat, e.g. "IPN_PID[]". */
export type IpnPairs = Array<[string, string]>;

/** Fields that carry signatures and are therefore not part of the signed string. */
const SIGNATURE_FIELDS = new Set(['HASH', 'SIGNATURE_SHA2_256', 'SIGNATURE_SHA3_256']);

/** Parses a form-encoded body (application/x-www-form-urlencoded) keeping order and duplicate keys. */
export function parseFormBody(rawBody: string): IpnPairs {
	return Array.from(new URLSearchParams(rawBody).entries());
}

/** Byte length + value. An empty value is written as just "0" (docs: "do not prepend their length"). */
export function serializeValue(value: string): string {
	if (value === '') return '0';
	return `${Buffer.byteLength(value, 'utf8')}${value}`;
}

/** Concatenates every field except the signature fields, in received order. */
export function buildIpnSourceString(pairs: IpnPairs): string {
	return pairs
		.filter(([name]) => !SIGNATURE_FIELDS.has(name))
		.map(([, value]) => serializeValue(value))
		.join('');
}

function hmacSha256(source: string, secretKey: string): string {
	return createHmac('sha256', secretKey).update(source, 'utf8').digest('hex');
}

/** The SIGNATURE_SHA2_256 value 2Checkout should have sent for this payload. */
export function computeIpnSignature(pairs: IpnPairs, secretKey: string): string {
	return hmacSha256(buildIpnSourceString(pairs), secretKey);
}

/** True when SIGNATURE_SHA2_256 in the payload matches our own HMAC. Constant-time compare. */
export function verifyIpnSignature(pairs: IpnPairs, secretKey: string): boolean {
	const received = pairs.find(([name]) => name === 'SIGNATURE_SHA2_256')?.[1]?.toLowerCase();
	if (!received) return false;

	const expected = Buffer.from(computeIpnSignature(pairs, secretKey), 'utf8');
	const actual = Buffer.from(received, 'utf8');
	return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** First value of a field. Array fields may arrive as "IPN_PID[]" or "IPN_PID[0]". */
function firstValue(pairs: IpnPairs, baseName: string): string {
	const names = [baseName, `${baseName}[]`, `${baseName}[0]`];
	return pairs.find(([name]) => names.includes(name))?.[1] ?? '';
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** Formats a Date as YmdHis in UTC, e.g. 20050303123434. */
export function formatIpnDate(date: Date): string {
	return (
		`${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
		`${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
	);
}

/**
 * The read-receipt tag 2Checkout looks for in our response:
 * <sig algo="sha256" date="YmdHis">HMAC(IPN_PID[0], IPN_PNAME[0], IPN_DATE, DATE)</sig>
 */
export function buildReadReceipt(pairs: IpnPairs, secretKey: string, now: Date): string {
	const date = formatIpnDate(now);
	const source = [
		firstValue(pairs, 'IPN_PID'),
		firstValue(pairs, 'IPN_PNAME'),
		firstValue(pairs, 'IPN_DATE'),
		date,
	]
		.map(serializeValue)
		.join('');

	return `<sig algo="sha256" date="${date}">${hmacSha256(source, secretKey)}</sig>`;
}

/** Turns the pairs into a JSON object for the workflow. "IPN_PID[]" fields become an array under "IPN_PID". */
export function ipnPairsToObject(pairs: IpnPairs): Record<string, string | string[]> {
	const result: Record<string, string | string[]> = {};
	for (const [name, value] of pairs) {
		const match = /^(.+)\[\d*\]$/.exec(name);
		if (match) {
			const key = match[1];
			const existing = result[key];
			result[key] = Array.isArray(existing) ? [...existing, value] : [value];
		} else {
			result[name] = value;
		}
	}
	return result;
}
