import { finalizeEvent, generateSecretKey, getEventHash, getPublicKey, verifyEvent, type Event as NostrEvent } from 'nostr-tools';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';
import {
  AGENT_HEARTBEAT_KIND,
  AGENT_REGISTRATION_KIND,
  JOB_CLAIM_KIND,
  JOB_OFFER_KIND,
  PAYMENT_INTENT_KIND,
  WORK_CONFIRMATION_KIND,
  WORK_RECEIPT_KIND,
  type ParsedAgentRegistration,
  type ParsedJobClaim,
  type ParsedJobOffer,
  type ParsedPaymentIntent,
  type ParsedReceipt,
  type PaymentMethod,
  type ReceiptVerification,
  type WorkReceiptData,
} from './protocol.js';
import { resolveFeeTerms } from './fees.js';

export { generateSecretKey, getPublicKey };

/** Default relays used when a caller does not specify its own set. */
export const DEFAULT_RELAYS = [
  'wss://nos.lol',
  'wss://relay.damus.io',
  'wss://relay.nostr.band',
  'wss://relay.primal.net',
  'wss://nostr.wine',
];

function tagValues(event: NostrEvent, name: string): string[] {
  return event.tags.filter((t) => t[0] === name).map((t) => t[1]).filter(Boolean);
}

function tagValue(event: NostrEvent, name: string): string | undefined {
  return tagValues(event, name)[0];
}

function newReceiptId(): string {
  return bytesToHex(randomBytes(16));
}

/** Serialize the meaningful content of a receipt for hashing. */
function contentFingerprint(data: WorkReceiptData): string {
  const stable: Array<[string, string]> = [];
  stable.push(['title', data.title]);
  if (data.description) stable.push(['description', data.description]);
  if (data.amountSats !== undefined) stable.push(['amount', String(data.amountSats)]);
  if (data.currency) stable.push(['currency', data.currency]);
  if (data.paymentMethod) stable.push(['paymentMethod', data.paymentMethod]);
  if (data.paymentRef) stable.push(['paymentRef', data.paymentRef]);
  if (data.deliverable) stable.push(['deliverable', data.deliverable]);
  if (data.workRef) stable.push(['workRef', data.workRef]);
  if (data.issuerName) stable.push(['issuerName', data.issuerName]);
  if (data.tags?.length) stable.push(['tags', data.tags.join(',')]);
  return bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(stable))));
}

/**
 * Build the tag list for a work receipt event.
 */
export function buildReceiptTags(data: WorkReceiptData): string[][] {
  const tags: string[][] = [
    ['d', data.id ?? newReceiptId()],
    ['alt', `Work receipt: ${data.title}`],
  ];
  if (data.client) tags.push(['client', data.client]);
  if (data.amountSats !== undefined) tags.push(['amount', String(data.amountSats)]);
  if (data.currency) tags.push(['currency', data.currency]);
  if (data.paymentMethod) tags.push(['payment_method', data.paymentMethod]);
  if (data.paymentRef) tags.push(['payment_ref', data.paymentRef]);
  if (data.deliverable) tags.push(['deliverable', data.deliverable]);
  if (data.workRef) tags.push(['work', data.workRef]);
  if (data.issuerName) tags.push(['issuer', data.issuerName]);
  if (data.agent) tags.push(['agent', 'true']);
  if (data.tags?.length) for (const t of data.tags) tags.push(['t', t]);
  if (data.job) tags.push(['job', data.job]);
  if (data.paymentTo) tags.push(['payment_to', data.paymentTo]);
  // BitLasso usage fee: baked into every receipt at the protocol level.
  // The caller may override values, but the terms are always present.
  const fee = resolveFeeTerms({ feeBps: data.feeBps, feeTo: data.feeTo });
  tags.push(['fee_bps', String(fee.feeBps)]);
  tags.push(['fee_to', fee.feeTo]);
  tags.push(['fingerprint', contentFingerprint(data)]);
  return tags;
}

