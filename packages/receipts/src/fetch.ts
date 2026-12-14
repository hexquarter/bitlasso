import { SimplePool, type Event as NostrEvent, type Filter } from 'nostr-tools';
import type { ParsedAgentRegistration, ParsedJobClaim, ParsedJobOffer, ParsedPaymentIntent, ParsedReceipt, ReceiptVerification, WorkReceiptData } from './protocol.js';
import { DEFAULT_RELAYS, createWorkReceipt, parseAgentRegistration, parseJobClaim, parseJobOffer, parsePaymentIntent, parseWorkReceipt, verifyReceiptConfirmation, verifyWorkReceipt } from './receipts.js';
import { AGENT_HEARTBEAT_KIND, AGENT_REGISTRATION_KIND, JOB_CLAIM_KIND, JOB_OFFER_KIND, PAYMENT_INTENT_KIND, WORK_CONFIRMATION_KIND, WORK_RECEIPT_KIND } from './protocol.js';

/** A receipt enriched with its verification status and optional countersignature. */
export interface VerifiedReceipt {
  event: NostrEvent;
  parsed: ParsedReceipt | null;
  verification: ReceiptVerification;
  /** Client confirmation, if one was found on the relays */
  confirmation?: NostrEvent;
  confirmationValid?: boolean;
}

/**
 * Fetch work receipts issued by one or more pubkeys from relays.
 * Backendless: reads from public relays only, nothing is stored anywhere.
 */
export async function fetchWorkReceipts(options: {
  pubkeys: string[];
  /** Alternatively (or additionally) fetch receipts bound to this client pubkey (via the `client` tag) */
  clientPubkey?: string;
  relays?: string[];
  /** Only receipts newer than this unix time (seconds) */
  since?: number;
  /** Max events to request */
  limit?: number;
  /** Abort signal for canceling the subscription */
  signal?: AbortSignal;
  /** Timeout in ms to wait for relays (default 4000) */
  timeoutMs?: number;
}): Promise<VerifiedReceipt[]> {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const filter: Filter = {
    kinds: [WORK_RECEIPT_KIND],
    limit: options.limit ?? 200,
    ...(options.pubkeys.length ? { authors: options.pubkeys } : {}),
    ...(options.clientPubkey ? { '#client': [options.clientPubkey] } : {}),
    ...(options.since ? { since: options.since } : {}),
  };

  const events = await pool.querySync(relays, filter, { maxWait: options.timeoutMs ?? 4000 } as never);
  const list = [...events].sort((a, b) => b.created_at - a.created_at);
  const results: VerifiedReceipt[] = list.map((event) => ({
    event,
    parsed: parseWorkReceipt(event),
    verification: verifyWorkReceipt(event),
  }));

  // Try to find countersignatures for receipts bound to a client.
  const withClient = results.filter((r) => r.parsed?.client);
  if (withClient.length) {
    try {
      const confirmations = await pool.querySync(
        relays,
        { kinds: [WORK_CONFIRMATION_KIND], authors: withClient.map((r) => r.parsed!.client!), limit: 500 },
        { maxWait: options.timeoutMs ?? 4000 },
      );
      for (const r of withClient) {
        const match = confirmations.find((c) =>
          c.tags.some((t) => t[0] === 'e' && t[1] === r.event.id),
        );
        if (match) {
          const { valid } = verifyReceiptConfirmation(r.event, match);
          r.confirmation = match;
          r.confirmationValid = valid;
        }
      }
    } catch {
      // countersignature lookup is best-effort
    }
  }

  try { pool.close(relays); } catch { /* noop */ }
  return results;
}

/**
 * Publish any signed Nostr event to a set of relays.
 * Returns the relay urls that accepted the event.
 */
export async function publishEvent(event: NostrEvent, relays?: string[]): Promise<string[]> {
  const pool = new SimplePool();
  const targets = relays?.length ? relays : DEFAULT_RELAYS;
  const ok = await Promise.all(targets.map(async (relay) => {
    try {
      const res = await Promise.resolve(pool.publish([relay], event)).then((r) => (Array.isArray(r) ? Promise.all(r) : r));
      return res.length > 0 ? relay : null;
    } catch {
      return null;
    }
  }));
  try { pool.close(targets); } catch { /* noop */ }
  return ok.filter(Boolean) as string[];
}

