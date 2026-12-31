import test from "node:test";
import assert from "node:assert/strict";
import {
  chunkDocument,
  retrieveChunks,
  extractStructuredInsights,
  generateQuizFromChunks,
  synthesizeGroundedAnswer,
} from "../src/rag.js";
import { SAMPLE_DOCUMENTS } from "../src/samples.js";
import { runEvalBenchmark } from "../src/eval.js";

test("chunkDocument creates overlapping sentence-aware chunks", () => {
  const doc = SAMPLE_DOCUMENTS[0];
  const chunks = chunkDocument(doc.content, { maxWords: 75, overlapSentences: 1 });
  assert.ok(chunks.length >= 3, "Expected at least 3 chunks");
  assert.equal(chunks[0].id, 1);
  assert.ok(chunks.every((c) => c.text.length > 20 && c.tokens.length > 3));
});

test("retrieveChunks ranks root-cause chunk highest for outage query", () => {
  const doc = SAMPLE_DOCUMENTS[0];
  const chunks = chunkDocument(doc.content, { maxWords: 85, overlapSentences: 1 });
  const top = retrieveChunks("What was the root cause of the webhook retry outage?", chunks, { topK: 3 });
  assert.ok(top.length === 3);
  assert.ok(top[0].score > 0, "Top chunk should have positive BM25 score");
  const combined = top.map((c) => c.text.toLowerCase()).join(" ");
  assert.ok(combined.includes("backoff") && combined.includes("connection pool"));
});

test("synthesizeGroundedAnswer attaches exact citations and refuses ungrounded queries", () => {
  const doc = SAMPLE_DOCUMENTS[0];
  const chunks = chunkDocument(doc.content, { maxWords: 85, overlapSentences: 1 });

  const good = synthesizeGroundedAnswer(
    "Who owns isolating webhook workers onto PgBouncer?",
    retrieveChunks("Who owns isolating webhook workers onto PgBouncer?", chunks, { topK: 3 })
  );
  assert.ok(good.citations.length >= 1, "Grounded answer must cite at least one chunk");
  assert.match(good.answer, /\[Chunk \d+\]/);
  assert.ok(good.answer.includes("Vikram Nair"));

  const ungrounded = synthesizeGroundedAnswer(
    "What is the boiling point of liquid nitrogen on Mars?",
    retrieveChunks("What is the boiling point of liquid nitrogen on Mars?", chunks, { topK: 3 })
  );
  assert.equal(ungrounded.citations.length, 0);
  assert.equal(ungrounded.confidence, 0);
});

test("extractStructuredInsights extracts action items, metrics, and risks", () => {
  const doc = SAMPLE_DOCUMENTS[1];
  const chunks = chunkDocument(doc.content);
  const insights = extractStructuredInsights(doc.content, chunks);
  assert.ok(insights.summaryBullets.length >= 2);
  assert.ok(insights.actionItems.length >= 2);
  assert.ok(insights.metrics.length >= 3);
  assert.ok(insights.risks.length >= 1);
});

test("generateQuizFromChunks produces flashcards with valid chunk citations", () => {
  const doc = SAMPLE_DOCUMENTS[2];
  const chunks = chunkDocument(doc.content);
  const quiz = generateQuizFromChunks(chunks, 4);
  assert.ok(quiz.length >= 2);
  for (const item of quiz) {
    assert.ok(item.question.length > 10);
    assert.ok(item.citationChunkId >= 1 && item.citationChunkId <= chunks.length);
  }
});

test("runEvalBenchmark passes >= 80% recall across all 3 sample documents", () => {
  for (const doc of SAMPLE_DOCUMENTS) {
    const chunks = chunkDocument(doc.content, { maxWords: 85, overlapSentences: 1 });
    const report = runEvalBenchmark(chunks, doc.evalCases);
    assert.ok(
      report.avgRetrievalRecall >= 80,
      `${doc.id}: expected >=80% retrieval recall, got ${report.avgRetrievalRecall}%`
    );
    assert.equal(report.citationRate, 100, `${doc.id}: expected 100% citation rate`);
  }
});
