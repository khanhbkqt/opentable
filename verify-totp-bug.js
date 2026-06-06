const crypto = require('crypto');

// 1. Decoder from ssh.ts
function decodeBase32Ssh(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = secret.replace(/[\s=]+/g, '').toUpperCase();
  const length = Math.floor((cleaned.length * 5) / 8);
  const buffer = Buffer.alloc(length);
  let bits = 0;
  let value = 0;
  let index = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const val = alphabet.indexOf(cleaned[i]);
    if (val === -1) continue;
    value = (value << 5) | val;
    bits += 5;
    if (bits >= 8) {
      buffer[index++] = (value >> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return buffer;
}

// 2. Decoder from index.ts
function decodeBase32Index(secret) {
  const cleanSecret = secret.replace(/\s+/g, '').toUpperCase();
  const base32chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (let i = 0; i < cleanSecret.length; i++) {
    const val = base32chars.indexOf(cleanSecret[i]);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }

  const buffer = Buffer.alloc(Math.floor(bits.length / 8));
  for (let i = 0; i < buffer.length; i++) {
    buffer[i] = parseInt(bits.substring(i * 8, (i + 1) * 8), 2);
  }
  return buffer;
}

const secretWithPadding = 'JBSWY3DPEHPK3PXP======'; // standard base32 for "Hello!!!"

const bufSsh = decodeBase32Ssh(secretWithPadding);
const bufIndex = decodeBase32Index(secretWithPadding);

console.log("Secret:", secretWithPadding);
console.log("ssh.ts decode result (hex):", bufSsh.toString('hex'), "Length:", bufSsh.length);
console.log("index.ts decode result (hex):", bufIndex.toString('hex'), "Length:", bufIndex.length);

const match = bufSsh.equals(bufIndex);
console.log("Buffers match?", match ? "YES" : "NO");

if (!match) {
  console.log("BUG CONFIRMED: ssh.ts decodeBase32 produces an incorrect buffer with trailing zero bytes due to padding length mismatch.");
}
