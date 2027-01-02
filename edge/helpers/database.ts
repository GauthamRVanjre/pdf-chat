import { ApiError, invalidSession } from "./http.ts";

export type ChunkRow = {
  chunkId: string;
  documentId: string;
  filename: string;
  content: string;
  pageNumber: number | null;
  chunkIndex: number;
};

export async function rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const unavailable = () =>
    new ApiError(503, "DATABASE_UNAVAILABLE", "The session service is temporarily unavailable.");
  if (!url || !key) throw unavailable();
  try {
    const response = await fetch(`${url}/rest/v1/rpc/ask_pdf_${name}`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (error.code === "AP001") throw invalidSession();
      throw unavailable();
    }
    return await response.json() as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw unavailable();
  }
}

