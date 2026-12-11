/**
 * Settlement simulation: Spark's SDK is MAINNET-only (no regtest), so we
 * simulate the settlement confirmation at the protocol level:
 *  1. Take the last created payment request.
 *  2. Publish a `bitlasso/payment` settlement event (what confirmPendingPayments
 *     does when it detects a settled lightning invoice).
 *  3. Fetch the request back through the server's own fetchPaymentRequest and
 *     verify settleTx / settlementMode are populated (this is exactly the read
 *     path the confirm loop and the payment page use).
 */
import { bech32 } from '@scure/base';
import { readFileSync } from 'fs';

const env = Object.fromEntries(readFileSync('.env', 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const keypair = {
  publicKey: Buffer.from(bech32.decodeToBytes(env.NPUB).bytes).toString('hex'),
  privateKey: bech32.decodeToBytes(env.NSEC).bytes,
};

const { fetchPaymentRequest, publishPayment } = await import('../src/nostr.js');
const { fetchLastPaymentRequestFromRelay } = await import('./dump-relay-helper.mjs').catch(() => ({ fetchLastPaymentRequestFromRelay: undefined }));

// pick the most recent bitlasso/req on the local relay
import { SimplePool } from 'nostr-tools';
const pool = new SimplePool();
const events = [...await pool.querySync(['ws://127.0.0.1:4100/nostr'], { kinds: [30078], limit: 100 })];
const reqEvents = events.filter((e) => e.tags.some((t) => t[0] === 'd' && t[1]?.startsWith('bitlasso/req/')));
reqEvents.sort((a, b) => b.created_at - a.created_at);
const id = reqEvents[0].tags.find((t) => t[0] === 'd')![1].slice('bitlasso/req/'.length);
console.log('settling payment request:', id);

// simulate a lightning settlement tx
const fakeSettleTx = `sim-settle-${Date.now()}`;
await publishPayment(keypair, { ...JSON.parse(reqEvents[0].content), id, eventId: reqEvents[0].id, settleTx: '', settlementMode: 'lightning' } as any, fakeSettleTx, 'spark', 'sim-price-ref');
console.log('settlement event published:', fakeSettleTx);

await new Promise((r) => setTimeout(r, 2000));
const full = await fetchPaymentRequest(keypair, id);
console.log('--- read back via server code path ---');
console.log('found:', !!full);
if (full) {
  console.log('settleTx:', full.settleTx);
  console.log('settlementMode:', full.settlementMode);
  console.log('amount:', full.amount, 'invoiceId:', full.invoiceId?.slice(0, 12) + '...');
  console.log('earn/redeem:', full.redeemAddress?.slice(0, 16) + '...');
  const ok = full.settleTx === fakeSettleTx && full.settlementMode === 'spark';
  console.log(ok ? '✅ SETTLEMENT STATE OK' : '❌ settlement state mismatch');
}
process.exit(full?.settleTx === fakeSettleTx ? 0 : 1);
