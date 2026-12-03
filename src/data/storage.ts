/**
 * Browser storage health: how much is used, whether the browser has promised
 * not to evict it, and a gentle warning when space runs low.
 */

export interface StorageInfo {
  used: number;
  quota: number;
  persisted: boolean;
}

export async function storageInfo(): Promise<StorageInfo> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const [est, persisted] = await Promise.all([s?.estimate?.().catch(() => undefined), s?.persisted?.().catch(() => false)]);
  return { used: est?.usage ?? 0, quota: est?.quota ?? 0, persisted: !!persisted };
}

/** Fraction of quota used, or 0 when the browser does not say. */
export function usageRatio(i: StorageInfo): number {
  return i.quota > 0 ? i.used / i.quota : 0;
}

export const LOW_SPACE_RATIO = 0.85;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

let warned = false;

/** Check once in a while; returns a message the first time space runs low. */
export async function checkSpace(): Promise<string | null> {
  if (warned) return null;
  const info = await storageInfo();
  if (usageRatio(info) < LOW_SPACE_RATIO) return null;
  warned = true;
  return `Sanctum is using ${formatBytes(info.used)} of ${formatBytes(info.quota)} on this device. A backup would be wise.`;
}

export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
