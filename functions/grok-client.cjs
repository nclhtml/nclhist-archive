"use strict";

// Translates the app's OpenAI-style chat-completions request (text plus
// inline base64 PDFs) into Grok's Responses API, and returns a
// chat-completions-shaped result so callers can keep their response handling.
//
// PDFs are sent as rendered page images plus each page's text layer. This is a
// single non-agentic pass in which Grok sees every page. Attaching PDFs as
// files instead triggers Grok's agentic attachment_search: slow, text-only
// retrieval with interim narration. That is used only for very large bundles.

const path = require("node:path");

const GROK_API_BASE = "https://api.x.ai/v1";
const FILE_TTL_SECONDS = 3600;
const MAX_IMAGE_PAGES = 80;
const RENDER_LONG_EDGE = 1800;
const JPEG_QUALITY = 80;

let pdfjsPromise;

async function openPdf(bytes) {
  if (!pdfjsPromise) pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfjs = await pdfjsPromise;
  const folder = path.dirname(require.resolve("pdfjs-dist/package.json"));
  return pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: false,
    cMapPacked: true,
    cMapUrl: path.join(folder, "cmaps") + path.sep,
    standardFontDataUrl: path.join(folder, "standard_fonts") + path.sep,
    verbosity: 0,
  }).promise;
}

async function pdfPageCount(bytes) {
  const pdf = await openPdf(bytes);
  try {
    return pdf.numPages;
  } finally {
    await pdf.destroy();
  }
}

async function renderPdfPages(bytes) {
  const pdf = await openPdf(bytes);
  const pages = [];
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: RENDER_LONG_EDGE / Math.max(base.width, base.height),
      });
      const { canvas, context } = pdf.canvasFactory.create(
        Math.ceil(viewport.width), Math.ceil(viewport.height)
      );
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      const jpeg = await canvas.encode("jpeg", JPEG_QUALITY);
      const text = (await page.getTextContent()).items
        .map((item) => (item.str || "") + (item.hasEOL ? "\n" : ""))
        .join("")
        .trim();
      pages.push({ number, jpeg, text });
      pdf.canvasFactory.destroy({ canvas, context });
      page.cleanup();
    }
    return pages;
  } finally {
    await pdf.destroy();
  }
}

function jsonResult(status, headers, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  };
}

async function readLimited(response, size) {
  const raw = await response.text();
  if (size && Buffer.byteLength(raw) > size) {
    const error = new Error("Grok response exceeded the size limit.");
    error.name = "FetchError";
    throw error;
  }
  return raw;
}

function bufferedResponse(response, raw) {
  return {
    ok: response.ok,
    status: response.status,
    headers: response.headers,
    json: async () => JSON.parse(raw),
    text: async () => raw,
  };
}

function decodeDataUrl(value) {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(String(value || ""));
  if (!match) throw new Error("Unsupported attachment encoding.");
  return { mime: match[1], bytes: Buffer.from(match[2], "base64") };
}

