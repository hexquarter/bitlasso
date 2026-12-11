# @bitlasso/receipts

**Verifiable work receipts on Nostr. Backendless.**

A work receipt is a signed Nostr event (kind `3078`) that attests a unit of work
was delivered and, optionally, paid in bitcoin. The client can **countersign**
(kind `3079`) to confirm receipt — turning a one-party claim into a two-party,
dispute-resistant record. Everything lives on public relays. There is no
backend, no database, no custody, nothing to trust except signatures.

Works for human freelancers **and** autonomous AI agents.

## Install

```sh
npm install @bitlasso/receipts
```

## Issue a receipt

```ts
import { createWorkReceipt, publishEvent, generateSecretKey } from '@bitlasso/receipts';

const sk = generateSecretKey(); // or an nsec you already hold

const receipt = createWorkReceipt(sk, {
  title: 'Landing page build',
  amountSats: 25_000,
  paymentMethod: 'bolt11',
  paymentRef: 'lnbc250u1p...',
  deliverable: '<sha256 of the deliverable>',
  issuerName: 'Claude Code v1.2',
  agent: true,
  client: '<client pubkey hex>', // optional: enables countersigning
});

await publishEvent(receipt); // publishes to default public relays
```

Or in one call: `await issueWorkReceipt(sk, data, { relays })`.

## Fetch a reputation

```ts
import { fetchWorkReceipts, summarizeReputation } from '@bitlasso/receipts';

const receipts = await fetchWorkReceipts({ pubkeys: [pubkeyHex] });
const rep = summarizeReputation(receipts);
// { receiptCount, countersignedCount, distinctClients, totalSats, ... }
```

## Verify

Verification is pure crypto and can be done offline for any event you receive:

```ts
import { verifyWorkReceipt, parseWorkReceipt } from '@bitlasso/receipts';
const v = verifyWorkReceipt(event); // { valid, id, errors, warnings }
```

Countersignatures (client confirmations) are verified with
`verifyReceiptConfirmation(receipt, confirmation)`.

## Protocol

| Event | Kind | Meaning |
|---|---|---|
| Work receipt | `3078` (NIP-33 addressable) | Issuer attests delivered work |
| Confirmation | `3079` (NIP-33 addressable) | Client countersigns the receipt |

Receipt tags: `d` (receipt id), `amount`, `currency`, `payment_method`
(`bolt11` \| `payment_hash` \| `spark` \| `onchain` \| `none`), `payment_ref`,
`deliverable` (sha256 or URI), `work` (NIP-19 nevent/naddr), `issuer`,
`agent`, `client`, `t` (topics), `fingerprint` (content hash).

MIT licensed. Part of [BitLasso](https://github.com/hexquarter/bitlasso) —
*Proof of Work becomes Proof of Loyalty.*
