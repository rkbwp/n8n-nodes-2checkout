# n8n-nodes-2checkout — Project Guide for Claude Code

## What we are building
An n8n **community node package** for **2Checkout (Verifone)**, which has no n8n node today (neither built-in nor community, checked Dec 2026).

The package contains:
1. **Credentials**: merchant code + secret key, which sign every REST request with an HMAC header.
2. **2Checkout node (actions)**: get or search orders, manage subscriptions, read customers and products.
3. **2Checkout Trigger node**: receives IPN webhooks, verifies their signature and starts a workflow.

Out of scope: Google Sheets, Slack, email. Those are other n8n nodes that users connect *after* ours. They appear only in the demo templates of Phase 6.

**Why:** a portfolio piece for the n8n Forward Deployed Engineer role, whose must-haves include building custom nodes and handling authentication patterns. The author (Rizwan) runs 2Checkout in production on ChargePanda.

---

## CURRENT MODE: FAST-TRACK (apply first, learn properly after)
The n8n FDE job (posted 16 Nov 2026, no closing date) could close any time, so we work in two stages.

**Stage A: Days 1–3, then apply.**
- **Day 1, FAST MODE.** Skip the teaching rules below. Build a working MVP quickly:
  - Phase 0 scaffold
  - Phase 1 credentials with HMAC auth + credential test
  - Phase 2 Order → Get and Order → Search only
  - Phase 3 IPN Trigger (signature check + read receipt)
  
  Test it against my real 2Checkout account. Keep commits small and clean, authored by me.
- **Day 2, UNDERSTAND MODE.** Build nothing new. Walk me through these three pieces line by line:
  1. the HMAC auth header
  2. the IPN signature verification
  3. the IPN read-receipt response
  
  Then I rewrite those three functions myself while you review. Quiz me until I can explain each one without notes. Write `docs/decisions.md` entries for the choices made on Day 1.
- **Day 3, SHIP + APPLY.**
  - README with screenshots
  - public GitHub repo (MIT)
  - npm publish (verification not needed yet)
  - one demo workflow screenshot
  
  Then I apply with the repo + npm links.

**Stage B: after applying, in TEACHING MODE.** Use the full rules in the next section. Continue with the rest of Phase 2 (Subscriptions, Customers, Products), tests, Phase 4 polish, Phase 5 (GitHub Actions provenance + Creator Portal) and Phase 6 (templates, Loom). Refactor whatever I don't understand; don't rewrite what already works and is clear to me.

---

## HOW YOU MUST WORK WITH ME (teaching mode, applies in Stage B and on Day 2)
I am a PHP/Laravel developer learning TypeScript and n8n internals. Build this **with** me, not for me.

1. **Explain before you code.** At the start of each phase, explain in simple terms (Roman Urdu or simple English):
   - what we are about to build
   - which files will change
   - why it works this way
   
   Compare to Laravel where it helps, e.g. "credentials file ≈ a config + auth middleware".
2. **Small steps.** One file or one concept at a time. After each step, stop and tell me what to run and what I should see.
3. **I write the key parts myself.** You explain and give hints; I type; you review my code like a senior engineer. I write these parts:
   - the HMAC hash function (Phase 1)
   - the "Get Order" operation (Phase 2)
   - the IPN signature check (Phase 3)
   
   You may write boilerplate, wiring and repetitive operations.
4. **Ask me to predict.** Before running something, ask: "What do you think will happen?"
5. **Quiz at the end of each phase.** Ask 3 short questions and only move on once I can answer them.
6. **Decision log.** Whenever we make a design choice, add 3–6 lines to `docs/decisions.md`: the choice, the alternatives, and why. I must be able to defend every choice in an interview.
7. **Verify, don't guess.** For any 2Checkout endpoint, field name or n8n API you are unsure about, check the official docs first (docs.2checkout.com, docs.n8n.io) and tell me which page you used.
8. **Git:** commits are made as me. Never add `Co-Authored-By` or any Claude/AI attribution to commits or files. Use small commits with clear messages.
9. **Secrets:** never commit merchant code or secret key. Use n8n credentials only, plus `.env` in `.gitignore` for test scripts.

---

## Key technical facts (verify against the docs as we go)
- **Scaffold:** `npm create @n8n/node@latest` (official n8n-node CLI). Scripts: `npm run dev` (starts n8n with hot reload), `npm run lint`, `npm run build`, `npm run release`.
- **2Checkout REST API 6.0 auth:** every request sends the header
  `X-Avangate-Authentication: code="{MERCHANT_CODE}" date="{YYYY-MM-DD HH:MM:SS UTC}" hash="{HASH}" algo="sha256"`
  where `HASH = HMAC_SHA256( len(code) + code + len(date) + date , secretKey )`.
  The hash depends on the current time, so static header auth will not work. The credential needs a function-based `authenticate`, or the node computes the header per request. Decide in Phase 1 and log the decision.
