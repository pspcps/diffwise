export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  description?: string;
}

export type BodyType = 'none' | 'json' | 'graphql' | 'form-data' | 'x-www-form-urlencoded' | 'raw';

export interface ApiRequestItem {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  bodyType: BodyType;
  bodyContent: string;
  authType: 'none' | 'bearer' | 'basic' | 'apikey';
  authBearerToken?: string;
  authBasicUser?: string;
  authBasicPass?: string;
  authApiKeyName?: string;
  authApiKeyValue?: string;
  authApiKeyLocation?: 'header' | 'query';
  useCorsProxy?: boolean;
  graphqlQuery?: string;
  graphqlVariables?: string;
  graphqlOperationName?: string;
}

export interface ApiCollection {
  id: string;
  name: string;
  requests: ApiRequestItem[];
}

const VALID_METHODS = new Set<HttpMethod>([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);

let idCounter = 0;

export function nextRequestId(prefix = 'id'): string {
  idCounter += 1;
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

/**
 * POSIX-safe single-quote escaping for shell commands.
 * Prevents single-quote breakouts and command injection when users copy cURL commands.
 */
export function shellQuote(value: string): string {
  const cleaned = String(value).replace(/\0/g, '');
  return `'${cleaned.replace(/'/g, "'\\''")}'`;
}

/**
 * Validates that a user-supplied URL uses strictly http: or https:.
 */
export function validateHttpUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a valid http:// or https:// URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format. Include http:// or https://.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: `Blocked unsupported URL scheme "${parsed.protocol}". Only http:// and https:// URLs are allowed.`,
    };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Removes CR, LF, NUL characters from header names/values to prevent header injection.
 */
export function sanitizeHeaderName(name: string): string {
  return name.replace(/[\r\n\0:]+/g, '').trim();
}

export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\0]+/g, '');
}

/**
 * UTF-8 safe Base64 encoder for HTTP Basic Authentication credentials.
 */
export function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Merges enabled query parameters into an HTTP URL, preserving existing parameters and fragments.
 */
export function mergeUrlQueryParams(
  rawUrl: string,
  params: Array<{ key: string; value: string; enabled: boolean }>,
  extraParams: Array<{ key: string; value: string }> = []
): string {
  const trimmed = rawUrl.trim();
  const active = params
    .filter(p => p.enabled && p.key.trim().length > 0)
    .map(p => ({ key: p.key.trim(), value: p.value }));
  const allExtras = extraParams.filter(p => p.key.trim().length > 0);
  if (active.length === 0 && allExtras.length === 0) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const existingKeys = new Set(Array.from(parsed.searchParams.keys()));
    for (const p of active) {
      if (!existingKeys.has(p.key)) {
        parsed.searchParams.append(p.key, p.value);
      }
    }
    for (const p of allExtras) {
      parsed.searchParams.set(p.key.trim(), p.value);
    }
    return parsed.toString();
  } catch {
    const hashIdx = trimmed.indexOf('#');
    const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
    const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
    const qIdx = beforeHash.indexOf('?');
    const base = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
    const sp = new URLSearchParams(qIdx >= 0 ? beforeHash.slice(qIdx + 1) : '');
    const existingKeys = new Set(Array.from(sp.keys()));
    for (const p of active) {
      if (!existingKeys.has(p.key)) sp.append(p.key, p.value);
    }
    for (const p of allExtras) {
      sp.set(p.key.trim(), p.value);
    }
    const qs = sp.toString();
    return `${base}${qs ? `?${qs}` : ''}${hash}`;
  }
}

