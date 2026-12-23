// Browser-compatible shim for node:zlib (gzipSync)
// Estimates compressed byte length for the client-side DB Storage Health modal.

export function gzipSync(input) {
  const bytes = input instanceof Uint8Array ? input : new TextEncoder().encode(String(input ?? ''));
  const approxLen = Math.max(20, Math.round(bytes.length * 0.28));
  return new Uint8Array(approxLen);
}

export default { gzipSync };
