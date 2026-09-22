const SECRET_KEY =
  /(?:^|[._-])(?:authorization|cookies?|password|secret|token|(?:access|refresh|workflow|id)[_-]?token|api.?key|auth.?json|prompt|messages|transcript|request.?body|response.?body)$/i;
const BEARER = /\bBearer\s+[\w.\-+/=]+/gi;
const CREDENTIAL =
  /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|workflowToken|password|secret|authorization)\s*[=:]\s*["']?)[^\s"',;}]+/gi;
const URL_QUERY = /(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g;
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g;

export function redactText(value: string): string {
  return value
    .replace(BEARER, "Bearer [redacted]")
    .replace(CREDENTIAL, "$1[redacted]")
    .replace(JWT, "[redacted]")
    .replace(URL_QUERY, "$1")
    .slice(0, 8000);
}

export function scrubTelemetry(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>()
): unknown {
  if (typeof value === "string") {
    return redactText(value);
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (depth > 12 || seen.has(value)) {
    return "[omitted]";
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value
      .slice(0, 100)
      .map((item) => scrubTelemetry(item, depth + 1, seen));
  }
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = SECRET_KEY.test(key)
      ? "[redacted]"
      : scrubTelemetry(item, depth + 1, seen);
  }
  return result;
}

/** Preserve the useful parts of SDK/API errors without serializing request options. */
export function describeError(error: unknown): string {
  const seen = new Set<unknown>();
  const chain: Record<string, unknown>[] = [];
  let current = error;
  while (current && chain.length < 5 && !seen.has(current)) {
    seen.add(current);
    if (typeof current !== "object") {
      chain.push({ message: redactText(String(current)) });
      break;
    }
    const fields: Record<string, unknown> = {};
    for (const key of [
      "name",
      "message",
      "stack",
      "code",
      "status",
      "statusCode",
      "requestId",
    ]) {
      if (key in current) {
        fields[key] = Reflect.get(current, key);
      }
    }
    if ("response" in current && current.response instanceof Response) {
      fields.status = current.response.status;
      fields.statusText = current.response.statusText;
      fields.endpoint = current.response.url;
      fields.requestId =
        current.response.headers.get("x-vercel-id") ??
        current.response.headers.get("x-request-id");
    }
    // Vercel Sandbox APIError keeps the actual reason in json.error.
    if ("json" in current) {
      const body: unknown = Reflect.get(current, "json");
      if (body && typeof body === "object" && "error" in body) {
        const detail = body.error;
        if (typeof detail === "string") {
          fields.apiError = detail;
        } else if (detail && typeof detail === "object") {
          for (const key of ["code", "message", "requestId"]) {
            if (key in detail) {
              fields[`api_${key}`] = Reflect.get(detail, key);
            }
          }
        }
      }
    }
    chain.push(fields);
    current = "cause" in current ? current.cause : undefined;
  }
  return JSON.stringify(scrubTelemetry(chain)).slice(0, 16_000);
}
