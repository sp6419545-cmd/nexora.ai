export function extractFirestoreErrorCodeAndMessage(error: unknown): {
  code: string;
  message: string;
} {
  if (!error || typeof error !== 'object') {
    return { code: '', message: String(error ?? '').toLowerCase() };
  }
  const rec = error as Record<string, unknown>;
  const code = typeof rec.code === 'string' ? rec.code.toLowerCase() : '';
  const message =
    typeof rec.message === 'string'
      ? rec.message.toLowerCase()
      : String(error).toLowerCase();
  return { code, message };
}

export function isPermissionFirestoreError(error: unknown): boolean {
  const { code, message } = extractFirestoreErrorCodeAndMessage(error);
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    message.includes('missing or insufficient permissions') ||
    message.includes('permission-denied') ||
    message.includes('permission_denied')
  );
}

export function isTransientTargetCollisionError(error: unknown): boolean {
  const { code, message } = extractFirestoreErrorCodeAndMessage(error);
  return (
    code === 'already-exists' ||
    message.includes('target id already exists') ||
    message.includes('target already exists')
  );
}
