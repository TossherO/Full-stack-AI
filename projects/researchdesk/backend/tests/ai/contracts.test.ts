import { describe, it, expect } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import {
  aiTaskInput,
  aiModelOutput,
  internalRun,
  defaultConfig,
} from "../../src/ai/contracts/index.js";
import {
  chunkText,
  mockEmbedding,
  canonical,
  sha256,
} from "../../src/ai/reference/repository.js";
import {
  signedHeaders,
  PythonAiClient,
} from "../../src/ai/infrastructure/client.js";
import {
  aiQueueIdentity,
  aiMessage,
} from "../../src/ai/infrastructure/queue.js";
import { LearnerAiRepository } from "../../src/ai/learner/repository.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import SwaggerParser from "@apidevtools/swagger-parser";
import {
  aiTestScope,
  aiTestCheckpoint,
} from "../../src/ai/infrastructure/runtime.js";
import type { Pool } from "pg";
describe("AI strict contracts, shared safety and explicit learner", () => {
  const input = {
    operation: "answer",
    question: "研究什么？",
    sources: [{ documentId: randomUUID(), expectedVersion: 1 }],
    config: defaultConfig,
  };
  it("rejects client authority/real models/duplicate sources/coerced versions", () => {
    expect(aiTaskInput.parse(input)).toEqual(input);
    for (const bad of [
      { ...input, ownerId: randomUUID() },
      { ...input, threadId: "forged" },
      { ...input, config: { ...defaultConfig, model: "real" } },
      { ...input, sources: [input.sources[0], input.sources[0]] },
      { ...input, sources: [{ ...input.sources[0], expectedVersion: "1" }] },
    ])
      expect(aiTaskInput.safeParse(bad).success).toBe(false);
  });
  it("enforces code point rather than UTF-16 limits", () => {
    expect(
      aiTaskInput.safeParse({ ...input, question: "😀".repeat(1000) }).success,
    ).toBe(true);
    expect(
      aiTaskInput.safeParse({ ...input, question: "😀".repeat(1001) }).success,
    ).toBe(false);
  });
  it("rejects extra output, string boolean, overlong quote and invalid run", () => {
    const output = {
      operation: "answer",
      answer: "不足",
      insufficientEvidence: true,
      citations: [],
    };
    expect(aiModelOutput.parse(output)).toEqual(output);
    expect(
      aiModelOutput.safeParse({ ...output, insufficientEvidence: "false" })
        .success,
    ).toBe(false);
    expect(aiModelOutput.safeParse({ ...output, secret: "x" }).success).toBe(
      false,
    );
    expect(
      internalRun.safeParse({ runId: randomUUID(), status: "succeeded" })
        .success,
    ).toBe(false);
  });
  it("empty/whitespace answers reject even for insufficient evidence; UUID casing canonicalized", () => {
    expect(
      aiModelOutput.safeParse({
        operation: "answer",
        answer: " \r\n ",
        insufficientEvidence: true,
        citations: [],
      }).success,
    ).toBe(false);
    const upper = input.sources[0]!.documentId.toUpperCase();
    expect(
      aiTaskInput.parse({
        ...input,
        sources: [{ documentId: upper, expectedVersion: 1 }],
      }).sources[0]!.documentId,
    ).toBe(upper.toLowerCase());
  });
  it("Unicode chunks retain CRLF/emoji offsets and exact overlap", () => {
    const text = "甲😀\r\n".repeat(130),
      chars = Array.from(text),
      chunks = chunkText(text, 400);
    expect(chunks.length).toBe(2);
    expect(chunks[1]!.start).toBe(320);
    for (const ch of chunks)
      expect(chars.slice(ch.start, ch.end).join("")).toBe(ch.text);
    expect(chunkText("", 400)).toEqual([]);
  });
  it("mock embedding fixed dimension/normalization/zero and not semantic claims", () => {
    expect(mockEmbedding("")).toEqual(Array(32).fill(0));
    expect(mockEmbedding("单")).toEqual(Array(32).fill(0));
    expect(mockEmbedding("AI\r\n测试")).toEqual(mockEmbedding("ai 测试"));
    const v = mockEmbedding("研究资料评测");
    expect(v).toHaveLength(32);
    expect(v.reduce((s, x) => s + x * x, 0)).toBeCloseTo(1, 12);
  });
  it("canonical object order stable, array order and original Unicode preserved", () => {
    expect(canonical({ b: "😀", a: 1 })).toBe('{"a":1,"b":"😀"}');
    expect(sha256(canonical({ a: 1, b: 2 }))).toBe(
      sha256(canonical({ b: 2, a: 1 })),
    );
    expect(canonical(["b", "a"])).not.toBe(canonical(["a", "b"]));
  });
  it("HMAC binds raw body/method/path/time/nonce and mode", () => {
    const secret = "a".repeat(64),
      body = '{"x":"😀"}',
      timestamp = 1770000000000,
      nonce = randomUUID(),
      h = signedHeaders(
        secret,
        "test",
        "reference",
        "POST",
        "/internal/v1/runs/start",
        body,
        timestamp,
        nonce,
      );
    const expected = createHmac("sha256", secret)
      .update(
        `${timestamp}\n${nonce}\nPOST\n/internal/v1/runs/start\n${sha256(body)}`,
      )
      .digest("hex");
    expect(h["X-AI-Signature"]).toBe(expected);
    expect(h["X-AI-Implementation"]).toBe("reference");
    expect(
      signedHeaders(
        secret,
        "test",
        "reference",
        "GET",
        "/internal/v1/runs/start",
        "",
        timestamp,
        nonce,
      )["X-AI-Signature"],
    ).not.toBe(expected);
  });
  it("client and queue reject external URLs/credentials/malformed message", () => {
    expect(
      () =>
        new PythonAiClient(
          "https://example.org",
          "a".repeat(64),
          "test",
          "reference",
        ),
    ).toThrow();
    expect(
      () =>
        new PythonAiClient(
          "http://127.0.0.1:18001",
          "a".repeat(64),
          "test",
          "reference",
        ),
    ).toThrow();
    expect(aiQueueIdentity("test", "reference")).toEqual({
      name: "ai-tasks",
      prefix: "rd:test:queue:reference:ai",
    });
    expect(() =>
      aiQueueIdentity("dev", "reference", "test-ai-other"),
    ).toThrow();
    expect(
      aiMessage.safeParse({
        taskId: randomUUID(),
        generation: 1,
        content: "secret",
      }).success,
    ).toBe(false);
  });
  it("learner explicit TODO 501 never imports reference fallback", async () => {
    const repo = new LearnerAiRepository({} as Pool);
    await expect(
      repo.createTask("owner", input as any, "key-test"),
    ).rejects.toMatchObject({ status: 501, code: "AI_LEARNER_TODO" });
    await expect(repo.recover()).rejects.toMatchObject({ status: 501 });
  });
  it("both languages consume same Unicode/mockembedding/HMAC fixture", () => {
    const f = JSON.parse(
      readFileSync(
        new URL(
          "../../../ai-service/fixtures/protocol-v1.json",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    expect(Array.from(f.unicode.content)).toHaveLength(
      f.unicode.codePointLength,
    );
    expect(
      Array.from(f.unicode.content)
        .slice(f.unicode.start, f.unicode.end)
        .join(""),
    ).toBe(f.unicode.quote);
    expect(mockEmbedding(f.embedding.text)).toEqual(f.embedding.vector);
    const s = f.signature;
    expect(
      signedHeaders(
        s.secret,
        "test",
        "reference",
        s.method,
        s.path,
        s.body,
        Number(s.timestamp),
        s.nonce,
      )["X-AI-Signature"],
    ).toBe(s.expected);
  });
  it("AI OpenAPI artifact resolves strict public schemas and all7 paths", async () => {
    const api = await SwaggerParser.validate(
      fileURLToPath(new URL("../../openapi-ai.json", import.meta.url)),
    );
    expect(Object.keys(api.paths ?? {})).toHaveLength(7);
  });
  it("CLI test queue requires owner scope and cannot target dev", () => {
    const oldName = process.env.AI_TEST_QUEUE_NAME,
      oldOwner = process.env.AI_TEST_SCOPE_OWNER;
    try {
      delete process.env.AI_TEST_QUEUE_NAME;
      delete process.env.AI_TEST_SCOPE_OWNER;
      expect(aiTestScope("test")).toBeUndefined();
      process.env.AI_TEST_QUEUE_NAME = `test-ai-${randomUUID()}`;
      expect(() => aiTestScope("test")).toThrow();
      process.env.AI_TEST_SCOPE_OWNER = randomUUID();
      expect(aiTestScope("test")).toBe(process.env.AI_TEST_SCOPE_OWNER);
      expect(() => aiTestScope("dev")).toThrow();
      process.env.AI_TEST_SCOPE_OWNER = "forged";
      expect(() => aiTestScope("test")).toThrow();
    } finally {
      if (oldName === undefined) delete process.env.AI_TEST_QUEUE_NAME;
      else process.env.AI_TEST_QUEUE_NAME = oldName;
      if (oldOwner === undefined) delete process.env.AI_TEST_SCOPE_OWNER;
      else process.env.AI_TEST_SCOPE_OWNER = oldOwner;
    }
  });
  it("CLI kill-window barrier is test-only and requires exact scope plus three allowed stages", () => {
    const old = {
      name: process.env.AI_TEST_QUEUE_NAME,
      owner: process.env.AI_TEST_SCOPE_OWNER,
      checkpoint: process.env.AI_TEST_CHECKPOINT,
    };
    try {
      delete process.env.AI_TEST_QUEUE_NAME;
      delete process.env.AI_TEST_SCOPE_OWNER;
      process.env.AI_TEST_CHECKPOINT = "claimed";
      expect(() => aiTestCheckpoint("test")).toThrow();
      process.env.AI_TEST_QUEUE_NAME = `test-ai-${randomUUID()}`;
      process.env.AI_TEST_SCOPE_OWNER = randomUUID();
      for (const stage of ["claimed", "phase-approval", "before-result"]) {
        process.env.AI_TEST_CHECKPOINT = stage;
        expect(aiTestCheckpoint("test")).toBe(stage);
        expect(() => aiTestCheckpoint("dev")).toThrow();
      }
      process.env.AI_TEST_CHECKPOINT = "arbitrary";
      expect(() => aiTestCheckpoint("test")).toThrow();
    } finally {
      for (const [field, value] of [
        ["AI_TEST_QUEUE_NAME", old.name],
        ["AI_TEST_SCOPE_OWNER", old.owner],
        ["AI_TEST_CHECKPOINT", old.checkpoint],
      ] as const) {
        if (value === undefined) delete process.env[field];
        else process.env[field] = value;
      }
    }
  });
});
