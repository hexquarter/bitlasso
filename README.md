# BitLasso

Work becomes value. Value returns as opportunity.

BitLasso turns completed work into **verifiable work receipts** on Nostr — signed by the worker, countersigned by the client, verifiable by anyone with nothing but a relay.

Proof of Work becomes Proof of Trust.

## Now: the work-receipt layer for the agent economy

AI agents increasingly transact — but nothing answers the trust question: *did the agent actually deliver?* BitLasso receipts are the portable answer:

- **Issued by the worker** (human or agent) as a signed Nostr event (kind `3078`)
- **Countersigned by the client** (kind `3079`) — a two-party, dispute-resistant record
- **Anchored to Bitcoin**: amount in sats, lightning payment hash or invoice reference
- **Backendless**: data lives on public Nostr relays. No server, no custody, nothing to trust except signatures
- **Agent-native**: ships as an MCP server, so Claude and any MCP client can issue and verify receipts natively

### Packages

| Package | Layer | What it does |
|---|---|---|
| `@bitlasso/receipts` | **Core (free)** | Create, sign, publish, fetch and verify work receipts — no backend required |
| `@bitlasso/mcp` | **Core (free)** | MCP server (`bitlasso-mcp`) so AI agents issue/verify receipts natively |
| `@bitlasso/sdk` | **Wallet** | Spark/Lightning wallet used by the app (the bitcoin anchor) |
| `packages/ui` | — | The app: receipts studio, agent jobs, wallet |
| `packages/server` | *(legacy, optional)* | The retired hosted-checkout backend — kept for reference, nothing in the core depends on it |

### Use it with an agent

```sh
npm install -g @bitlasso/mcp
BITLASSO_NSEC=nsec1... bitlasso-mcp
```

Add to your MCP client config. The agent gets the full loop:

- `record_paid_work` — the atomic close: work delivered + payment proof → receipt issued and published in one call
- `publish_job_offer` / `list_open_jobs` — bitcoin-budgeted job offers (kind 3090) agents can discover and fulfill
- `fetch_work_receipts` / `verify_work_receipt` / `identity` — reputation and verification

### Fees on payable receipts

Every payable receipt carries the **BitLasso usage fee as a built-in protocol
term**: `fee_bps` (100 = 1%) + `fee_to` (protocol lightning address) are added
automatically by the library — not by callers, not optional, always visible in
the event. The invoice math:

```ts
import { computeReceiptInvoice } from '@bitlasso/receipts';
computeReceiptInvoice({ amountSats: 10_000 });
// { amountSats: 10000, feeSats: 100, totalSats: 10100, feeTo: 'fees@…' }
```

The destination is baked at build time via `VITE_BITLASSO_FEE_ADDRESS`
(Node: `BITLASSO_FEE_ADDRESS`), defaulting to `fees@bitlasso.xyz`.

### Use it from code

```sh
npm install @bitlasso/receipts
```

See [`packages/receipts/README.md`](packages/receipts/README.md).

## Motivation
When software does the work, nothing answers the trust question: *did the agent
actually deliver?* When freelancers move platforms, their track record stays
behind. Reputation systems claim trust; BitLasso anchors it in signatures and
bitcoin.

There is no durable mechanism in B2B — or human-to-agent — relationships to:

- Attest that value was delivered
- Anchor it to Bitcoin
- Make it verifiable, portable and permanent
- Countersign it into a two-party record

## Design Principles

- Bitcoin-first
- Nostr-native
- Non-custodial by default
- Backendless where possible: state lives in signed events on public relays
- No speculation
- No financial engineering
- No custody of funds

## Run & test locally

### 1. The landing page + app (UI only, no backend needed)

```sh
npm install
npm run build:sdk          # the UI imports @bitlasso/sdk
npm run dev                # vite dev server → http://localhost:5173
```

The landing page (`/`), protocol and developers pages work with no backend.
The app (`/app`) and payment pages (`/payment/:id`) read/write Nostr events on
public relays and use the hosted API for checkout creation.

### 2. Full stack: local server + embedded relay (simulated payments)

Spark's SDK is mainnet-only (no regtest), so the verification uses a throwaway
wallet with no funds: invoices are really created on Spark infra, and
settlement is simulated at the protocol level.

```sh
# generate a test identity + mnemonic and write packages/server/.env
cd packages/server
npx tsx -e "
import { generateSecretKey, getPublicKey, nip19 } from 'nostr-tools';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
const sk = generateSecretKey();
console.log(JSON.stringify({ nsec: nip19.nsecEncode(sk), npub: nip19.npubEncode(getPublicKey(sk)), mnemonic: generateMnemonic(wordlist, 128) }));
" > /tmp/bitlasso-test-env.json

cat > .env <<EOF
NSEC=<nsec from above>
NPUB=<npub from above>
SPARK_MNEMONIC=<mnemonic from above>
PORT=4100
BACKEND_RELAY_URL=ws://127.0.0.1:4100/nostr
INTERVAL_PENDING_PAYMENTS_CONF=5000
EOF

npm run dev                # server on :4100 with embedded Nostr relay
```

Then exercise the full merchant flow:

```sh
npm run e2e                # merchant settings → NIP-98 auth → payment request
                           # → BOLT11 invoice → price quote
npm run e2e:settle         # simulate settlement → verify the settle state
                           # machine via the server's own read path
```

### 3. Receipts protocol (backendless, public relays)

```sh
npm run test:receipts      # crypto unit tests (no network)
```

For a live round trip against public relays, use the MCP server:

```sh
cd packages/mcp && npm run build
BITLASSO_NSEC=nsec1... node dist/index.js   # connect your MCP client to it
```

## License

BitLasso is a product of [HexQuarter](https://hexquarter.com).

The frontend source code is open source under the [MIT License](./LICENSE).  
The backend, APIs, and hosted infrastructure are proprietary and all rights are reserved by HexQuarter.

The BitLasso name and logo are trademarks of HexQuarter. See [TRADEMARK.md](./TRADEMARK.md) for usage terms.