export function generateCurlCommand(req: ApiRequestItem): string {
  const safeMethod = VALID_METHODS.has(req.method) ? req.method : 'GET';
  const parts = ['curl', '-X', safeMethod];

  let hasContentType = false;
  req.headers
    .filter(h => h.enabled && sanitizeHeaderName(h.key))
    .forEach(h => {
      const name = sanitizeHeaderName(h.key);
      const value = sanitizeHeaderValue(h.value);
      if (name.toLowerCase() === 'content-type') hasContentType = true;
      parts.push('-H', shellQuote(`${name}: ${value}`));
    });

  // Auth
  if (req.authType === 'bearer' && req.authBearerToken?.trim()) {
    parts.push('-H', shellQuote(`Authorization: Bearer ${sanitizeHeaderValue(req.authBearerToken.trim())}`));
  } else if (req.authType === 'basic' && req.authBasicUser) {
    parts.push('-u', shellQuote(`${sanitizeHeaderValue(req.authBasicUser)}:${sanitizeHeaderValue(req.authBasicPass || '')}`));
  } else if (
    req.authType === 'apikey' &&
    req.authApiKeyName?.trim() &&
    req.authApiKeyValue &&
    (req.authApiKeyLocation ?? 'header') === 'header'
  ) {
    const keyName = sanitizeHeaderName(req.authApiKeyName);
    if (keyName) {
      parts.push('-H', shellQuote(`${keyName}: ${sanitizeHeaderValue(req.authApiKeyValue)}`));
    }
  }

  // Body
  if (req.bodyType === 'graphql' && req.graphqlQuery) {
    let varsObj: unknown = {};
    try {
      if (req.graphqlVariables?.trim()) varsObj = JSON.parse(req.graphqlVariables);
    } catch {
      varsObj = {};
    }
    const payload = {
      query: req.graphqlQuery,
      variables: varsObj,
      operationName: req.graphqlOperationName?.trim() || undefined,
    };
    if (!hasContentType) {
      parts.push('-H', shellQuote('Content-Type: application/json'));
    }
    parts.push('-d', shellQuote(JSON.stringify(payload)));
  } else if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(safeMethod) && req.bodyContent.trim()) {
    parts.push('-d', shellQuote(req.bodyContent));
  }

  // Target URL with query params & optional query API key
  const extraQuery =
    req.authType === 'apikey' &&
    req.authApiKeyName?.trim() &&
    req.authApiKeyValue &&
    req.authApiKeyLocation === 'query'
      ? [{ key: req.authApiKeyName.trim(), value: req.authApiKeyValue }]
      : [];
  const fullUrl = mergeUrlQueryParams(req.url, req.params, extraQuery);
  parts.push(shellQuote(fullUrl));

  return parts.join(' ');
}

