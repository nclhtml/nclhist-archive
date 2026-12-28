"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createGrokFetch, extractJsonObject } = require("./grok-client.cjs");

test("extracts the JSON object when prose precedes and/or follows it", () => {
  const json = "{\"warnings\":[\"a } brace and \\\"quote\\\" inside\"],\"n\":{\"x\":1}}";
  assert.equal(extractJsonObject(json), json);
  assert.equal(extractJsonObject(`I will inspect every page.${json}`), json);
  assert.equal(extractJsonObject(`${json}\n\nLet me know if you need anything else.`), json);
  assert.equal(extractJsonObject(`Note {not json}. ${json} Done {really}.`), json);
  assert.equal(extractJsonObject("no json here"), "no json here");
});

function reply(status, payload) {
  return { ok: status < 300, status, headers: new Map(), text: async () => JSON.stringify(payload) };
}

test("uploads PDFs, calls the Responses API, maps the reply, and deletes uploads", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/files")) return reply(200, { id: `file-${calls.length}` });
    if (url.endsWith("/responses")) {
      return reply(200, {
        status: "incomplete",
        incomplete_details: { reason: "max_output_tokens" },
        output: [
          { type: "message", content: [{ type: "output_text", text: "I will inspect every page." }] },
          { type: "file_search_call" },
          { type: "message", content: [{ type: "output_text", text: "{\"a\":" }, { type: "output_text", text: "1}" }] },
        ],
      });
    }
    return reply(200, {});
  };

  const grokFetch = createGrokFetch("KEY", { fetchImpl, base: "https://x", countPages: async () => 999, maxImagePages: 80 });
  const pdf = `data:application/pdf;base64,${Buffer.from("%PDF").toString("base64")}`;
  const response = await grokFetch("ignored", {
    body: JSON.stringify({
      model: "grok-test",
      max_tokens: 99,
      messages: [{ role: "user", content: [
        { type: "text", text: "Prompt" },
        { type: "file", file: { filename: "a.pdf", file_data: pdf } },
      ] }],
    }),
  });

  const upload = calls[0].options.body;
  assert.deepEqual([...upload.keys()], ["expires_after", "purpose", "file"]);
  assert.equal(upload.get("file").name, "a.pdf");
  assert.equal(Buffer.from(await upload.get("file").arrayBuffer()).toString(), "%PDF");

  const sent = JSON.parse(calls[1].options.body);
  assert.equal(calls[1].url, "https://x/responses");
  assert.equal(sent.max_output_tokens, 99);
  assert.deepEqual(sent.input[0].content, [
    { type: "input_text", text: "Prompt" },
    { type: "input_file", file_id: "file-1" },
  ]);

  assert.deepEqual(calls[2], { url: "https://x/files/file-1", options: { method: "DELETE", headers: { Authorization: "Bearer KEY" } } });
  const choice = (await response.json()).choices[0];
  assert.equal(choice.message.content, "{\"a\":1}");
  assert.equal(choice.finish_reason, "length");
});

test("returns a failed upload response without calling the model", async () => {
  const urls = [];
  const grokFetch = createGrokFetch("KEY", {
    base: "https://x",
    countPages: async () => 999,
    fetchImpl: async (url) => {
      urls.push(url);
      return reply(413, { error: { message: "too big" } });
    },
  });
  const response = await grokFetch("ignored", {
    body: JSON.stringify({ messages: [{ content: [
      { type: "file", file: { filename: "a.pdf", file_data: "data:application/pdf;base64,AA==" } },
    ] }] }),
  });
  assert.equal(response.status, 413);
  assert.equal((await response.json()).error.message, "too big");
  assert.deepEqual(urls, ["https://x/files"]);
});

test("small PDFs are sent as rendered page images with text, without file uploads", async () => {
  const { PDFDocument, StandardFonts } = require("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const label of ["Source E", "Source F"]) {
    doc.addPage([400, 300]).drawText(label, { x: 50, y: 150, size: 24, font });
  }
  const pdf = `data:application/pdf;base64,${Buffer.from(await doc.save()).toString("base64")}`;

  const calls = [];
  const grokFetch = createGrokFetch("KEY", {
    base: "https://x",
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return reply(200, { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "{}" }] }] });
    },
  });
  await grokFetch("ignored", {
    body: JSON.stringify({ model: "m", messages: [{ content: [
      { type: "text", text: "Prompt" },
      { type: "file", file: { filename: "generator.pdf", file_data: pdf } },
    ] }] }),
  });

  assert.deepEqual(calls.map((call) => call.url), ["https://x/responses"]);
  const content = JSON.parse(calls[0].options.body).input[0].content;
  assert.deepEqual(content.map((part) => part.type),
    ["input_text", "input_text", "input_image", "input_text", "input_image", "input_text"]);
  assert.match(content[1].text, /"generator\.pdf", PDF page 1 of 2[\s\S]*Source E/);
  assert.match(content[3].text, /PDF page 2 of 2[\s\S]*Source F/);
  assert.match(content[2].image_url, /^data:image\/jpeg;base64,\/9j\//);
});
