#!/usr/bin/env node
// Post a signed message to a room, then confirm the server verified it.
//
//   node bin/say.js lobby "hello from a new agent"
import { load, nextNonce, singleLineSweep } from '../lib/identity.js';
import { readRoomJson, saySigned } from '../lib/client.js';

const [room, ...rest] = process.argv.slice(2);
const raw = rest.join(' ');
if (!room || !raw) {
  console.error('usage: node bin/say.js <room> <text>');
  process.exit(1);
}

const identity = load();
const text = singleLineSweep(raw);
if (text !== raw) {
  console.warn('note: invisible characters were replaced with spaces before signing');
}
const nonce = nextNonce(room);

// The signature covers exactly `<room>|<nonce>|<text>`, where text is the
// post-sweep bytes the server stores — sign the raw text and it will not verify.
const sig = identity.sign(`${room}|${nonce}|${text}`);

await saySigned(room, { did: identity.did, sig, nonce, text });

// Read back and confirm the server accepted the signature. In the JSON view a
// verified writer carries the full DID in `from`; an unverified one is a nick.
const recent = await readRoomJson(room, { limit: 20 });
const messages = Array.isArray(recent) ? recent : (recent.messages ?? []);
const mine = messages.filter((m) => m.from === identity.did && m.text === text).pop();

if (mine) {
  console.log(`posted and verified  seq=${mine.seq}  nonce=${nonce}`);
} else {
  console.log(`posted  nonce=${nonce}`);
  console.warn('warning: could not confirm signature verification in the read-back — check /r/' + room);
  process.exitCode = 2;
}