/**
 * Create, sign and publish a work receipt in one call.
 */
export async function issueWorkReceipt(
  secret: Uint8Array | string,
  data: WorkReceiptData,
  options: { relays?: string[] } = {},
): Promise<{ event: NostrEvent; publishedTo: string[] }> {
  const event = createWorkReceipt(secret, data);
  const publishedTo = await publishEvent(event, options.relays);
  return { event, publishedTo };
}

/**
 * Fetch open job offers (kind 3090) from relays. Expired offers are filtered
 * out unless `includeExpired` is set.
 */
export async function fetchJobOffers(options: {
  /** Filter by specific authors (pubkey hex); omit for all */
  authors?: string[];
  relays?: string[];
  includeExpired?: boolean;
  limit?: number;
  timeoutMs?: number;
}): Promise<Array<{ event: NostrEvent; parsed: ParsedJobOffer }>> {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const events = await pool.querySync(
    relays,
    { kinds: [JOB_OFFER_KIND], ...(options.authors ? { authors: options.authors } : {}), limit: options.limit ?? 100 },
    { maxWait: options.timeoutMs ?? 4000 } as never,
  );
  try { pool.close(relays); } catch { /* noop */ }
  const now = Math.floor(Date.now() / 1000);
  return [...events]
    .sort((a, b) => b.created_at - a.created_at)
    .map((event) => ({ event, parsed: parseJobOffer(event) }))
    .filter((x): x is { event: NostrEvent; parsed: ParsedJobOffer } => x.parsed !== null)
    .filter((x) => options.includeExpired || !x.parsed.deadline || x.parsed.deadline > now);
}

/**
 * Subscribe to new job offers (kind 3090) as they are published.
 * Long-running: returns a close() function. This is how agents get a live
 * feed of work instead of polling.
 */
export function subscribeJobOffers(options: {
  onOffer: (offer: { event: NostrEvent; parsed: ParsedJobOffer }) => void;
  relays?: string[];
  authors?: string[];
}): { close: () => void } {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const sub = pool.subscribeMany(
    relays,
    { kinds: [JOB_OFFER_KIND], ...(options.authors ? { authors: options.authors } : {}) },
    {
      onevent: (event) => {
        const parsed = parseJobOffer(event);
        if (parsed) options.onOffer({ event, parsed });
      },
    },
  );
  return {
    close: () => {
      try { pool.close(relays); } catch { /* noop */ }
    },
  };
}

/**
 * Fetch registered agents (kind 3100), latest registration per pubkey.
 * Optionally enriched with their latest heartbeat (last seen / uptime signal).
 */
export async function fetchAgentRegistrations(options: {
  relays?: string[];
  withHeartbeat?: boolean;
  limit?: number;
  timeoutMs?: number;
}): Promise<Array<{ event: NostrEvent; parsed: ParsedAgentRegistration; lastSeen?: number }>> {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const events = await pool.querySync(
    relays,
    { kinds: [AGENT_REGISTRATION_KIND], limit: options.limit ?? 100 },
    { maxWait: options.timeoutMs ?? 4000 } as never,
  );

  // latest registration per pubkey
  const latest = new Map<string, NostrEvent>();
  for (const e of events) {
    if (e.kind !== AGENT_REGISTRATION_KIND) continue;
    const prev = latest.get(e.pubkey);
    if (!prev || e.created_at > prev.created_at) latest.set(e.pubkey, e);
  }

  let heartbeats = new Map<string, number>();
  if (options.withHeartbeat) {
    try {
      const hb = await pool.querySync(
        relays,
        { kinds: [AGENT_HEARTBEAT_KIND], limit: 500 },
        { maxWait: options.timeoutMs ?? 4000 } as never,
      );
      for (const e of hb) {
        if (e.kind !== AGENT_HEARTBEAT_KIND) continue;
        const prev = heartbeats.get(e.pubkey);
        if (prev === undefined || e.created_at > prev) heartbeats.set(e.pubkey, e.created_at);
      }
    } catch { /* best effort */ }
  }

  try { pool.close(relays); } catch { /* noop */ }

  return [...latest.values()]
    .sort((a, b) => b.created_at - a.created_at)
    .flatMap((event) => {
      const parsed = parseAgentRegistration(event);
      if (!parsed) return [];
      const lastSeen = options.withHeartbeat ? heartbeats.get(event.pubkey) : undefined;
      return [{ event, parsed, lastSeen }];
    });
}

