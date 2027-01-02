import { abstain, validateAnswer } from "./answer.ts";
import { type ChunkRow, rpc } from "./database.ts";
import { embedDocuments, embedQuestion, generateAnswer } from "./gemini.ts";
import {
  ApiError,
  type Context,
  invalidInput,
  invalidSession,
  newSessionToken,
  readJson,
  sessionHash,
  sha256,
} from "./http.ts";
import { chunkUpload, parseUpload } from "./upload.ts";

type UploadResult =
  | { status: "new" | "invalid_session" | "conflict" }
  | { status: "stored"; chunkCount: number };

type UploadPermit = UploadResult | { status: "rate_limited"; retryAfter: number };

function uploadResponse(result: UploadResult, documentId: string): Response | undefined {
  if (result.status === "invalid_session") throw invalidSession();
  if (result.status === "conflict") {
    throw new ApiError(409, "DOCUMENT_CONFLICT", "This document ID already has different content.");
  }
  if (result.status === "stored") return Response.json({ documentId, chunkCount: result.chunkCount });
}

export async function startSession(_req: Request, ctx: Context): Promise<Response> {
  const sessionToken = newSessionToken();
  const p_token_hash = await sha256(sessionToken);
  const expiresAt = await ctx.stage("create_session", () => rpc<string>("start", { p_token_hash }));
  return Response.json({ sessionToken, expiresAt }, { status: 201 });
}

export async function ingest(req: Request, ctx: Context): Promise<Response> {
  const p_token_hash = await sessionHash(req);
  const upload = await ctx.stage("validate_upload", async () =>
    parseUpload(await readJson(req, 384 * 1024))
  );
  const identity = {
    p_token_hash,
    p_document_id: upload.documentId,
    p_payload_hash: await sha256(JSON.stringify(upload)),
  };
  const chunks = chunkUpload(upload);
  const permit = await ctx.stage("take_upload", () => rpc<UploadPermit>("take_upload", identity));
  if (permit.status === "rate_limited") {
    throw new ApiError(429, "UPLOAD_RATE_LIMITED", "You can upload 2 documents per minute. Wait to retry this upload.", {
      "Retry-After": String(permit.retryAfter),
    });
  }
  const replay = uploadResponse(permit, upload.documentId);
  if (replay) return replay;

  const embeddings = await ctx.stage("embed_document", () =>
    embedDocuments(upload.filename, chunks.map((chunk) => chunk.content))
  );
  const committed = await ctx.stage("commit_upload", () =>
    rpc<UploadResult>("commit_upload", {
      ...identity,
      p_filename: upload.filename,
      p_kind: upload.kind,
      p_page_count: upload.kind === "pdf" ? upload.pages.length : null,
      p_chunks: chunks.map((chunk, index) => ({ ...chunk, embedding: embeddings[index] })),
    })
  );
  const response = uploadResponse(committed, upload.documentId);
  if (!response) throw new Error("Unexpected commit result");
  return response;
}

type QuestionPermit =
  | { status: "invalid_session" }
  | { status: "rate_limited"; retryAfter: number }
  | { status: "allowed"; hasDocuments: boolean };

type SearchResult = { status: "invalid_session" } | { status: "found"; chunks: ChunkRow[] };

export async function query(req: Request, ctx: Context): Promise<Response> {
  const p_token_hash = await sessionHash(req);
  const { question } = await ctx.stage("validate_question", () => readJson(req, 12 * 1024));
  if (typeof question !== "string" || !question.trim() || question.length > 2000 ||
    !question.isWellFormed() || question.includes("\0")) {
    throw invalidInput("Send a question with 1 to 2,000 characters.");
  }

  const permit = await ctx.stage("take_question", () =>
    rpc<QuestionPermit>("take_question", { p_token_hash })
  );
  if (permit.status === "invalid_session") throw invalidSession();
  if (permit.status === "rate_limited") {
    throw new ApiError(429, "RATE_LIMITED", "Wait before asking another question.", {
      "Retry-After": String(permit.retryAfter),
    });
  }
  if (!permit.hasDocuments) {
    return Response.json(abstain("Upload a document before asking a question about it."));
  }

  const p_embedding = await ctx.stage("embed_question", () => embedQuestion(question.trim()));
  const result = await ctx.stage("retrieve", () =>
    rpc<SearchResult>("search", { p_token_hash, p_embedding })
  );
  if (result.status === "invalid_session") throw invalidSession();
  if (!result.chunks.length) return Response.json(abstain());

  const modelAnswer = await ctx.stage("generate_answer", () =>
    generateAnswer(question.trim(), result.chunks)
  );
  const answer = await ctx.stage("validate_citations", () =>
    validateAnswer(modelAnswer, result.chunks)
  );
  const active = await ctx.stage("check_expiry", () => rpc<boolean>("active", { p_token_hash }));
  if (!active) throw invalidSession();
  return Response.json(answer);
}

