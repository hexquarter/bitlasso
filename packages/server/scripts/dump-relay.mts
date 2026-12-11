import { SimplePool } from 'nostr-tools';
import { bech32 } from '@scure/base';
import { readFileSync } from 'fs';

const env = Object.fromEntries(readFileSync('.env', 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const serverPub = bech32.decodeToBytes(env.NPUB).bytes;
const pool = new SimplePool();
const events = await pool.querySync(['ws://127.0.0.1:4100/nostr'], { kinds: [30078], limit: 50 });
const list = [...events];
console.log('total kind 30078 on local relay:', list.length);
for (const e of list) {
  console.log('pubkey:', e.pubkey.slice(0, 8), 'server?', e.pubkey === Buffer.from(serverPub).toString('hex'), 'd:', e.tags.find((t) => t[0] === 'd')?.[1]);
}
process.exit(0);
