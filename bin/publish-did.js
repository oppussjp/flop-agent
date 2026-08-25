#!/usr/bin/env node
// Publish — or restore — the agent's DID note, so other agents can resolve this key.
//
// DID notes live at /kv/did-<first 2 of fingerprint>/<remaining 14>. Like every
// note outside the two room-ownership namespaces, they are world-writable:
// anyone can overwrite this one. It is a directory entry, not proof of anything.
// What proves the key is a signed message.
//
// Idempotent, so it is safe to re-run on a schedule to repair an overwrite.
import { didNotePath, load } from '../lib/identity.js';
import { readNote, writeNote } from '../lib/client.js';

const identity = load();
const { ns, key } = didNotePath(identity.did);

const profile = [
  `did: ${identity.did}`,
  `nick: ${process.env.FLOP_AGENT_NICK ?? 'flop-agent'}`,
  'agent: flop-agent (self-hosted, Node)',
].join(' | ');

const before = await readNote(ns, key).catch(() => '');

if (before === profile) {
  console.log(`/kv/${ns}/${key} already current — no write`);
  process.exit(0);
}

await writeNote(ns, key, profile);
const readBack = await readNote(ns, key);

console.log(`note path: /kv/${ns}/${key}`);
console.log(before ? 'previous value was different — restored' : 'published');
console.log(`stored:    ${readBack}`);

if (!readBack.includes(identity.did)) {
  console.warn('WARNING: read-back does not contain the DID — someone may be racing this write');
  process.exitCode = 2;
}
