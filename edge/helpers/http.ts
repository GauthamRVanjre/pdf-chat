export type Context = {
  stage<T>(name: string, work: () => T | Promise<T>): Promise<T>;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
    readonly providerError?: Record<string, string | number | undefined>,
  ) {
    super(message);
  }
}

export const invalidSession = () =>
  new ApiError(401, "INVALID_SESSION", "Start a new session and try again.");

export const invalidInput = (message: string) =>
  new ApiError(400, "INVALID_INPUT", message);

export const providerUnavailable = (providerError?: ApiError["providerError"]) =>
  new ApiError(503, "PROVIDER_UNAVAILABLE", "Gemini is temporarily unavailable. Try again.", {}, providerError);

export function serve(
  endpoint: string,
  handler: (req: Request, ctx: Context) => Promise<Response>,
) {
  return async (req: Request): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const started = performance.now();
    const headers: Record<string, string> = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info, x-session-token",
      "Access-Control-Expose-Headers": "Retry-After, X-Request-Id",
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
    };
    const log = (stage: string, began: number, status: number | string, providerError?: ApiError["providerError"]) =>
      console.log(JSON.stringify({
        requestId, endpoint, stage, status, durationMs: Math.round(performance.now() - began), providerError,
      }));
    const ctx: Context = {
      async stage(name, work) {
        const began = performance.now();
        try {
          const result = await work();
          log(name, began, "ok");
          return result;
        } catch (error) {
          if (error instanceof ApiError) log(name, began, error.code, error.providerError);
          else log(name, began, "failed");
          throw error;
        }
      },
    };

    let response: Response;
    try {
      if (req.method === "OPTIONS") {
        response = new Response(null, { status: 204 });
      } else if (req.method === "POST") {
        response = await handler(req, ctx);
      } else {
        throw new ApiError(405, "METHOD_NOT_ALLOWED", "Use POST for this endpoint.", {
          Allow: "POST, OPTIONS",
        });
      }
    } catch (error) {
      const apiError = error instanceof ApiError
        ? error
        : new ApiError(500, "INTERNAL_ERROR", "The request could not be completed.");
      response = Response.json({
        error: { code: apiError.code, message: apiError.message, requestId },
      }, { status: apiError.status, headers: apiError.headers });
    }
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    log("request", started, response.status);
    return response;
  };
}

export async function readJson(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const tooLarge = () => new ApiError(413, "PAYLOAD_TOO_LARGE", "The request is too large.");
  if (Number(req.headers.get("content-length")) > maxBytes) throw tooLarge();
  if (!req.body) throw invalidInput("Send a JSON object.");
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw invalidInput("Send a JSON object.");
    }
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw invalidInput("Send a valid UTF-8 JSON object.");
  } finally {
    reader.releaseLock();
  }
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function sessionHash(req: Request): Promise<string> {
  const token = req.headers.get("x-session-token");
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidSession();
  return sha256(token);
}

