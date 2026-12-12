import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DEFAULT_VAULT_SECRET = 'hf-homeland-forge-vault-seal-2026-v1';
const VAULT_SALT = 'hf-vault-kdf-salt-01';

let cachedKey: Buffer | null = null;

function getVaultKey(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = process.env.HF_VAULT_KEY || DEFAULT_VAULT_SECRET;
  cachedKey = crypto.scryptSync(secret, VAULT_SALT, 32);
  return cachedKey;
}

interface EncryptedEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  payload: string;
}

export function encryptJsonPayload(data: unknown): string {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(data), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    payload: encrypted.toString('base64'),
  };
  return JSON.stringify(envelope);
}

export function decryptJsonPayload<T = unknown>(raw: string): T {
  const trimmed = raw.trim();
  // Support legacy plaintext JSON transparently during migration, if encountered
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Partial<EncryptedEnvelope>;
    if (
      parsed.v === 1 &&
      parsed.alg === 'aes-256-gcm' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.tag === 'string' &&
      typeof parsed.payload === 'string'
    ) {
      const key = getVaultKey();
      const iv = Buffer.from(parsed.iv, 'base64');
      const tag = Buffer.from(parsed.tag, 'base64');
      const ciphertext = Buffer.from(parsed.payload, 'base64');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return JSON.parse(decrypted.toString('utf8')) as T;
    }
    return parsed as T;
  }
  throw new Error('Invalid vault payload format');
}

export function readEncryptedJsonFile<T = unknown>(filePath: string): T {
  const raw = fs.readFileSync(filePath, 'utf8');
  return decryptJsonPayload<T>(raw);
}

export function writeEncryptedJsonFileAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = path.join(dir, `.${path.basename(filePath)}.${Date.now()}.tmp`);
  const content = `${encryptJsonPayload(data)}\n`;
  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, filePath);
}
