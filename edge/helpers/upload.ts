import { ApiError, invalidInput } from "./http.ts";

type Page = { pageNumber: number; text: string };
type DocumentBase = { documentId: string; filename: string };
export type Upload = DocumentBase & (
  | { kind: "pdf"; pages: Page[] }
  | { kind: "markdown" | "text"; content: string }
);

export type Chunk = {
  chunk_index: number;
  page_number: number | null;
  content: string;
};

function isText(value: unknown): value is string {
  return typeof value === "string" && value.isWellFormed() && !value.includes("\0");
}

function isPage(page: unknown): page is Page {
  if (!page || typeof page !== "object") return false;
  const item = page as Record<string, unknown>;
  return typeof item.pageNumber === "number" &&
    Number.isInteger(item.pageNumber) && item.pageNumber > 0 && isText(item.text);
}

export function parseUpload(body: Record<string, unknown>): Upload {
  const { documentId, filename, kind, pages, content } = body;
  if (typeof documentId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentId)) {
    throw invalidInput("documentId must be a UUID.");
  }
  if (!isText(filename) || !filename.trim() || filename.length > 255) {
    throw invalidInput("Send a filename with 1 to 255 characters.");
  }

  const base = { documentId: documentId.toLowerCase(), filename };
  if (kind === "pdf") {
    if (content !== undefined || !Array.isArray(pages) || !pages.length || !pages.every(isPage)) {
      throw invalidInput("Send numbered PDF pages with text, including empty pages.");
    }
    const ordered = pages.map(({ pageNumber, text }) => ({ pageNumber, text }))
      .sort((a, b) => a.pageNumber - b.pageNumber);
    if (ordered.some((page, index) => page.pageNumber !== index + 1)) {
      throw invalidInput("Provide each physical PDF page once, numbered consecutively from 1.");
    }
    return { ...base, kind, pages: ordered };
  }
  if ((kind === "markdown" || kind === "text") && isText(content) && pages === undefined) {
    return { ...base, kind, content };
  }
  throw invalidInput("Send kind pdf, markdown, or text with its matching document content.");
}

const CHUNK_SIZE = 1600;
const OVERLAP = 200;
const MAX_CHUNKS = 192;

export function chunkUpload(upload: Upload): Chunk[] {
  const pages = upload.kind === "pdf"
    ? upload.pages
    : [{ pageNumber: null, text: upload.content }];
  const chunks: Chunk[] = [];
  for (const { pageNumber, text } of pages) {
    const characters = Array.from(text.trim());
    let start = 0;
    while (start < characters.length) {
      let end = Math.min(characters.length, start + CHUNK_SIZE);
      if (end < characters.length) {
        const minimum = start + CHUNK_SIZE - OVERLAP;
        while (end > minimum && !/\s/u.test(characters[end])) end--;
        if (end === minimum) end = start + CHUNK_SIZE;
      }
      const content = characters.slice(start, end).join("").trim();
      if (content) {
        chunks.push({ chunk_index: chunks.length, page_number: pageNumber, content });
        if (chunks.length > MAX_CHUNKS) {
          throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Split the document into smaller uploads.");
        }
      }
      if (end === characters.length) break;
      start = end - OVERLAP;
    }
  }
  if (!chunks.length) {
    throw new ApiError(422, "NO_EXTRACTABLE_TEXT", "This document has no extractable text.");
  }
  return chunks;
}