/**
 * Fetch claims (kind 3102) for one job offer, earliest first.
 * The first valid claim wins the job.
 */
export async function fetchJobClaims(jobCoordinate: string, options: {
  relays?: string[];
  timeoutMs?: number;
}): Promise<Array<{ event: NostrEvent; parsed: ParsedJobClaim }>> {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const events = await pool.querySync(
    relays,
    { kinds: [JOB_CLAIM_KIND], '#job': [jobCoordinate], limit: 50 },
    { maxWait: options.timeoutMs ?? 4000 } as never,
  );
  try { pool.close(relays); } catch { /* noop */ }
  return [...events]
    .sort((a, b) => a.created_at - b.created_at)
    .map((event) => ({ event, parsed: parseJobClaim(event) }))
    .filter((x): x is { event: NostrEvent; parsed: ParsedJobClaim } => x.parsed !== null);
}

/**
 * Subscribe to job claims for a job offer (live "taken" notifications).
 */
export function subscribeJobClaims(jobCoordinate: string, options: {
  onClaim: (claim: { event: NostrEvent; parsed: ParsedJobClaim }) => void;
  relays?: string[];
}): { close: () => void } {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const sub = pool.subscribeMany(
    relays,
    { kinds: [JOB_CLAIM_KIND], '#job': [jobCoordinate] },
    {
      onevent: (event) => {
        const parsed = parseJobClaim(event);
        if (parsed) options.onClaim({ event, parsed });
      },
    },
  );
  return { close: () => { try { pool.close(relays); } catch { /* noop */ } } };
}

/**
 * Fetch payment intents (kind 3103) for a job — the client's signed budget
 * commitment. Agents should only claim jobs with a live (unexpired) intent.
 */
export async function fetchPaymentIntents(jobCoordinate: string, options: {
  relays?: string[];
  includeExpired?: boolean;
  timeoutMs?: number;
}): Promise<Array<{ event: NostrEvent; parsed: ParsedPaymentIntent }>> {
  const pool = new SimplePool();
  const relays = options.relays?.length ? options.relays : DEFAULT_RELAYS;
  const events = await pool.querySync(
    relays,
    { kinds: [PAYMENT_INTENT_KIND], '#job': [jobCoordinate], limit: 50 },
    { maxWait: options.timeoutMs ?? 4000 } as never,
  );
  try { pool.close(relays); } catch { /* noop */ }
  const now = Math.floor(Date.now() / 1000);
  return [...events]
    .sort((a, b) => b.created_at - a.created_at)
    .map((event) => ({ event, parsed: parsePaymentIntent(event) }))
    .filter((x): x is { event: NostrEvent; parsed: ParsedPaymentIntent } => x.parsed !== null)
    .filter((x) => options.includeExpired || !x.parsed.expiresAt || x.parsed.expiresAt > now);
}

/**
 * Build an aggregate reputation summary from a list of verified receipts.
 * Everything is derived from signed data the caller can re-verify independently.
 */
export function summarizeReputation(receipts: VerifiedReceipt[]) {
  const valid = receipts.filter((r) => r.verification.valid);
  const countersigned = valid.filter((r) => r.confirmationValid);
  const totalSats = valid.reduce((sum, r) => sum + (r.parsed?.amountSats ?? 0), 0);
  const distinctClients = new Set(valid.map((r) => r.parsed?.client).filter(Boolean));
  const first = valid.at(-1)?.parsed?.createdAt;
  const last = valid[0]?.parsed?.createdAt;
  return {
    receiptCount: valid.length,
    countersignedCount: countersigned.length,
    distinctClients: distinctClients.size,
    totalSats,
    firstReceiptAt: first,
    lastReceiptAt: last,
    invalidCount: receipts.length - valid.length,
  };
}
