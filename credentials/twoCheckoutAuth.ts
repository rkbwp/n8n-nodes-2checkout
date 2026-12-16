import { createHmac } from 'node:crypto';

/**
 * Helpers for the 2Checkout REST API 6.0 authentication header.
 *
 * Source: https://docs.2checkout.com/api-reference/reference/authentication.md
 * and https://docs.2checkout.com/get-started-with-the-2checkout-api/get-started-with-the-2checkout-api/authentication-and-use-cases/api-authentication.md
 *
 * Header: X-Avangate-Authentication: code="{CODE}" date="{DATE}" hash="{HASH}" algo="sha256"
 * HASH = HMAC_SHA256( len(code) + code + len(date) + date , secretKey ), hex encoded.
 * DATE = request time in UTC, formatted "YYYY-MM-DD HH:MM:SS".
 */

export const AUTH_HEADER_NAME = 'X-Avangate-Authentication';

const pad = (value: number): string => String(value).padStart(2, '0');

/** Formats a Date as "YYYY-MM-DD HH:MM:SS" in UTC (PHP: gmdate('Y-m-d H:i:s')). */
export function formatUtcDate(date: Date): string {
	return (
		`${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
		`${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
	);
}

/** The string that gets signed: len(code) + code + len(date) + date. Lengths are byte lengths, like PHP strlen. */
export function buildSourceString(merchantCode: string, dateString: string): string {
	return (
		`${Buffer.byteLength(merchantCode, 'utf8')}${merchantCode}` +
		`${Buffer.byteLength(dateString, 'utf8')}${dateString}`
	);
}

/** Returns the full X-Avangate-Authentication header value for the given time. */
export function buildAuthHeader(merchantCode: string, secretKey: string, date: Date): string {
	const dateString = formatUtcDate(date);
	const hash = createHmac('sha256', secretKey)
		.update(buildSourceString(merchantCode, dateString), 'utf8')
		.digest('hex');

	return `code="${merchantCode}" date="${dateString}" hash="${hash}" algo="sha256"`;
}
