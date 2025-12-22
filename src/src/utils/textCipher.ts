function lcgNext(state: number): number {
  // ANSI C LCG: https://en.wikipedia.org/wiki/Linear_congruential_generator
  return (1103515245 * state + 12345) & 0x7fffffff;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encryptToBase64(plainText: string, sixDigitKey: number): string {
  const encoder = new TextEncoder();
  const plainBytes = encoder.encode(plainText);
  const out = new Uint8Array(plainBytes.length);

  let state = sixDigitKey >>> 0;
  for (let i = 0; i < plainBytes.length; i++) {
    state = lcgNext(state);
    out[i] = plainBytes[i] ^ (state & 0xff);
  }
  return toBase64(out);
}

export function decryptFromBase64(cipherTextBase64: string, sixDigitKey: number): string {
  const cipherBytes = fromBase64(cipherTextBase64);
  const out = new Uint8Array(cipherBytes.length);

  let state = sixDigitKey >>> 0;
  for (let i = 0; i < cipherBytes.length; i++) {
    state = lcgNext(state);
    out[i] = cipherBytes[i] ^ (state & 0xff);
  }

  const decoder = new TextDecoder();
  return decoder.decode(out);
}

export function generateSixDigitKey(): number {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return 100000 + (bytes[0] % 900000);
}