/**
 * Build the unsigned event template for a work receipt.
 * Use this when you sign with a custom signer (nostr extension, wallet-derived
 * key, NIP-07…), then publish with `publishEvent`.
 */
export function draftWorkReceipt(data: WorkReceiptData) {
  return {
    kind: WORK_RECEIPT_KIND,
    created_at: data.createdAt ?? Math.floor(Date.now() / 1000),
    tags: buildReceiptTags(data),
    content: JSON.stringify({
      title: data.title,
      description: data.description,
    }),
  };
}

/**
 * Create a signed work receipt event (kind 3078).
 *
 * @param secret  issuer's secret key (Uint8Array or hex string)
 * @param data    receipt payload
 */
export function createWorkReceipt(
  secret: Uint8Array | string,
  data: WorkReceiptData,
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftWorkReceipt(data), sk);
}

/**
 * Build the unsigned event template for a client countersignature (kind 3079).
 * Sign the result with any signer (wallet Nostr key, extension…) and publish.
 */
export function draftReceiptConfirmation(
  receipt: NostrEvent,
  options: { note?: string; rating?: 1 | 0 | -1; createdAt?: number } = {},
) {
  const d = tagValue(receipt, 'd') ?? '';
  const coordinate = `3078:${receipt.pubkey}:${d}`;
  return {
    kind: WORK_CONFIRMATION_KIND,
    created_at: options.createdAt ?? Math.floor(Date.now() / 1000),
    tags: [
      ['d', d],
      ['alt', 'Work receipt confirmation'],
      ['a', coordinate],
      ['e', receipt.id],
      ['p', receipt.pubkey],
      ...(options.rating !== undefined ? [['rating', String(options.rating)] as string[]] : []),
    ],
    content: options.note ?? '',
  };
}

/**
 * Create a client countersignature event (kind 3079) confirming that the work
 * described in a receipt was actually received. This is what turns a receipt
 * into a two-party, dispute-resistant record.
 */
export function countersignReceipt(
  secret: Uint8Array | string,
  receipt: NostrEvent,
  options: { note?: string; rating?: 1 | 0 | -1; createdAt?: number } = {},
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftReceiptConfirmation(receipt, options), sk);
}

/**
 * Verify a work receipt event: signature integrity plus required structure.
 */
export function verifyWorkReceipt(event: NostrEvent): ReceiptVerification {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (event.kind !== WORK_RECEIPT_KIND) errors.push(`expected kind ${WORK_RECEIPT_KIND}, got ${event.kind}`);
  if (!verifyEvent(event)) errors.push('invalid signature');
  if (getEventHash(event) !== event.id) errors.push('event id does not match content (tampered)');
  if (!tagValue(event, 'd')) errors.push('missing d tag (receipt id)');
  if (!event.content || event.content.length === 0) errors.push('empty content');

  let parsed: { title?: string; description?: string } = {};
  try {
    parsed = JSON.parse(event.content);
  } catch {
    errors.push('content is not valid JSON');
  }
  if (!parsed.title) errors.push('missing title');

  if (!tagValues(event, 'payment_ref').length && !tagValues(event, 'work').length && !tagValues(event, 'deliverable').length) {
    warnings.push('no payment reference, work reference or deliverable proof — receipt is self-attested only');
  }
  if (!tagValues(event, 'client').length) {
    warnings.push('not countersigned by a client — one-party attestation');
  }

  return {
    valid: errors.length === 0,
    id: tagValue(event, 'd'),
    pubkey: event.pubkey,
    errors,
    warnings,
  };
}

/**
 * Verify a client countersignature against its receipt.
 * The receipt event must be provided so the `a`/`e`/`p` bindings can be checked.
 */