export function parseCurlCommand(rawInput: string): Partial<ApiRequestItem> | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();

  // Normalize line continuations and bash ANSI quotes
  const normalized = trimmed
    .split('\n')
    .map(l => l.replace(/\\$/, '').trim())
    .join(' ')
    .replace(/\$'([\s\S]*?)'/g, "'$1'")
    .trim();
  const isCurl =
    normalized.toLowerCase().startsWith('curl') ||
    normalized.includes(' -H ') ||
    normalized.includes(' --header ');
  if (!isCurl) return null;

  let method: HttpMethod = 'GET';
  let url = '';
  const headers: KeyValuePair[] = [];
  const params: KeyValuePair[] = [];
  let bodyContent = '';
  let bodyType: BodyType = 'none';
  let authType: 'none' | 'bearer' | 'basic' | 'apikey' = 'none';
  let authBearerToken = '';
  let authBasicUser = '';
  let authBasicPass = '';

  // 1. HTTP Method
  const methodMatch = normalized.match(/(?:-X|--request)\s+['"]?([A-Za-z]+)['"]?/i);
  if (methodMatch) {
    const m = methodMatch[1].toUpperCase() as HttpMethod;
    if (VALID_METHODS.has(m)) {
      method = m;
    }
  }

  // 2. URL Extraction (http/https only)
  const urlMatch =
    normalized.match(/['"](https?:\/\/[^'"]+)['"]/i) ||
    normalized.match(/(?:^|\s)(https?:\/\/[^\s'"]+)/i);
  if (urlMatch) {
    url = urlMatch[1].trim();
  } else {
    const domainMatch = normalized.match(/(?:^|\s)['"]?([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s'"]*)?)['"]?/i);
    if (domainMatch && !domainMatch[1].toLowerCase().startsWith('curl')) {
      url = 'https://' + domainMatch[1].trim();
    }
  }

  if (url) {
    const check = validateHttpUrl(url);
    if (!check.ok) {
      url = '';
    }
  }

  // Parse Query Parameters from URL
  if (url.includes('?')) {
    try {
      const qPart = url.substring(url.indexOf('?') + 1).split('#')[0];
      const searchParams = new URLSearchParams(qPart);
      searchParams.forEach((val, k) => {
        params.push({
          id: nextRequestId('p'),
          key: k,
          value: val,
          enabled: true,
        });
      });
    } catch {
      // ignore malformed query string
    }
  }

  // 3. Headers
  const headerRegex = /(?:-H|--header)\s+(?:[']([^']*)[']|["]([^"]*)["]|(\S+))/gi;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headerRegex.exec(normalized)) !== null) {
    const rawHeader = hMatch[1] ?? hMatch[2] ?? hMatch[3] ?? '';
    const colonIdx = rawHeader.indexOf(':');
    if (colonIdx > 0) {
      const key = sanitizeHeaderName(rawHeader.substring(0, colonIdx));
      const value = sanitizeHeaderValue(rawHeader.substring(colonIdx + 1).trim());
      if (!key) continue;

      if (key.toLowerCase() === 'authorization') {
        if (value.toLowerCase().startsWith('bearer ')) {
          authType = 'bearer';
          authBearerToken = value.substring(7).trim();
        } else if (value.toLowerCase().startsWith('basic ')) {
          authType = 'basic';
          try {
            const decoded = atob(value.substring(6).trim());
            const splitIdx = decoded.indexOf(':');
            if (splitIdx >= 0) {
              authBasicUser = decoded.slice(0, splitIdx);
              authBasicPass = decoded.slice(splitIdx + 1);
            } else {
              authBasicUser = decoded;
              authBasicPass = '';
            }
          } catch {
            // ignore invalid base64
          }
        }
      }

      headers.push({
        id: nextRequestId('h'),
        key,
        value,
        enabled: true,
      });
    }
  }

  // 4. Basic Auth flag (-u / --user)
  const userMatch = normalized.match(/(?:-u|--user)\s+['"]?([^\x27":\s]+)(?::([^\x27"\s]*))?['"]?/i);
  if (userMatch) {
    authType = 'basic';
    authBasicUser = userMatch[1] || '';
    authBasicPass = userMatch[2] || '';
  }

  // 5. Body (-d, --data, --data-raw, --data-binary, --data-ascii, --json)
  const dataRegex =
    /(?:-d|--data|--data-raw|--data-binary|--data-ascii|--json)\s+(?:[']([\s\S]*?)[']|["]((?:\\.|[^"\\])*)["]|(\S+))/gi;
  let dMatch: RegExpExecArray | null;
  while ((dMatch = dataRegex.exec(normalized)) !== null) {
    const bodyStr = dMatch[1] ?? dMatch[2] ?? dMatch[3] ?? '';
    bodyContent = bodyStr;
    if (!methodMatch) {
      method = 'POST';
    }
  }

  if (bodyContent) {
    try {
      JSON.parse(bodyContent);
      bodyType = 'json';
    } catch {
      bodyType = 'raw';
    }
  }

  return {
    method,
    url: url || 'https://api.example.com',
    headers:
      headers.length > 0
        ? headers
        : [{ id: 'h-def', key: 'Accept', value: 'application/json', enabled: true }],
    params,
    bodyType,
    bodyContent,
    authType,
    authBearerToken,
    authBasicUser,
    authBasicPass,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidStoredRequest(value: unknown): value is ApiRequestItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.url === 'string' &&
    typeof value.method === 'string' &&
    VALID_METHODS.has(value.method as HttpMethod) &&
    Array.isArray(value.params) &&
    Array.isArray(value.headers)
  );
}

export function validateStoredCollections(raw: unknown): ApiCollection[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned: ApiCollection[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string' || !Array.isArray(item.requests)) {
      continue;
    }
    cleaned.push({
      id: item.id,
      name: item.name,
      requests: item.requests.filter(isValidStoredRequest),
    });
  }
  return cleaned.length > 0 ? cleaned : null;
}

export function validateStoredHistory(raw: unknown): ApiRequestItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidStoredRequest).slice(0, 30);
}
