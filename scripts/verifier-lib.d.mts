export const DEFAULT_ITERATIONS: number;
export const HASH_BYTES: number;
export const SALT_BYTES: number;

export interface VerifierFile {
  version: 1;
  id: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  hash: string;
}

export function createVerifier(
  id: string,
  password: string,
  opts?: { iterations?: number; salt?: Uint8Array },
): VerifierFile;
