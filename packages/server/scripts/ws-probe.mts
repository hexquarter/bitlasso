// Raw WebSocket probe against the embedded relay: publish an event and query it back.
import WebSocket from 'ws';
import { finalizeEvent, generateSecretKey } from 'nostr-tools';
import { readFileSync } from 'fs';

const env = Object.fromEntries(readFileSync('.env', 'utf8').trim().split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
import { bech32 } from '@scure/base';
const sk = bech32.decodeToBytes(env.NSEC).bytes;

const ws = new WebSocket('ws://127.0.0.1:4100/nostr');
ws.on('open', () => {
  const ev = finalizeEvent({
    kind: 30078,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['d', 'bitlasso/probe']],
    content: JSON.stringify({ probe: true }),
  }, sk);
  ws.send(JSON.stringify(['EVENT', ev]));
  setTimeout(() => {
    ws.send(JSON.stringify(['REQ', 'q1', { kinds: [30078], limit: 10 }]));
  }, 500);
});
ws.on('message', (m) => console.log('<<', m.toString().slice(0, 300)));
ws.on('error', (e) => console.log('ws error:', (e as Error).message));
setTimeout(() => process.exit(0), 4000);
