import crypto from 'crypto';

const PREFIX = 'MRC';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LENGTH = 9;

export function generateTrackingNumber(): string {
  const bytes = crypto.randomBytes(LENGTH);
  let body = '';
  for (let i = 0; i < LENGTH; i++) {
    body += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `${PREFIX}${body}`;
}