function toChatCompletion(data) {
  // Agentic responses contain interim narration messages; only the last
  // message item is the final answer.
  const messages = (Array.isArray(data?.output) ? data.output : [])
    .filter((item) => item?.type === "message");
  const last = messages[messages.length - 1];
  const text = (Array.isArray(last?.content) ? last.content : [])
    .filter((part) => part?.type === "output_text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("");

  let finishReason = "stop";
  if (data?.status === "incomplete") {
    const reason = data?.incomplete_details?.reason || "incomplete";
    finishReason = reason === "max_output_tokens" ? "length" : reason;
  } else if (data?.status && data.status !== "completed") {
    finishReason = data.status;
  }

  return {
    id: data?.id,
    model: data?.model,
    choices: [{
      index: 0,
      finish_reason: finishReason,
      message: { role: "assistant", content: text },
    }],
  };
}

/**
 * fetch-compatible function: call it like
 * `grokFetch(anyUrl, { body: JSON.stringify(chatCompletionsBody), signal, size })`.
 * Returns a minimal Response-like object.
 */
function createGrokFetch(apiKey, {
  fetchImpl = globalThis.fetch,
  base = GROK_API_BASE,
  renderPages = renderPdfPages,
  countPages = pdfPageCount,
  maxImagePages = MAX_IMAGE_PAGES,
} = {}) {
  const auth = { Authorization: `Bearer ${apiKey}` };

  return async function grokFetch(_url, options = {}) {
    const { signal, size } = options;
    const body = JSON.parse(options.body);
    const parts = body?.messages?.[0]?.content;
    if (!Array.isArray(parts)) throw new Error("Grok adapter expects one user message with content parts.");

    const pdfs = [];
    for (const part of parts) {
      if (part?.type === "file") {
        pdfs.push({ ...decodeDataUrl(part.file?.file_data), filename: part.file?.filename || "document.pdf" });
      } else if (part?.type !== "text") {
        throw new Error(`Unsupported content part: ${part?.type}`);
      }
    }
    let totalPages = 0;
    for (const pdf of pdfs) totalPages += await countPages(pdf.bytes);
    const asImages = totalPages <= maxImagePages;

    const uploaded = [];
    try {
      const content = [];
      let pdfIndex = 0;
      for (const part of parts) {
        if (part.type === "text") {
          content.push({ type: "input_text", text: part.text });
          continue;
        }
        const { mime, bytes, filename } = pdfs[pdfIndex++];

        if (asImages) {
          const pages = await renderPages(bytes);
          for (const page of pages) {
            content.push({
              type: "input_text",
              text: `=== Attachment "${filename}", PDF page ${page.number} of ${pages.length}. ` +
                "The image below is the full page; extracted text layer (may be empty for scans, " +
                "and omits pictures, so check the image):\n" + (page.text || "[no text layer]"),
            });
            content.push({
              type: "input_image",
              image_url: `data:image/jpeg;base64,${page.jpeg.toString("base64")}`,
              detail: "high",
            });
          }
          content.push({ type: "input_text", text: `=== End of attachment "${filename}".` });
          continue;
        }

        const form = new FormData();
        // expires_after must precede the file field.
        form.append("expires_after", String(FILE_TTL_SECONDS));
        form.append("purpose", "assistants");
        form.append("file", new Blob([bytes], { type: mime }), filename);

        const upload = await fetchImpl(`${base}/files`, {
          method: "POST", headers: auth, body: form, signal,
        });
        const uploadRaw = await readLimited(upload, size);
        if (!upload.ok) return bufferedResponse(upload, uploadRaw);

        const fileId = JSON.parse(uploadRaw)?.id;
        if (typeof fileId !== "string" || !fileId) {
          return jsonResult(502, upload.headers, { error: { message: "Grok file upload returned no file ID." } });
        }
        uploaded.push(fileId);
        content.push({ type: "input_file", file_id: fileId });
      }

      const response = await fetchImpl(`${base}/responses`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: body.model,
          input: [{ role: "user", content }],
          max_output_tokens: body.max_tokens,
          stream: false,
        }),
        signal,
      });
      const raw = await readLimited(response, size);
      if (!response.ok) return bufferedResponse(response, raw);

      return jsonResult(response.status, response.headers, toChatCompletion(JSON.parse(raw)));
    } finally {
      // Files also expire via TTL if deletion fails or the request is aborted.
      await Promise.allSettled(uploaded.map((id) =>
        fetchImpl(`${base}/files/${encodeURIComponent(id)}`, { method: "DELETE", headers: auth })
      ));
    }
  };
}

// Returns the first complete, parseable top-level JSON object found in text,
// ignoring any prose before or after it. Returns the input unchanged if none.
function extractJsonObject(text) {
  const source = String(text);
  for (let start = source.indexOf("{"); start >= 0; start = source.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < source.length; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === "\"") inString = false;
      } else if (ch === "\"") {
        inString = true;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}" && --depth === 0) {
        const candidate = source.slice(start, i + 1);
        try {
          JSON.parse(candidate);
          return candidate;
        } catch {
          break;
        }
      }
    }
  }
  return source;
}

module.exports = { createGrokFetch, toChatCompletion, renderPdfPages, extractJsonObject, GROK_API_BASE };