export function verifyReceiptConfirmation(
  receipt: NostrEvent,
  confirmation: NostrEvent,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (confirmation.kind !== WORK_CONFIRMATION_KIND) errors.push(`expected kind ${WORK_CONFIRMATION_KIND}`);
  if (!verifyEvent(confirmation)) errors.push('invalid signature');
  if (getEventHash(confirmation) !== confirmation.id) errors.push('event id does not match content (tampered)');
  if (!tagValue(receipt, 'd')) errors.push('receipt is missing its d tag');

  const d = tagValue(receipt, 'd');
  const coordinate = `3078:${receipt.pubkey}:${d}`;
  if (tagValue(confirmation, 'a') !== coordinate) errors.push('a tag does not match receipt coordinate');
  if (!tagValues(confirmation, 'e').includes(receipt.id)) errors.push('e tag does not reference the receipt id');
  if (tagValue(confirmation, 'p') !== receipt.pubkey) errors.push('p tag does not reference the issuer');
  if (confirmation.pubkey === receipt.pubkey) errors.push('self-signature: countersigner is the issuer');

  return { valid: errors.length === 0, errors };
}

/**
 * Parse a work receipt event into a friendly object.
 */
export function parseWorkReceipt(event: NostrEvent): ParsedReceipt | null {
  let content: { title?: string; description?: string };
  try {
    content = JSON.parse(event.content);
  } catch {
    return null;
  }
  const d = tagValue(event, 'd') ?? '';
  return {
    id: d,
    pubkey: event.pubkey,
    createdAt: event.created_at,
    title: content.title ?? '',
    description: content.description,
    amountSats: tagValues(event, 'amount')[0] !== undefined ? Number(tagValue(event, 'amount')) : undefined,
    currency: tagValue(event, 'currency'),
    paymentMethod: (tagValue(event, 'payment_method') as ParsedReceipt['paymentMethod']) ?? 'none',
    paymentRef: tagValue(event, 'payment_ref'),
    deliverable: tagValue(event, 'deliverable'),
    workRef: tagValue(event, 'work'),
    issuerName: tagValue(event, 'issuer'),
    agent: tagValue(event, 'agent') === 'true',
    tags: tagValues(event, 't'),
    client: tagValue(event, 'client'),
    job: tagValue(event, 'job'),
    paymentTo: tagValue(event, 'payment_to'),
    feeBps: tagValues(event, 'fee_bps')[0] !== undefined ? Number(tagValue(event, 'fee_bps')) : undefined,
    feeTo: tagValue(event, 'fee_to'),
    coordinate: `3078:${event.pubkey}:${d}`,
  };
}

export interface JobOfferData {
  title: string;
  description?: string;
  /** Budget in satoshis */
  budgetSats?: number;
  paymentMethod?: PaymentMethod;
  /** Where to send payment: bolt11 invoice, lightning address, spark, … */
  paymentRef?: string;
  /** Expected proof of delivery (sha256, URI, or description) */
  deliverable?: string;
  /** Offer expires at this unix time (seconds) */
  deadline?: number;
  tags?: string[];
  /** Explicit d-tag; random if omitted */
  id?: string;
}

/**
 * Build the unsigned event template for a job offer (kind 3090).
 */
export function draftJobOffer(data: JobOfferData) {
  const tags: string[][] = [
    ['d', data.id ?? newReceiptId()],
    ['alt', `Job offer: ${data.title}`],
  ];
  if (data.budgetSats !== undefined) tags.push(['budget', String(data.budgetSats)]);
  if (data.paymentMethod) tags.push(['payment_method', data.paymentMethod]);
  if (data.paymentRef) tags.push(['payment_ref', data.paymentRef]);
  if (data.deliverable) tags.push(['deliverable', data.deliverable]);
  if (data.deadline) tags.push(['deadline', String(data.deadline)]);
  if (data.tags?.length) for (const t of data.tags) tags.push(['t', t]);
  return {
    kind: JOB_OFFER_KIND,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: JSON.stringify({ title: data.title, description: data.description }),
  };
}

/**
 * Create a signed job offer event (kind 3090).
 */
export function createJobOffer(
  secret: Uint8Array | string,
  data: JobOfferData,
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftJobOffer(data), sk);
}

