/** A failed API call. `code` is the server's `error` field, e.g. "not_feedback". */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** fetch + JSON. Returns the body on success, throws ApiError on any failure. */
export async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json' },
  }).catch(() => {
    throw new ApiError('network_error', 'Could not reach the server.');
  });

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      body?.error ?? 'http_error',
      body?.message ?? `Request failed with HTTP ${res.status}.`,
    );
  }
  return body as T;
}
