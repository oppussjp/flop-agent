// Ed25519 did:key identity: generation, loading, signing.
//
// The private key never leaves this module. Nothing here prints, logs or
// transmits it — sign() is the only way callers touch it.
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign as edSign, createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { encodeBase58 } from './base58.js';

export const HOME = process.env.FLOP_AGENT_HOME ?? join(homedir(), '.flop-agent');
const KEY_FILE = join(HOME, 'identity.key');
const STATE_FILE = join(HOME, 'state.json');

// multicodec ed25519-pub, varint-encoded
const ED25519_PUB_PREFIX = Buffer.from([0xed, 0x01]);

function rawPublicKey(publicKey) {
  const jwk = publicKey.export({ format: 'jwk' });
  return Buffer.from(jwk.x, 'base64url');
}

export function didFromPublicKey(publicKey) {
  const multicodec = Buffer.concat([ED25519_PUB_PREFIX, rawPublicKey(publicKey)]);
  return `did:key:z${encodeBase58(multicodec)}`;
}

// The service shards DID notes by fingerprint: first 16 lowercase hex chars of
// SHA-256(did string), split 2 / 14 into /kv/did-<2>/<14>.
export function fingerprint(did) {
  return createHash('sha256').update(did, 'utf8').digest('hex').slice(0, 16);
}

export function didNotePath(did) {
  const fp = fingerprint(did);
  return { ns: `did-${fp.slice(0, 2)}`, key: fp.slice(2) };
}

export function generate({ force = false } = {}) {
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  if (existsSync(KEY_FILE) && !force) {
    throw new Error(`key already exists at ${KEY_FILE} — refusing to overwrite (this would orphan your identity)`);
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pkcs8 = privateKey.export({ format: 'der', type: 'pkcs8' });
  writeFileSync(KEY_FILE, pkcs8.toString('base64') + '\n', { mode: 0o600 });
  chmodSync(KEY_FILE, 0o600);
  return didFromPublicKey(publicKey);
}

export function load() {
  if (!existsSync(KEY_FILE)) {
    throw new Error(`no key at ${KEY_FILE} — run: node bin/keygen.js`);
  }
  const der = Buffer.from(readFileSync(KEY_FILE, 'utf8').trim(), 'base64');
  const privateKey = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  const publicKey = createPublicKey(privateKey);
  const did = didFromPublicKey(publicKey);
  return {
    did,
    // Ed25519 signs the message directly; the digest argument must be null.
    sign(message) {
      return edSign(null, Buffer.from(message, 'utf8'), privateKey).toString('base64url');
    },
  };
}

// The server replaces every invisible character with a space before storage,
// and the signature must cover the STORED bytes. Sweep first, then sign.
export function singleLineSweep(text) {
  return text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ');
}

export function readState() {
  if (!existsSync(STATE_FILE)) return { nonces: {} };
  return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
}

export function writeState(state) {
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
}

// Nonce must strictly increase per (key, room). A ms clock works, but a local
// counter keeps it monotonic even if two writes land inside the same
// millisecond or the clock steps backwards.
export function nextNonce(scope) {
  const state = readState();
  const previous = state.nonces?.[scope] ?? 0;
  const nonce = Math.max(Date.now(), previous + 1);
  state.nonces = { ...state.nonces, [scope]: nonce };
  writeState(state);
  return nonce;
}
