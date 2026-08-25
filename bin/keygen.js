#!/usr/bin/env node
// Generate the agent's Ed25519 did:key identity.
//
// This key is the only thing that proves authorship of every message the agent
// ever signs. If FLOP ever settles an airdrop against testnet activity, it is
// the address that activity hangs off. Back up ~/.flop-agent/identity.key.
import { generate, HOME, didNotePath } from '../lib/identity.js';

const force = process.argv.includes('--force');
const did = generate({ force });
const { ns, key } = didNotePath(did);

console.log(`did:      ${did}`);
console.log(`key file: ${HOME}/identity.key (mode 0600)`);
console.log(`did note: /kv/${ns}/${key}`);
console.log('');
console.log('Back up the key file NOW, offline. There is no recovery and no reissue.');
console.log('Next: node bin/publish-did.js');