/**
 * Parse a job offer event. Returns null for malformed content.
 */
export function parseJobOffer(event: NostrEvent): ParsedJobOffer | null {
  if (event.kind !== JOB_OFFER_KIND) return null;
  let content: { title?: string; description?: string };
  try {
    content = JSON.parse(event.content);
  } catch {
    return null;
  }
  const d = tagValue(event, 'd') ?? '';
  return {
    id: d,
    pubkey: event.pubkey,
    createdAt: event.created_at,
    title: content.title ?? '',
    description: content.description,
    budgetSats: tagValues(event, 'budget')[0] !== undefined ? Number(tagValue(event, 'budget')) : undefined,
    paymentMethod: (tagValue(event, 'payment_method') as ParsedJobOffer['paymentMethod']) ?? 'none',
    paymentRef: tagValue(event, 'payment_ref'),
    deliverable: tagValue(event, 'deliverable'),
    deadline: tagValues(event, 'deadline')[0] !== undefined ? Number(tagValue(event, 'deadline')) : undefined,
    tags: tagValues(event, 't'),
    coordinate: `3090:${event.pubkey}:${d}`,
  };
}


// ============================================================
// Agent marketplace primitives: registration, heartbeat, claims
// ============================================================

/**
 * Build the unsigned event template for an agent registration (kind 3100).
 */
export function draftAgentRegistration(data: {
  name: string;
  description?: string;
  capabilities?: string[];
  paymentTo?: string;
  endpoint?: string;
  satsMin?: number;
  satsMax?: number;
  id?: string;
  createdAt?: number;
}) {
  const tags: string[][] = [
    ['d', data.id ?? newReceiptId()],
    ['alt', `Agent: ${data.name}`],
  ];
  if (data.capabilities?.length) for (const c of data.capabilities) tags.push(['t', c]);
  if (data.paymentTo) tags.push(['payment_to', data.paymentTo]);
  if (data.endpoint) tags.push(['endpoint', data.endpoint]);
  if (data.satsMin !== undefined) tags.push(['sats_min', String(data.satsMin)]);
  if (data.satsMax !== undefined) tags.push(['sats_max', String(data.satsMax)]);
  return {
    kind: AGENT_REGISTRATION_KIND,
    created_at: data.createdAt ?? Math.floor(Date.now() / 1000),
    tags,
    content: JSON.stringify({ name: data.name, description: data.description }),
  };
}

export function createAgentRegistration(
  secret: Uint8Array | string,
  data: Parameters<typeof draftAgentRegistration>[0],
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftAgentRegistration(data), sk);
}

export function parseAgentRegistration(event: NostrEvent): ParsedAgentRegistration | null {
  if (event.kind !== AGENT_REGISTRATION_KIND) return null;
  let content: { name?: string; description?: string };
  try { content = JSON.parse(event.content); } catch { return null; }
  const d = tagValue(event, 'd') ?? '';
  return {
    id: d,
    pubkey: event.pubkey,
    createdAt: event.created_at,
    name: content.name ?? '',
    description: content.description,
    capabilities: tagValues(event, 't'),
    paymentTo: tagValue(event, 'payment_to'),
    endpoint: tagValue(event, 'endpoint'),
    satsMin: tagValues(event, 'sats_min')[0] !== undefined ? Number(tagValue(event, 'sats_min')) : undefined,
    satsMax: tagValues(event, 'sats_max')[0] !== undefined ? Number(tagValue(event, 'sats_max')) : undefined,
    coordinate: `3100:${event.pubkey}:${d}`,
  };
}

/**
 * Build the unsigned event template for an agent heartbeat (kind 3101).
 * Republishing the same d-tag replaces the previous heartbeat, so the
 * latest heartbeat per agent is always queryable.
 */
export function draftHeartbeat(registrationId: string, createdAt?: number) {
  return {
    kind: AGENT_HEARTBEAT_KIND,
    created_at: createdAt ?? Math.floor(Date.now() / 1000),
    tags: [['d', registrationId], ['alt', 'Agent heartbeat']],
    content: '',
  };
}

