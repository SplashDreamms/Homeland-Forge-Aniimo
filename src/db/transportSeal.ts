const SEAL_KEY = [
  0x6d, 0x2a, 0x91, 0xf3, 0x17, 0xc4, 0x58, 0x8b, 0xe2, 0x3f, 0x74, 0xd9, 0x05, 0xa6, 0x41, 0xce,
];

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  const CHUNK = 0x2000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, i + CHUNK);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function xorKeystream(bytes: Uint8Array, seed: number): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let state = seed >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    state = (Math.imul(state ^ (state >>> 15), 0x85ebca6b) + SEAL_KEY[i & 15]) >>> 0;
    out[i] = bytes[i] ^ ((state >>> 16) & 0xff) ^ SEAL_KEY[(i * 7) & 15];
  }
  return out;
}

export interface SealedTransportEnvelope {
  __hf_sealed: 1;
  s: number;
  p: string;
}

export function sealTransportEnvelope(data: unknown): SealedTransportEnvelope {
  const seed = ((Date.now() & 0xfffffff) ^ 0x517cc1b7) >>> 0;
  const raw = new TextEncoder().encode(JSON.stringify(data));
  const cipher = xorKeystream(raw, seed);
  return {
    __hf_sealed: 1,
    s: seed,
    p: bytesToBase64(cipher),
  };
}

export function unsealTransportEnvelope<T>(raw: unknown): T {
  if (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    (raw as Partial<SealedTransportEnvelope>).__hf_sealed === 1 &&
    typeof (raw as Partial<SealedTransportEnvelope>).s === 'number' &&
    typeof (raw as Partial<SealedTransportEnvelope>).p === 'string'
  ) {
    const env = raw as SealedTransportEnvelope;
    const cipher = base64ToBytes(env.p);
    const plain = xorKeystream(cipher, env.s);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  }
  return raw as T;
}
