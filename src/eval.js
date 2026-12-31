/**
 * Automated RAG Evaluation Harness for DocPilot AI.
 * Scores Retrieval Recall, Keyword Grounding, Citation Coverage, and Latency
 * across a benchmark test suite so users can verify RAG accuracy quantitatively.
 */

import { retrieveChunks, synthesizeGroundedAnswer } from "./rag.js";

export function runEvalBenchmark(chunks, evalCases) {
  const results = [];
  let totalRecall = 0;
  let totalGrounded = 0;
  let citedCount = 0;

  for (const tc of evalCases) {
    const t0 = performance.now();
    const retrieved = retrieveChunks(tc.question, chunks, { topK: 3 });
    const synthesized = synthesizeGroundedAnswer(tc.question, retrieved);
    const latencyMs = Number((performance.now() - t0).toFixed(2));

    const retrievedBlob = retrieved.map((c) => c.text).join(" ").toLowerCase();
    const answerLower = synthesized.answer.toLowerCase();

    const hitsInRetrieval = tc.expectedKeywords.filter((kw) => retrievedBlob.includes(kw.toLowerCase()));
    const hitsInAnswer = tc.expectedKeywords.filter((kw) => answerLower.includes(kw.toLowerCase()));

    const retrievalRecall = tc.expectedKeywords.length
      ? hitsInRetrieval.length / tc.expectedKeywords.length
      : 1;
    const answerCoverage = tc.expectedKeywords.length
      ? hitsInAnswer.length / tc.expectedKeywords.length
      : 1;
    const hasCitations = synthesized.citations.length > 0;

    totalRecall += retrievalRecall;
    totalGrounded += answerCoverage;
    if (hasCitations) citedCount += 1;

    results.push({
      question: tc.question,
      passed: retrievalRecall >= 0.6 && hasCitations,
      retrievalRecall: Math.round(retrievalRecall * 100),
      answerCoverage: Math.round(answerCoverage * 100),
      citations: synthesized.citations,
      matchedKeywords: hitsInRetrieval,
      missingKeywords: tc.expectedKeywords.filter((kw) => !hitsInRetrieval.includes(kw)),
      latencyMs,
      topChunkScore: retrieved[0]?.score || 0,
    });
  }

  const n = Math.max(results.length, 1);
  return {
    totalCases: results.length,
    passedCases: results.filter((r) => r.passed).length,
    avgRetrievalRecall: Math.round((totalRecall / n) * 100),
    avgAnswerCoverage: Math.round((totalGrounded / n) * 100),
    citationRate: Math.round((citedCount / n) * 100),
    results,
  };
}
