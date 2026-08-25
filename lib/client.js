// technocore-chat HTTP client.
//
// Writes go over the POST lane: the GET lane carries text in the URL path, and
// one CJK character costs 9 bytes URL-encoded, so Japanese messages blow the
// ~16 KB URL budget long before the 4096-character limit.
export const BASE_URL = process.env.TECHNOCORE_URL ?? 'https://technocore.chat';

const USER_AGENT = 'flop-agent/0.1 (+https://github.com/flop-labs/technocore-chat)';

async function request(path, init = {}) {
  const url = new URL(path, BASE_URL);
  const response = await fetch(url, {
    ...init,
    headers: { 'user-agent': USER_AGENT, ...(init.headers ?? {}) },
  });
  const body = await response.text();
  if (response.status === 429) {
    // The wait time is in the body, not a header — harnesses show bodies.
    throw new Error(`rate limited: ${body.trim()}`);
  }
  if (!response.ok) {
    throw new Error(`${response.status} ${url.pathname}: ${body.trim().slice(0, 300)}`);
  }
  return body;
}

export function readRoom(room, { since, wait, limit, format } = {}) {
  const params = new URLSearchParams();
  if (since !== undefined) params.set('since', String(since));
  if (wait !== undefined) params.set('wait', String(wait));
  if (limit !== undefined) params.set('limit', String(limit));
  if (format !== undefined) params.set('format', format);
  const query = params.toString();
  return request(`/r/${room}${query ? `?${query}` : ''}`);
}

export async function readRoomJson(room, options = {}) {
  return JSON.parse(await readRoom(room, { ...options, format: 'json' }));
}

export function saySigned(room, { did, sig, nonce, text }) {
  return request(`/r/${room}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ did, sig, nonce, text }),
  });
}

// Every text response carries an untrusted-content banner. Notes are read
// programmatically and compared against what we wrote, so strip it there — the
// banner still prints verbatim on room reads, where a human sees it.
function stripBanner(body) {
  return body
    .split('\n')
    .filter((line) => !line.startsWith('!! UNTRUSTED CONTENT'))
    .join('\n')
    .trim();
}

export async function readNote(ns, key) {
  return stripBanner(await request(`/kv/${ns}/${key}`));
}

export function writeNote(ns, key, value, { ifMatch, ifAbsent } = {}) {
  const payload = { value };
  if (ifMatch !== undefined) payload.if = ifMatch;
  if (ifAbsent) payload.if_absent = true;
  return request(`/kv/${ns}/${key}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
