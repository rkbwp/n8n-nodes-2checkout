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

## 2026-12-16 — Programmatic node style, not declarative

- **Choice:** `nodes/TwoCheckout/TwoCheckout.node.ts` has an `execute()` method that calls the API itself, through helpers in `GenericFunctions.ts`.
- **Alternatives:** a declarative node (`requestDefaults` plus `routing` on each parameter).
- **Why:** "Return All" has to loop over pages until a short page or the reported `Pagination.Count`. The search response is an `Items` envelope whose shape the docs don't fully specify, so the code accepts a plain array too. The coming Disable/Enable subscription calls need custom error handling. All of this is plain code in a programmatic node, but needs `postReceive` and pagination hooks in a declarative one. The scaffold is also programmatic.

## 2026-12-16 — "Search orders" is the n8n-standard "Get Many" operation

- **Choice:** Order → **Get** (`GET /orders/{OrderReference}/`) and Order → **Get Many** (`GET /orders/`, operation value `getAll`) with "Return All", "Limit" and a Filters collection (Status, ApproveStatus, StartDate, EndDate, ExternalRefNo, PartnerOrders, IncludeTestOrders).
- **Alternatives:** a custom operation named "Search".
- **Why:** the n8n UX guidelines and the lint rule `operation-standard-action` expect list operations to be called "Get Many". Users and AI agents know that name. Filter names keep the exact case of the 2Checkout query parameters (e.g. `StartDate`), so the collection maps 1:1 to `qs`. Dates are sent as `Y-m-d`, as the docs require. The docs say that without `StartDate`, 2Checkout returns only the last 7 days.
- **Page size:** 200 per page for Return All. That is the documented maximum on `/orders/customer/`; the search page itself documents no maximum.
- **Source:** https://docs.2checkout.com/api-reference/reference/order.md

## 2026-12-16 — Errors: NodeApiError for HTTP failures, Continue on Fail per item

- **Choice:** every API call is wrapped in `NodeApiError` (which keeps the HTTP status and the 2Checkout `{error_code, message}` body). Bad input such as an empty Order Reference throws `NodeOperationError`. With "Continue on Fail" on, the item gets `{ error: message }` and the loop goes on.
- **Alternatives:** re-throw raw errors. That loses the HTTP context in the n8n UI and fails the lint rule `require-node-api-error`.
- **Why:** this is n8n's standard pattern. The two constructors return an existing error of their own type unchanged, so wrapping twice is safe.

## 2026-12-16 — IPN signature: verify SIGNATURE_SHA2_256 over the raw body, in received order

- **Choice:** the trigger parses the **raw** form body with `URLSearchParams`, which keeps field order and repeated `IPN_PID[]` keys. It then builds `len(value)+value` for every field except `HASH`, `SIGNATURE_SHA2_256` and `SIGNATURE_SHA3_256`, writing an empty value as just `0`. The HMAC-SHA256 of that string, keyed by the secret key, is compared with `timingSafeEqual`. A mismatch returns 400 and the workflow does not start.
- **Alternatives:** use n8n's parsed body. That is a fallback only, because the order and array handling of a parsed body depend on the parser. Or verify the old MD5 `HASH`, which 2Checkout stopped using for IPN validation in August 2024. Or SHA3-256, which needs `sha3-256` in Node's crypto and gains nothing here.
- **Why:** the hash covers values in the exact received order. The docs' text says empty values become `0`; their Node and Python samples skip them instead, so I followed the text, which the PHP and Perl samples also do. Lengths are UTF-8 byte lengths (PHP `strlen`). The secret key is the same "Secret Key" as on the Webhooks & API page.
- **Source:** https://docs.2checkout.com/2checkout-apis/2checkout-apis/webhooks/instant-payment-notification-ipn/calculate-the-ipn-hash-signature.md

## 2026-12-16 — IPN read receipt is sent by the trigger itself, even for filtered IPNs

- **Choice:** after a valid signature, the trigger responds `200 text/html` with `<sig algo="sha256" date="YmdHis">HMAC(IPN_PID[0], IPN_PNAME[0], IPN_DATE, DATE)</sig>`, where DATE is the current UTC time. It writes the response itself (`noWebhookResponse: true`) before the workflow runs.
- **Alternatives:** respond from a "Respond to Webhook" node. That would make every user build the receipt themselves, and a workflow error would mean 2Checkout retries forever. Or skip the receipt, in which case 2Checkout marks the IPN as failed and keeps retrying.
- **Why:** delivery confirmation belongs to the trigger, not the user's workflow. IPNs dropped by the "Order Statuses" filter still get a receipt, so 2Checkout doesn't resend them. The unit tests check the receipt against both worked examples in the docs (`ea6f44c3…` and `7efee0c4…`).
- **Source:** https://docs.2checkout.com/2checkout-apis/2checkout-apis/webhooks/instant-payment-notification-ipn/ipn-read-receipt-response-for-2checkout.md

## 2026-12-16 — Trigger has a GET "setup" webhook and a no-op webhook lifecycle

- **Choice:** two webhooks on the same path: GET returns `200 OK` (2Checkout checks the IPN URL with a GET), and POST handles IPNs. `webhookMethods.checkExists/create/delete` just return `true`.
- **Alternatives:** POST only, which fails 2Checkout's URL check. Or leave out `webhookMethods`, which fails the lint rule `webhook-lifecycle-complete`.
- **Why:** 2Checkout has no API for registering an IPN URL; the merchant pastes it into the control panel. The node shows a notice with this instruction.
