import type { ChunkRow } from "./database.ts";
import { providerUnavailable } from "./http.ts";

type Citation = Omit<ChunkRow, "content" | "chunkIndex"> & { excerpt: string };

export type QueryAnswer =
  | { status: "answered"; answer: string; clarification: null; citations: Citation[] }
  | { status: "needs_clarification"; answer: null; clarification: string; citations: [] }
  | { status: "insufficient_evidence"; answer: string; clarification: null; citations: [] };

export function abstain(
  answer = "The uploaded documents do not provide enough evidence to answer this question.",
): QueryAnswer {
  return { status: "insufficient_evidence", answer, clarification: null, citations: [] };
}

function nonblank(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength && !!value.trim();
}

export function validateAnswer(value: unknown, chunks: ChunkRow[]): QueryAnswer {
  if (!value || typeof value !== "object") throw providerUnavailable();
  const { status, answer, clarification, chunkIds } = value as Record<string, unknown>;
  if (!Array.isArray(chunkIds)) throw providerUnavailable();
  if (status === "needs_clarification" && answer === null &&
    nonblank(clarification, 400) && !chunkIds.length) {
    return { status, answer: null, clarification: clarification.trim(), citations: [] };
  }
  if (status === "insufficient_evidence" && clarification === null && !chunkIds.length) {
    return nonblank(answer, 400) ? abstain(answer.trim()) : abstain();
  }
  if (status !== "answered" || clarification !== null || !nonblank(answer, 4000)) {
    throw providerUnavailable();
  }

  const byId = new Map(chunks.map((chunk) => [chunk.chunkId, chunk]));
  const citedChunks = [...new Set(chunkIds)].map((id) => byId.get(id));
  if (!citedChunks.length || citedChunks.some((chunk) => chunk === undefined)) {
    return abstain();
  }
  const citations = citedChunks
    .filter((chunk): chunk is ChunkRow => chunk !== undefined)
    .map(({ chunkId, documentId, filename, content, pageNumber }) => ({
      chunkId, documentId, filename, excerpt: content, pageNumber,
    }));
  return { status, answer: answer.trim(), clarification: null, citations };
}

