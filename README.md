# n8n-nodes-2checkout

n8n community nodes for **[2Checkout](https://www.2checkout.com/)** (now Verifone): read orders from the 2Checkout REST API 6.0 and start workflows from **IPN** (Instant Payment Notification) webhooks, with signature verification and the read receipt 2Checkout expects.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

![Demo workflow](https://raw.githubusercontent.com/rkbwp/n8n-nodes-2checkout/main/docs/images/demo-workflow.png)

- [Installation](#installation)
- [Credentials](#credentials)
- [Nodes and operations](#nodes-and-operations)
- [Trigger setup (IPN)](#trigger-setup-ipn)
- [How it works](#how-it-works)
- [Compatibility](#compatibility)
- [Limitations and roadmap](#limitations-and-roadmap)
- [Development](#development)
- [Resources](#resources)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/). In n8n, go to **Settings → Community Nodes → Install** and enter:

```
n8n-nodes-2checkout
```

The package has **no runtime dependencies**.

## Credentials

You need a 2Checkout merchant account.

1. In the 2Checkout Merchant Control Panel, open **Integrations → Webhooks & API**.
2. Copy your **Merchant Code** and **Secret Key**.
3. In n8n, create a **2Checkout API** credential, paste both values and click **Test**. The test sends `GET /rest/6.0/leads/`.

![Credential](https://raw.githubusercontent.com/rkbwp/n8n-nodes-2checkout/main/docs/images/credential.png)

The same Secret Key is used to sign API requests and to verify IPN signatures.

## Nodes and operations

### 2Checkout (action node)

| Resource | Operation | Endpoint | Notes |
|---|---|---|---|
| Order | **Get** | `GET /orders/{OrderReference}/` | Fetch one order by its reference number |
| Order | **Get Many** | `GET /orders/` | Return All or Limit, plus filters: Status, Approve Status, Start/End Date, External Reference Number, Partner Orders, Test Orders |

If you don't set a **Start Date**, 2Checkout returns only the last 7 days of orders. "Continue on Fail" is supported. API errors show 2Checkout's own `error_code` and `message`.

![Get many orders](https://raw.githubusercontent.com/rkbwp/n8n-nodes-2checkout/main/docs/images/order-get-many.png)

### 2Checkout Trigger

Starts a workflow when 2Checkout sends an IPN, for example on a new sale, a refund or a renewal. Each IPN becomes one item with every IPN field. Product fields such as `IPN_PID`, `IPN_PNAME` and `IPN_PRICE` come as arrays.

**Options → Order Statuses** (e.g. `COMPLETE, REFUND`) starts the workflow only for those `ORDERSTATUS` values. Other IPNs still get a read receipt, so 2Checkout doesn't retry them.

## Trigger setup (IPN)

1. Add a **2Checkout Trigger** node, select your credential, save and **activate** the workflow.
2. Copy the trigger's **Production URL**. n8n must be reachable from the internet: n8n Cloud, a public server, or a tunnel for local testing.
3. In 2Checkout, open **Integrations → Webhooks & API → IPN Settings**, add the URL, enable **SHA2** (SHA-256) and save. 2Checkout checks the URL with a GET request, and the trigger answers 200.
4. Test it: open an order, click **Resend IPN**, then check **Debug IPN** in 2Checkout and **Executions** in n8n.

![Trigger](https://raw.githubusercontent.com/rkbwp/n8n-nodes-2checkout/main/docs/images/trigger.png)

## How it works

**API authentication.** Every REST call carries

```
X-Avangate-Authentication: code="{MERCHANT_CODE}" date="{YYYY-MM-DD HH:MM:SS UTC}" hash="{HASH}" algo="sha256"
```

where `HASH = HMAC-SHA256(len(code) + code + len(date) + date, secretKey)`. The hash depends on the current time, so it can't be a fixed header. The credential builds it fresh for every request in a function-based `authenticate`. That also makes it work with n8n's HTTP Request node, for endpoints this node doesn't cover yet.

**IPN verification.** The trigger reads the raw form body in received order. It builds `byteLength(value) + value` for every field except `HASH`, `SIGNATURE_SHA2_256` and `SIGNATURE_SHA3_256`, writing an empty value as `0`, and compares the HMAC-SHA256 with `SIGNATURE_SHA2_256` in constant time. If they differ, it responds **400** and the workflow doesn't start.

**Read receipt.** If the signature is valid, the trigger responds with

```
<sig algo="sha256" date="YmdHis">HMAC-SHA256(IPN_PID[0], IPN_PNAME[0], IPN_DATE, DATE)</sig>
```

so 2Checkout marks the IPN as delivered and stops retrying. Without it, 2Checkout keeps resending the IPN.

Design decisions, with the alternatives considered, are logged in [docs/decisions.md](docs/decisions.md).

## Compatibility

- Tested with n8n **2.35** (self-hosted) against a live 2Checkout account: credential test, order Get / Get Many, and a resent IPN verified end-to-end, with the read receipt accepted in Debug IPN.
- Uses n8n nodes API version 1.

## Limitations and roadmap

- Only the **Order** resource for now. Planned: Subscription (Get, Get Many, Enable, Disable), Customer (Get) and Product (Get, Get Many).
- Only the SHA-256 IPN signature is checked. The deprecated MD5 `HASH` is ignored.
- 2Checkout has no API for registering IPN URLs, so you add the URL in the control panel yourself.
- Planned: publishing through GitHub Actions with npm provenance, and n8n verification.

## Development

```bash
npm install
npm run lint     # n8n community-node lint rules
npm run build
npm test         # Node's built-in test runner, no extra dependencies
```

The unit tests check the auth header against the docs' example source string, and the IPN read receipt against the hashes published in the 2Checkout docs.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [2Checkout REST API authentication](https://docs.2checkout.com/api-reference/reference/authentication.md)
- [2Checkout Order API](https://docs.2checkout.com/api-reference/reference/order.md)
- [Calculate the IPN HASH signature](https://docs.2checkout.com/2checkout-apis/2checkout-apis/webhooks/instant-payment-notification-ipn/calculate-the-ipn-hash-signature.md)
- [IPN read receipt response](https://docs.2checkout.com/2checkout-apis/2checkout-apis/webhooks/instant-payment-notification-ipn/ipn-read-receipt-response-for-2checkout.md)

## License

[MIT](LICENSE)
