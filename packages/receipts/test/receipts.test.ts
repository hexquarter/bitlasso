import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  createWorkReceipt,
  createJobOffer,
  parseJobOffer,
  countersignReceipt,
  generateSecretKey,
  getPublicKey,
  parseWorkReceipt,
  verifyReceiptConfirmation,
  verifyWorkReceipt,
  DEFAULT_RELAYS,
  WORK_RECEIPT_KIND,
  WORK_CONFIRMATION_KIND,
} from '../src/index.js';

test('create and verify a valid work receipt', () => {
  const sk = generateSecretKey();
  const event = createWorkReceipt(sk, {
    title: 'Landing page build',
    description: 'Designed and shipped a responsive landing page',
    amountSats: 25_000,
    paymentMethod: 'bolt11',
    paymentRef: 'lnbc25u1pnx...',
    deliverable: 'a'.repeat(64),
    issuerName: 'Claude Code',
    agent: true,
    tags: ['frontend', 'react'],
  });

  assert.equal(event.kind, WORK_RECEIPT_KIND);
  const v = verifyWorkReceipt(event);
  assert.equal(v.valid, true, `errors: ${v.errors.join('; ')}`);
  const parsed = parseWorkReceipt(event);
  assert.equal(parsed?.title, 'Landing page build');
  assert.equal(parsed?.amountSats, 25_000);
  assert.equal(parsed?.agent, true);
});

test('tampered event fails verification', () => {
  const sk = generateSecretKey();
  const event = createWorkReceipt(sk, { title: 'T', amountSats: 100 });
  const tampered = { ...event, content: JSON.stringify({ title: 'Changed after signing' }) };
  const v = verifyWorkReceipt(tampered);
  assert.equal(v.valid, false);
  assert.ok(v.errors.some((e) => e.includes('tampered')), `errors: ${v.errors.join('; ')}`);
});

test('countersignature binds client and issuer', () => {
  const issuer = generateSecretKey();
  const client = generateSecretKey();
  const receipt = createWorkReceipt(issuer, { title: 'API integration', amountSats: 50_000, client: getPublicKey(client) });
  const confirmation = countersignReceipt(client, receipt, { note: 'Delivered as agreed', rating: 1 });
  assert.equal(confirmation.kind, WORK_CONFIRMATION_KIND);
  assert.equal(confirmation.pubkey, getPublicKey(client));
  const v = verifyReceiptConfirmation(receipt, confirmation);
  assert.equal(v.valid, true, `errors: ${v.errors.join('; ')}`);

  // wrong receipt -> must fail
  const other = createWorkReceipt(issuer, { title: 'Other work' });
  const bad = verifyReceiptConfirmation(other, confirmation);
  assert.equal(bad.valid, false);
});

test('self-countersignature is rejected', () => {
  const issuer = generateSecretKey();
  const receipt = createWorkReceipt(issuer, { title: 'x' });
  const selfConf = countersignReceipt(issuer, receipt);
  const v = verifyReceiptConfirmation(receipt, selfConf);
  assert.equal(v.valid, false);
  assert.ok(v.errors.some((e) => e.includes('self-signature')));
});

test('warnings for self-attested receipts', () => {
  const sk = generateSecretKey();
  const event = createWorkReceipt(sk, { title: 'Solo claim' });
  const v = verifyWorkReceipt(event);
  assert.equal(v.valid, true);
  assert.ok(v.warnings.length >= 2);
});

test('hex string keys accepted', () => {
  const sk = generateSecretKey();
  const hex = Array.from(sk, (b) => b.toString(16).padStart(2, '0')).join('');
  const event = createWorkReceipt(hex, { title: 'hex key' });
  assert.equal(verifyWorkReceipt(event).valid, true);
});

test('job offer + fulfilled receipt round trip', () => {
  const merchant = generateSecretKey();
  const agent = generateSecretKey();
  const offer = createJobOffer(merchant, {
    title: 'Translate README to French',
    budgetSats: 5_000,
    paymentMethod: 'bolt11',
    paymentRef: 'lnurl:agent@zap.com',
    deliverable: 'French README as text, sha256 attached',
    deadline: Math.floor(Date.now() / 1000) + 86_400,
  });
  const parsed = parseJobOffer(offer);
  assert.equal(parsed?.title, 'Translate README to French');
  assert.equal(parsed?.budgetSats, 5_000);
  assert.ok(parsed?.coordinate.startsWith('3090:'));

  const receipt = createWorkReceipt(agent, {
    title: 'Translated README to French',
    amountSats: 5_000,
    paymentMethod: 'bolt11',
    paymentRef: 'lnbc...paid',
    job: parsed!.coordinate,
    agent: true,
    client: getPublicKey(merchant),
  });
  assert.equal(parseWorkReceipt(receipt)?.job, parsed!.coordinate);
  assert.equal(verifyWorkReceipt(receipt).valid, true);
});

test('default relays are wss endpoints', () => {
  for (const r of DEFAULT_RELAYS) assert.ok(r.startsWith('wss://'), r);
});

test('fee math: total = amount + fee, fee only when destination set', async () => {
  const { computeReceiptInvoice } = await import('../src/index.js');
  const withFee = computeReceiptInvoice({ amountSats: 10_000, paymentTo: 'a@x.com', feeBps: 100, feeTo: 'fees@x.com' });
  assert.equal(withFee.feeSats, 100);
  assert.equal(withFee.totalSats, 10_100);
  assert.equal(withFee.feeTo, 'fees@x.com');

  const noDest = computeReceiptInvoice({ amountSats: 10_000, feeBps: 100 });
  assert.equal(noDest.feeSats, 0);
  assert.equal(noDest.totalSats, 10_000);
  assert.equal(noDest.feeTo, undefined);

  const noFee = computeReceiptInvoice({ amountSats: 10_000, paymentTo: 'a@x.com' });
  assert.equal(noFee.feeSats, 0);
});
