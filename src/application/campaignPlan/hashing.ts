import { sha256Hex } from '../../domain/identity/sha256';

/** Canonical JSON + SHA-256 helpers shared by the campaign plan layer. */

export function canonicalJsonOf(value: unknown): string {
  return JSON.stringify(sortDeep(value));
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      out[key] = sortDeep(record[key]);
    }
    return out;
  }
  return value;
}

export { sha256Hex as sha256HexOf };

/**
 * Repeated reads still parse fresh objects and compare the declared digest.
 * Reuse *only* the hash of an identical, immutable SQLite string. A new byte,
 * a renamed save or a changed embedded claim takes the ordinary hash path.
 * One small document per reader; no snapshots, grants or live objects.
 */
export function lastDocumentDigest() {
  let previous: { json: string; hash: string; raw: boolean } | undefined;
  return (json: string, parsedBody?: Record<string, unknown>) => {
    const raw = parsedBody !== undefined;
    if (previous && previous.raw === raw && json === previous.json) return previous.hash;
    const hash = sha256Hex(parsedBody ? canonicalJsonOf(parsedBody) : json);
    if (typeof json === 'string' && json.length <= 65536) previous = { json, hash, raw };
    return hash;
  };
}

/** Preflight receives parsed records, not SQLite bytes. Rebuild the entire
 * canonical key each time: previously observed objects may now be mutable. */
export function lastCanonicalDigest() {
  const digest = lastDocumentDigest();
  return (value: unknown) => digest(canonicalJsonOf(value));
}
