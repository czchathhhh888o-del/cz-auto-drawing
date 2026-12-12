import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

export interface SigningInfo {
  keystoreBase64: string;
  password: string;
  alias: string;
  sha1: string;
  sha256: string;
}

interface StoredMeta {
  password: string;
  alias: string;
  sha1: string;
  sha256: string;
}

function parseFingerprint(raw: string): string {
  const idx = raw.indexOf('=');
  return (idx >= 0 ? raw.slice(idx + 1) : raw).trim().toUpperCase();
}

export function getOrCreateSigningInfo(rootDir: string): SigningInfo {
  const signingDir = path.join(rootDir, '.signing');
  const jksPath = path.join(signingDir, 'czchat-release.jks');
  const metaPath = path.join(signingDir, 'czchat-meta.json');

  if (fs.existsSync(jksPath) && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredMeta;
      const keystoreBase64 = fs.readFileSync(jksPath).toString('base64');
      if (meta.sha1 && meta.sha256 && meta.password && meta.alias && keystoreBase64) {
        return {
          keystoreBase64,
          password: meta.password,
          alias: meta.alias,
          sha1: meta.sha1,
          sha256: meta.sha256,
        };
      }
    } catch {
      // Regenerate if metadata is corrupt
    }
  }

  fs.mkdirSync(signingDir, { recursive: true });
  const keyPem = path.join(signingDir, 'tmp-key.pem');
  const certPem = path.join(signingDir, 'tmp-cert.pem');
  const password = process.env.ANDROID_KEYSTORE_PASSWORD || 'CZChatKey2026!';
  const alias = process.env.ANDROID_KEY_ALIAS || 'czchat';

  try {
    execFileSync('openssl', [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      keyPem,
      '-out',
      certPem,
      '-days',
      '10000',
      '-subj',
      '/CN=CZ Chat/OU=Mobile/O=CZ Chat/L=Karachi/ST=Sindh/C=PK',
    ]);

    execFileSync('openssl', [
      'pkcs12',
      '-export',
      '-in',
      certPem,
      '-inkey',
      keyPem,
      '-out',
      jksPath,
      '-name',
      alias,
      '-passout',
      `pass:${password}`,
    ]);

    const sha1Raw = execFileSync('openssl', [
      'x509',
      '-in',
      certPem,
      '-noout',
      '-fingerprint',
      '-sha1',
    ]).toString('utf8');

    const sha256Raw = execFileSync('openssl', [
      'x509',
      '-in',
      certPem,
      '-noout',
      '-fingerprint',
      '-sha256',
    ]).toString('utf8');

    const sha1 = parseFingerprint(sha1Raw);
    const sha256 = parseFingerprint(sha256Raw);
    const meta: StoredMeta = { password, alias, sha1, sha256 };
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');

    return {
      keystoreBase64: fs.readFileSync(jksPath).toString('base64'),
      password,
      alias,
      sha1,
      sha256,
    };
  } finally {
    if (fs.existsSync(keyPem)) fs.unlinkSync(keyPem);
    if (fs.existsSync(certPem)) fs.unlinkSync(certPem);
  }
}
