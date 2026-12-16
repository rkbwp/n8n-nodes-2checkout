# Design decisions

Each entry: the choice, the alternatives, and why.

## 2026-12-16 — Auth header is added by a function-based `authenticate` on the credential

- **Choice:** `TwoCheckoutApi.credentials.ts` uses `authenticate: IAuthenticate = async (credentials, requestOptions) => …`, which computes `X-Avangate-Authentication` fresh on every request.
- **Alternatives:** (a) a static `IAuthenticateGeneric` header. This can't work, because the header has a hash of the current UTC time and expires. (b) Compute the header inside the node before each `httpRequest` call.
- **Why:** with the header in the credential, every caller gets it for free: our node (via `httpRequestWithAuthentication`), the "Test credential" button, and the built-in HTTP Request node when it uses this credential. The node then has no auth code. The signing logic is a pure function (`buildAuthHeader` in `credentials/twoCheckoutAuth.ts`), so it can be unit-tested without n8n.
- **Source:** https://docs.2checkout.com/api-reference/reference/authentication.md (header format, UTC date) and https://docs.2checkout.com/get-started-with-the-2checkout-api/get-started-with-the-2checkout-api/authentication-and-use-cases/api-authentication.md (source string `len(code)+code+len(date)+date`, example `11YOURCODE123192020-06-18 08:05:46`, test with `GET /rest/6.0/leads/`).

## 2026-12-16 — HMAC uses Node's `node:crypto`, not Web Crypto

- **Choice:** `createHmac('sha256', secretKey).update(source).digest('hex')` from `node:crypto`.
- **Alternatives:** Web Crypto (`globalThis.crypto.subtle`), or a hashing library from npm.
- **Why:** the n8n community lint rule `@n8n/community-nodes/no-restricted-imports` explicitly allows `crypto` and `node:crypto`. The rule `no-restricted-globals` forbids `globalThis`, so Web Crypto would fail lint. An npm library would be a runtime dependency, which verified nodes may not have. `createHmac` is also synchronous and short.

## 2026-12-16 — Credential test calls `GET /rest/6.0/leads/`

- **Choice:** the credential `test` request is `GET https://api.2checkout.com/rest/6.0/leads/`.
- **Alternatives:** `/orders/` or `/products/` searches, or `/payouts/`.
- **Why:** the 2Checkout auth guide names a GET on `leads` or `payouts` as the way to check authentication, with 200 OK as the expected result. It is read-only and cheap, and it returns 200 even when the account has no leads.

## 2026-12-16 — Unit tests use Node's built-in test runner

- **Choice:** `npm test` runs `node --test test/`. The test file (`test/twoCheckoutAuth.test.mts`) imports the TypeScript helper directly, using Node's built-in type stripping (Node ≥ 22.18).
- **Alternatives:** Jest or Vitest (as devDependencies).
- **Why:** this needs zero extra packages, and the package must have no runtime dependencies anyway. The docs give the source string but no expected hash, so the hash in the test was computed independently with `openssl dgst -sha256 -hmac`.
