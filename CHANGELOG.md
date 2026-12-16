# Changelog

## 0.1.1 — 2026-12-17

- Author name in `package.json` and `LICENSE` set to Muhammad Rizwan Ahmed. No code changes.

## 0.1.0 — 2026-12-17

First release.

- **2Checkout API credential**: merchant code + secret key. Each request is signed with the `X-Avangate-Authentication` HMAC-SHA256 header. Credential test: `GET /rest/6.0/leads/`.
- **2Checkout node**: Order → Get and Order → Get Many (filters, Return All / Limit pagination, Continue on Fail).
- **2Checkout Trigger**: IPN webhook with SHA-256 signature verification (400 on mismatch), the `<sig>` read receipt, an optional ORDERSTATUS filter, and a GET URL check.