- **IPN webhooks:** form-encoded POST. Verify `SIGNATURE_SHA2_256` = HMAC_SHA256 over the length-prefixed values of all fields except the hash fields, in received order. Arrays are flattened, and an empty value becomes `0`. After verifying, the response body must contain the read receipt `<sig algo="sha256" date="YmdHis">HASH</sig>`. Otherwise 2Checkout keeps retrying. Follow the official "Calculate the IPN HASH signature" and "IPN read receipt response" pages exactly.
- **Verification rules (n8n Creator Portal):**
  - MIT license
  - npm repository URL matches the public GitHub repo
  - **no runtime dependencies** (devDependencies only)
  - published **from GitHub Actions with npm provenance** (required since May 2026)
  - no file-system or environment-variable access
- **Open question for Phase 1:** check whether n8n's linter allows Node's `crypto` module in community nodes. If not, use Web Crypto (`globalThis.crypto.subtle`, HMAC-SHA256). Log the result.

---

## Phases and checkpoints

### Phase 0: Concepts + scaffold (½ day)
- Explain: what an n8n node is, declarative vs programmatic style, how credentials attach to a node, and how `npm run dev` loads the node.
- Scaffold the project, run `npm run dev`, and find the empty node in the n8n UI.
- Create a public GitHub repo with an MIT license and push the first commit.
- ✅ Checkpoint: I can see our node in the node panel at localhost:5678.

### Phase 1: Credentials + HMAC auth (1 day)
- **I write** `buildAuthHeader(merchantCode, secretKey, date)`.
- Add a unit test (dev-only test runner) that uses the **example values from the 2Checkout docs** and checks the expected hash.
- Wire it into the credential, and add a credential **test request** (a cheap GET endpoint) so "Test credential" goes green.
- ✅ Checkpoint: the test passes, and "Test credential" works with my real/sandbox account.

### Phase 2: Action node (1.5 days)
Resources and operations (confirm endpoints in the docs first):
- **Order:** Get (by reference number), Search (with filters and pagination)
- **Subscription:** Get, Search, Disable, Enable
- **Customer:** Get
- **Product:** Get, List

Rules:
- **I write** Order → Get. Claude writes the rest after I understand the pattern.
- Handle pagination ("Return All" toggle + limit) and errors (clear `NodeApiError` messages), and support "Continue on Fail".
- ✅ Checkpoint: in a workflow I can fetch a real order and list subscriptions.

### Phase 3: Trigger node, IPN webhook (1.5 days)
- Webhook trigger that parses the form-encoded IPN body.
- **I write** the signature verification. Reject invalid signatures with 400 and do not start the workflow.
- Return the read-receipt `<sig …>` body so 2Checkout marks the IPN as delivered.
- Optional filter: order status / event type (e.g. COMPLETE, REFUND, subscription events).
- Unit-test the verification against the docs' example payload.
- Live test: expose local n8n through a tunnel (e.g. cloudflared), set it as the IPN URL in the 2Checkout control panel, and use **Resend IPN + Debug IPN**.
- ✅ Checkpoint: a real/resent IPN starts the workflow, and 2Checkout shows the IPN as successful.

### Phase 4: Polish (½ day)
- Icon, field descriptions and hints, consistent naming. `npm run lint` must be clean.
- README covering what it does, install, credentials setup, operations table, trigger setup with screenshots, and limitations.
- ✅ Checkpoint: a stranger could install and use it from the README alone.

### Phase 5: Release + verification (½ day)
- Add the GitHub Actions publish workflow from n8n-nodes-starter (with provenance). Configure an npm **Trusted Publisher** for the repo.
- Tag a release, check the npm page shows provenance, then install the package in a clean n8n via Community Nodes.
- Submit to the n8n Creator Portal for verification.
- ✅ Checkpoint: the package is live on npm with provenance and submitted to the portal.

### Phase 6: Showcase (½ day)
- 2 workflow templates:
  - (a) new 2Checkout sale → Slack message + Google Sheet row
  - (b) failed subscription renewal → dunning email
  
  Export the JSON into `/examples` and submit to the n8n template library.
- 2-minute Loom demo, a LinkedIn post, and the repo pinned on GitHub.
- n8n application: link the npm package + repo, and attach a screenshot of a workflow using it.

---

## Interview prep: I must be able to explain
- Why the auth header can't be static, and how the HMAC source string is built.
- How IPN verification works, and what happens if I skip the read receipt.
- Why verified nodes can't have runtime dependencies, and what provenance proves.
- Declarative vs programmatic nodes, and which one we chose and why.
- How pagination and error handling work in our node.

---

## n8n node-building reference
The scaffold ships n8n's own agent guidance for building nodes:
@AGENTS.md
