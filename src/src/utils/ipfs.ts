function randomIntInclusive(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomBase58(length: number): string {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const out: string[] = [];

  const randomBytes = new Uint8Array(length);
  crypto.getRandomValues(randomBytes);
  for (let i = 0; i < length; i++) {
    out.push(alphabet[randomBytes[i] % alphabet.length]);
  }
  return out.join('');
}

export function generateRandomCidV0(): string {
  return `Qm${randomBase58(44)}`;
}

export async function pseudoUploadToIpfs(_file: File, options?: { minDelayMs?: number; maxDelayMs?: number }): Promise<string> {
  const minDelayMs = options?.minDelayMs ?? 700;
  const maxDelayMs = options?.maxDelayMs ?? 1500;
  const delayMs = randomIntInclusive(minDelayMs, maxDelayMs);
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return generateRandomCidV0();
}

