import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PORT = Number(process.env.PORT ?? 4000);
// On Railway the database must live on the attached volume; the app directory is rebuilt on every deploy.
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? process.env.RAILWAY_VOLUME_MOUNT_PATH ?? 'data');
/** Express `trust proxy` setting. Railway terminates TLS one hop in front of the app. */
const trustProxyEnv = process.env.TRUST_PROXY;
export const TRUST_PROXY: string | number =
  trustProxyEnv !== undefined
    ? /^\d+$/.test(trustProxyEnv)
      ? Number(trustProxyEnv)
      : trustProxyEnv
    : process.env.RAILWAY_ENVIRONMENT
      ? 1
      : 'loopback';
export const STARTING_CASH = 100_000;

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadSecret(): string {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(DATA_DIR, 'jwt-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}

export const JWT_SECRET = loadSecret();
