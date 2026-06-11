export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public url?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/**
 * Browsers refuse cross-origin calls when the server omits CORS headers or
 * presents an untrusted certificate, and report both as an opaque
 * "Failed to fetch". Translate that into actionable guidance.
 */
function networkErrorMessage(url: string): string {
  const host = (() => {
    try {
      return new URL(url).host
    } catch {
      return url
    }
  })()
  return (
    `Could not reach ${host}. The browser blocked the request before it left — ` +
    `usually a CORS or TLS certificate issue. Make sure the server's CORS whitelist ` +
    `includes this app's origin and that its certificate is trusted by this browser ` +
    `(open https://${host} in a tab and accept the certificate), then retry.`
  )
}

export async function httpJson<T>(
  url: string,
  init: RequestInit & { token?: string; tokenScheme?: 'Bearer' | 'token' } = {},
): Promise<T> {
  const { token, tokenScheme = 'Bearer', headers, ...rest } = init
  let res: Response
  try {
    res = await fetch(url, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `${tokenScheme} ${token}` } : {}),
        ...headers,
      },
    })
  } catch {
    throw new ApiError(networkErrorMessage(url), undefined, url)
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      const limit = res.headers.get('x-ratelimit-remaining')
      if (limit === '0') {
        const reset = res.headers.get('x-ratelimit-reset')
        const at = reset ? new Date(Number(reset) * 1000).toLocaleTimeString() : 'later'
        throw new ApiError(`Rate limit exhausted — resets at ${at}.`, res.status, url)
      }
      throw new ApiError(
        `Authentication failed (${res.status}). Check the token in Settings.`,
        res.status,
        url,
      )
    }
    const body = await res.text().catch(() => '')
    throw new ApiError(
      `Request failed (${res.status} ${res.statusText})${body ? `: ${body.slice(0, 200)}` : ''}`,
      res.status,
      url,
    )
  }
  return (await res.json()) as T
}
