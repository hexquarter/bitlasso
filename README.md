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

| Package | What it does |
|---|---|
| `@bitlasso/receipts` | Pure TypeScript library: create, sign, publish, fetch and verify work receipts (no backend required) |
| `@bitlasso/mcp` | MCP server (`bitlasso-mcp`) so AI agents can issue/verify receipts via the Model Context Protocol |
| `@bitlasso/sdk` | Full BitLasso SDK (wallet + API client for the hosted checkout) |
| `packages/ui` | The BitLasso app: Lightning checkouts, loyalty receipts, redemption |
| `packages/server` | Optional backend for the hosted checkout flow (non-custodial; funds never touch it) |

### Use it with an agent

```sh
npm install -g @bitlasso/mcp
BITLASSO_NSEC=nsec1... bitlasso-mcp
```

Add to your MCP client config; the agent gets tools: `issue_work_receipt`,
`fetch_work_receipts`, `verify_work_receipt`, `identity`.

### Use it from code

```sh
npm install @bitlasso/receipts
```

See [`packages/receipts/README.md`](packages/receipts/README.md).

## Motivation
Most loyalty systems reward spending. Crypto loyalty often rewards speculation.
Reputation systems claim trust. BitLasso anchors trust in signatures and bitcoin.

BitLasso rewards completed work.

There is no durable mechanism in B2B — or human-to-agent — relationships to:

- Tokenize delivered value
- Anchor it to Bitcoin
- Make it verifiable and portable
- Reinforce long-term collaboration
- Payments are isolated events. BitLasso turns them into recurring relationships.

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
                           # → BOLT11 invoice → price quote → earn intent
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

## Development

A monorepo containing the BitLasso SDK and UI application, with the UI fully integrated to use the SDK for all API operations.

The monorepo restructuring and SDK-UI integration has been successfully completed:

- **SDK Package**: Created as `packages/sdk/` with full TypeScript support
- **UI Integration**: All API calls in the UI now use the SDK
- **Type Safety**: Consistent types across both packages
- **Build System**: npm workspaces with separate build scripts
- **Development**: Dev server runs successfully with hot reload

Structure is defined as followed:

```
bitlasso/
├── packages/
│   ├── sdk/           # @bitlasso/sdk - TypeScript SDK package
│   │   ├── src/       # Source files (api.ts, auth.ts, wallet.ts, etc.)
│   │   ├── dist/      # Compiled JavaScript and type definitions
│   │   ├── package.json
│   │   └── README.md  # SDK documentation
│   └── ui/            # @bitlasso/ui - React UI application
│       ├── src/       # React components and pages
│       ├── package.json
│       └── vite.config.ts
├── package.json       # Root monorepo configuration
└── README.md
```

## Packages

### SDK (`packages/sdk/`)

A TypeScript SDK that provides direct access to BitLasso API functionality:

- **API Client**: `BitLassoAPI` class for all API operations
- **Authentication**: NIP-98 and Nostr extension support
- **Wallet Operations**: Interface for wallet management
- **Type Safety**: Full TypeScript support with comprehensive types

**Key Features:**
- Get system status and settings
- Create and manage payment requests
- Purchase credits with automatic L402 authentication
- Parse Lightning invoices
- Wallet operations (mint, burn, transfer tokens)

### UI (`packages/ui/`)

The React-based web application that now uses the SDK for backend operations:

- **Framework**: React 19 + Vite + TypeScript
- **Styling**: Tailwind CSS + Radix UI components
- **SDK Integration**: Uses `@bitlasso/sdk` for all API calls
- **Wallet**: Integrated Breez SDK wallet functionality

### Development

#### Prerequisites

- Node.js 18+
- npm or yarn

#### Setup

```bash
# Install all dependencies
npm install

# Build SDK first
npm run build:sdk

# Start development server
npm run dev
```

#### Available Scripts

```bash
# Development
npm run dev              # Start UI dev server
npm run build:sdk        # Build SDK package
npm run build:ui         # Build UI package
npm run build            # Build both packages

# Linting
npm run lint             # Lint UI code
```

## License

BitLasso is a product of [HexQuarter](https://hexquarter.com).

The frontend source code is open source under the [MIT License](./LICENSE).  
The backend, APIs, and hosted infrastructure are proprietary and all rights are reserved by HexQuarter.

The BitLasso name and logo are trademarks of HexQuarter. See [TRADEMARK.md](./TRADEMARK.md) for usage terms.