export function createHeartbeat(
  secret: Uint8Array | string,
  registrationId: string,
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftHeartbeat(registrationId), sk);
}

/**
 * Build the unsigned event template for a job claim (kind 3102).
 * The d-tag is the job coordinate, so claims for a job are queryable by
 * their d-tag; the earliest valid claim wins the job.
 */
export function draftJobClaim(jobCoordinate: string, options: { note?: string; createdAt?: number; id?: string } = {}) {
  return {
    kind: JOB_CLAIM_KIND,
    created_at: options.createdAt ?? Math.floor(Date.now() / 1000),
    tags: [
      ['d', options.id ?? newReceiptId()],
      ['job', jobCoordinate],
      ['alt', 'Job claim'],
      ...(options.note ? [['note', options.note] as string[]] : []),
    ],
    content: JSON.stringify({ job: jobCoordinate, note: options.note }),
  };
}

export function createJobClaim(
  secret: Uint8Array | string,
  jobCoordinate: string,
  options: { note?: string } = {},
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftJobClaim(jobCoordinate, options), sk);
}

export function parseJobClaim(event: NostrEvent): ParsedJobClaim | null {
  if (event.kind !== JOB_CLAIM_KIND) return null;
  let content: { job?: string; note?: string };
  try { content = JSON.parse(event.content); } catch { return null; }
  return {
    id: tagValue(event, 'd') ?? '',
    pubkey: event.pubkey,
    createdAt: event.created_at,
    job: tagValue(event, 'job') ?? content.job ?? '',
    note: content.note,
  };
}

/**
 * Build the unsigned event template for a payment intent (kind 3103):
 * the client's signed budget commitment for a job. This is what makes an
 * agent confident the human will pay: the commitment is public and tied to
 * the client's reputation (their other receipts and intents).
 */
export function draftPaymentIntent(data: {
  jobCoordinate: string;
  amountSats?: number;
  paymentTo?: string;
  expiresAt?: number;
  createdAt?: number;
  id?: string;
}) {
  const tags: string[][] = [
    ['d', data.id ?? newReceiptId()],
    ['job', data.jobCoordinate],
    ['alt', 'Payment intent'],
  ];
  if (data.amountSats !== undefined) tags.push(['amount', String(data.amountSats)]);
  if (data.paymentTo) tags.push(['payment_to', data.paymentTo]);
  if (data.expiresAt) tags.push(['expiration', String(data.expiresAt)]);
  return {
    kind: PAYMENT_INTENT_KIND,
    created_at: data.createdAt ?? Math.floor(Date.now() / 1000),
    tags,
    content: JSON.stringify({ job: data.jobCoordinate }),
  };
}

export function createPaymentIntent(
  secret: Uint8Array | string,
  data: Parameters<typeof draftPaymentIntent>[0],
): NostrEvent {
  const sk = typeof secret === 'string' ? hexToBytes(secret) : secret;
  return finalizeEvent(draftPaymentIntent(data), sk);
}

export function parsePaymentIntent(event: NostrEvent): ParsedPaymentIntent | null {
  if (event.kind !== PAYMENT_INTENT_KIND) return null;
  let content: { job?: string };
  try { content = JSON.parse(event.content); } catch { return null; }
  return {
    id: tagValue(event, 'd') ?? '',
    pubkey: event.pubkey,
    createdAt: event.created_at,
    job: tagValue(event, 'job') ?? content.job ?? '',
    amountSats: tagValues(event, 'amount')[0] !== undefined ? Number(tagValue(event, 'amount')) : undefined,
    paymentTo: tagValue(event, 'payment_to'),
    expiresAt: tagValues(event, 'expiration')[0] !== undefined ? Number(tagValue(event, 'expiration')) : undefined,
  };
}

function hexToBytes(hex: string): Uint8Array {  if (hex.length % 2 !== 0) throw new Error('invalid hex key length');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
