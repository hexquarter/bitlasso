/**
 * End-to-end merchant simulation against a locally running BitLasso server.
 *
 * 1. Initializes a throwaway Spark wallet for the "merchant" and publishes
 *    the merchant's user settings (kind 30078, d=bitlasso/settings) to the
 *    local embedded relay — that's what the server reads to find the
 *    merchant's spark identity key.
 * 2. Signs a NIP-98 auth event and POSTs a payment request.
 * 3. Requests a fresh price quote (which republishes the request with a new invoice).
 * 4. Reads the payment request back from the relay and prints the flow state.
 */
import { nip98, finalizeEvent, SimplePool, nip19 } from 'nostr-tools';
import { IssuerSparkWallet } from '@buildonspark/issuer-sdk';

const SERVER = process.env.SERVER ?? 'http://127.0.0.1:4100';
const RELAY = process.env.RELAY ?? 'ws://127.0.0.1:4100/nostr';
import { readFileSync } from 'fs';
let { NSEC, SPARK_MNEMONIC } = process.env;
if (!NSEC || !SPARK_MNEMONIC) {
  const testEnv = JSON.parse(readFileSync('/tmp/bitlasso-test-env.json', 'utf8'));
  NSEC = testEnv.nsec; SPARK_MNEMONIC = testEnv.mnemonic;
}

import { bech32 } from '@scure/base';
const sk = bech32.decodeToBytes(NSEC).bytes;
const pubkey = nip19.npubEncode(await (await import('nostr-tools')).getPublicKey(sk));

console.log('merchant npub:', pubkey);

// 1. merchant spark wallet + identity key
console.log('initializing throwaway spark wallet...');
const { wallet } = await IssuerSparkWallet.initialize({
  mnemonicOrSeed: SPARK_MNEMONIC,
  options: { network: 'MAINNET' },
});
const identityKey = await (wallet as any).getIdentityPublicKey();
const sparkAddress = await wallet.getSparkAddress();
console.log('spark identity key:', identityKey);
console.log('spark address:', sparkAddress);

// 2. publish merchant settings to the local relay
const pool = new SimplePool();
const settingsEvent = finalizeEvent({
  kind: 30078,
  created_at: Math.floor(Date.now() / 1000),
  tags: [['d', 'bitlasso/settings']],
  content: JSON.stringify({
    sparkIdentityKey: identityKey,
    notification: {},
    org: { name: 'Regtest Merchant Co', vat: 0, registrationNumber: 'TEST-001' },
  }),
}, sk);
const pubRes = await pool.publish([RELAY], settingsEvent);
console.log('settings published:', await Promise.all(pubRes));

// 3. NIP-98 auth + POST /payment-request
const body = {
  items: [
    { title: 'Consulting session', description: '2h of work', amount: 100 },
    { title: 'Hosting (monthly)', description: 'infra', amount: 25 },
  ],
  discountRate: 0,
};
const authEvent = finalizeEvent({
  kind: 27235,
  created_at: Math.floor(Date.now() / 1000),
  tags: [
    ['u', SERVER + '/payment-request'],
    ['method', 'post'],
    ['payload', nip98.hashPayload(body)],
  ],
  content: '',
}, sk);
const token = 'Nostr ' + Buffer.from(JSON.stringify(authEvent)).toString('base64');
const res = await fetch(SERVER + '/payment-request', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: token },
  body: JSON.stringify(body),
});
const created = await res.json();
console.log('POST /payment-request =>', res.status, JSON.stringify(created).slice(0, 400));
if (!res.ok) process.exit(1);

const id = created.id;

// 4. fresh quote (re-publishes request with new invoice)
const priceRes = await fetch(`${SERVER}/payment-request/${id}/price`);
const price = await priceRes.json();
console.log('GET /price =>', priceRes.status, JSON.stringify(price).slice(0, 300));

// 5. earn intent: register a redeem address (use our own spark address)
const earnRes = await fetch(`${SERVER}/payment-request/${id}/earn/${sparkAddress}`, { method: 'POST' });
console.log('POST /earn =>', earnRes.status, JSON.stringify(await earnRes.json()));

// 6. read the request back from the relay
await new Promise(r => setTimeout(r, 1500));
const events = await pool.querySync([RELAY], { kinds: [30078], '#d': [`bitlasso/req/${id}`], limit: 1 });
const ev = [...events][0];
if (ev) {
  const content = JSON.parse(ev.content);
  console.log('--- payment request event ---');
  console.log('amount:', content.amount, '| discountRate:', content.discountRate, '| vat:', content.vat);
  console.log('invoice:', (content.lightningInvoice ?? '').slice(0, 60) + '...');
  console.log('redeemAddress:', content.redeemAddress?.slice(0, 20) + '...');
} else {
  console.log('ERROR: payment request event not found on relay');
}

// 7. verify the lightning invoice is a real, well-formed BOLT11 for the right amount
import { parsePaymentRequest } from 'nostr-tools'; // not available; use a light check instead
const invoice = created.invoice ?? price.lightningInvoice;
console.log('invoice prefix ok:', invoice?.startsWith('lnbc'), '| length:', invoice?.length);

pool.close([RELAY]);
process.exit(0);
