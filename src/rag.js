/**
 * Core Retrieval-Augmented Generation (RAG) engine for DocPilot AI.
 * Implements sentence-aware overlapping chunking, BM25 retrieval scoring,
 * structured summary/action-item extraction, and grounded extractive synthesis.
 */

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from",
  "has", "have", "he", "her", "his", "how", "i", "if", "in", "into", "is",
  "it", "its", "me", "my", "no", "not", "of", "on", "or", "our", "out",
  "she", "so", "that", "the", "their", "them", "then", "there", "these",
  "they", "this", "to", "up", "us", "was", "we", "were", "what", "when",
  "where", "which", "who", "why", "will", "with", "would", "you", "your",
  "can", "could", "should", "about", "does", "did", "do", "all", "any",
]);

export function tokenize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/[^a-z0-9%$₹.\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

export function splitSentences(text) {
  const cleaned = (text || "").replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];
  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const sentences = [];
  for (const para of paragraphs) {
    const lines = para.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (/^([-*•]|\d+[.)]|#+)\s/.test(line) || line.length < 90) {
        sentences.push(line);
      } else {
        const parts = line.split(/(?<=[.!?])\s+(?=[A-Z0-9₹$"'(])/);
        for (const p of parts) {
          const s = p.trim();
          if (s) sentences.push(s);
        }
      }
    }
  }
  return sentences;
}

/**
 * Sentence-aware overlapping chunker with configurable target words and overlap.
 */
export function chunkDocument(text, { maxWords = 85, overlapSentences = 1 } = {}) {
  const sentences = splitSentences(text);
  if (!sentences.length) return [];

  const chunks = [];
  let current = [];
  let wordCount = 0;

  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    const sWords = s.split(/\s+/).length;

    if (current.length > 0 && wordCount + sWords > maxWords) {
      const content = current.join("\n");
      chunks.push({
        id: chunks.length + 1,
        text: content,
        wordCount,
        tokens: tokenize(content),
      });
      const carry = overlapSentences > 0 ? current.slice(-overlapSentences) : [];
      current = [...carry, s];
      wordCount = current.join(" ").split(/\s+/).length;
    } else {
      current.push(s);
      wordCount += sWords;
    }
  }

  if (current.length > 0) {
    const content = current.join("\n");
    chunks.push({
      id: chunks.length + 1,
      text: content,
      wordCount: content.split(/\s+/).length,
      tokens: tokenize(content),
    });
  }

  return chunks;
}

/**
 * BM25 Retriever over chunked documents (Okapi BM25, k1=1.5, b=0.75).
 */
export function retrieveChunks(query, chunks, { topK = 4, k1 = 1.5, b = 0.75 } = {}) {
  if (!chunks.length) return [];
  const qTokens = tokenize(query);
  if (!qTokens.length) return chunks.slice(0, topK).map((c) => ({ ...c, score: 0, matchedTerms: [] }));

  const N = chunks.length;
  const avgLen = chunks.reduce((acc, c) => acc + Math.max(c.tokens.length, 1), 0) / N;

  const df = new Map();
  for (const c of chunks) {
    const unique = new Set(c.tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const scored = chunks.map((chunk) => {
    const tf = new Map();
    for (const t of chunk.tokens) tf.set(t, (tf.get(t) || 0) + 1);
    const dl = Math.max(chunk.tokens.length, 1);

    let score = 0;
    const matchedTerms = [];

    for (const term of new Set(qTokens)) {
      let freq = tf.get(term) || 0;
      // Soft prefix match for plurals / stems (e.g., latency vs latencies, deploy vs deployment)
      if (freq === 0 && term.length >= 4) {
        for (const [ct, cfreq] of tf.entries()) {
          if (ct.startsWith(term.slice(0, 4)) && Math.abs(ct.length - term.length) <= 4) {
            freq += cfreq * 0.65;
          }
        }
      }
      if (freq > 0) {
        matchedTerms.push(term);
        const docFreq = df.get(term) || 1;
        const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
        const num = freq * (k1 + 1);
        const den = freq + k1 * (1 - b + b * (dl / avgLen));
        score += idf * (num / den);
      }
    }

    // Small phrase boost if exact 2-word query bigram appears
    const lowerText = chunk.text.toLowerCase();
    for (let i = 0; i < qTokens.length - 1; i++) {
      if (lowerText.includes(`${qTokens[i]} ${qTokens[i + 1]}`)) {
        score += 0.6;
      }
    }

    return { ...chunk, score: Number(score.toFixed(3)), matchedTerms };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

/**
 * Extracts structured executive summary, action items, metrics, and risks from a document.
 */
export function extractStructuredInsights(text, chunks) {
  const sentences = splitSentences(text);
  const wordCount = (text || "").trim().split(/\s+/).filter(Boolean).length;

  // Score sentences by information density (numbers, key headings, unique terms)
  const summaryCandidates = sentences
    .filter((s) => s.length >= 35 && !/^#+\s/.test(s))
    .map((s, idx) => {
      let weight = 0;
      if (/\d+%|\$\d|₹\d|\d+\s*(ms|min|hours|days|weeks|users|lakh|crore)/i.test(s)) weight += 2.2;
      if (/\b(goal|summary|root cause|impact|launch|target|decision|key|result|total|revenue|sla)\b/i.test(s)) weight += 1.6;
      if (idx < 6) weight += 1.0;
      return { s, weight, idx };
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.s.replace(/^[-*•]\s*/, ""));

  const actionItems = sentences
    .filter((s) => /\b(action|owner|todo|follow[- ]?up|by\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|eod|q[1-4])|will\s+(ship|build|fix|add|rollout|deploy|migrate|audit|update|launch)|assign|deliverable|next step)\b/i.test(s))
    .slice(0, 6)
    .map((s) => {
      const clean = s.replace(/^[-*•\d.)]+\s*/, "");
      const ownerMatch = clean.match(/\b(?:Owner|Lead|Assigned to|@)\s*:?\s*([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/);
      const dueMatch = clean.match(/\b(?:by|due|target)\s+([A-Z][a-z]{2,8}\s+\d{1,2}|Q[1-4]\s*\d{0,4}|Friday|Monday|EOD)/i);
      return {
        text: clean,
        owner: ownerMatch ? ownerMatch[1] : "Team",
        due: dueMatch ? dueMatch[1] : "Upcoming",
      };
    });

  const risks = sentences
    .filter((s) => /\b(risk|blocker|warning|issue|fail|timeout|outage|bottleneck|delay|churn|drop|vulnerability|gap|dependency)\b/i.test(s))
    .slice(0, 4)
    .map((s) => s.replace(/^[-*•\d.)]+\s*/, ""));

  const metrics = [];
  const metricMatches = text.match(/(?:₹|\$|Rs\.?\s*)?\d+(?:\.\d+)?(?:\s*(?:%|ms|s|x|L|Cr|K|M|users|requests|minutes|hours|days))/gi) || [];
  for (const m of new Set(metricMatches)) {
    metrics.push(m.trim());
    if (metrics.length >= 8) break;
  }

  return {
    wordCount,
    chunkCount: chunks.length,
    summaryBullets: summaryCandidates,
    actionItems,
    risks,
    metrics,
  };
}

/**
 * Generates an interactive study / comprehension quiz from document chunks.
 */
export function generateQuizFromChunks(chunks, limit = 5) {
  const questions = [];
  const seen = new Set();
  for (const chunk of chunks) {
    if (questions.length >= limit) break;
    const sents = splitSentences(chunk.text).filter(
      (s) => !/^#+\s/.test(s) && s.length >= 35 && s.length <= 280
    );
    const factSent =
      sents.find((s) => !seen.has(s) && /\d+|%|\$|₹|cause|owner|target|metric|decision|fixed|reduced|increased/i.test(s)) ||
      sents.find((s) => !seen.has(s));
    if (!factSent) continue;
    seen.add(factSent);

    // Extract a concrete keyword or number to turn into a crisp question
    const numMatch = factSent.match(/((?:₹|\$|Rs\.?\s*)?\d+(?:\.\d+)?(?:\s*(?:%|ms|minutes|hours|days|weeks|users|L|Cr|x))?)/i);
    let qText = "";
    if (numMatch) {
      const hint = factSent.replace(numMatch[0], "_____").replace(/^[-*•]\s*/, "");
      qText = `Fill in the key figure from the document: "${hint}"`;
    } else {
      const topic = tokenize(factSent).slice(0, 3).join(", ");
      qText = `What does the document state regarding ${topic}?`;
    }

    questions.push({
      id: questions.length + 1,
      question: qText,
      answer: factSent.replace(/^[-*•]\s*/, ""),
      citationChunkId: chunk.id,
    });
  }
  return questions;
}

/**
 * Grounded local synthesis (used in Zero-Key Demo Mode when no Gemini key is provided).
 * Never hallucinates outside retrieved chunks; attaches explicit [Chunk N] citations.
 */
export function synthesizeGroundedAnswer(query, retrieved) {
  const relevant = retrieved.filter((c) => c.score > 0.25);
  if (!relevant.length) {
    return {
      answer: "I could not find strong supporting evidence for that question in the uploaded document. Try rephrasing with terms that appear in the source text, or upload a document covering that topic.",
      citations: [],
      confidence: 0,
      mode: "grounded-local",
    };
  }

  const qTokens = new Set(tokenize(query));
  const picked = [];

  for (const chunk of relevant.slice(0, 3)) {
    const sents = splitSentences(chunk.text).filter((s) => !/^#+\s/.test(s));
    let bestSent = sents[0] || chunk.text;
    let bestOverlap = -1;
    for (const s of sents) {
      const st = tokenize(s);
      let overlap = 0;
      for (const t of st) {
        if (qTokens.has(t)) overlap += 2;
      }
      if (/\d+|%|\$|₹/.test(s)) overlap += 0.5;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestSent = s;
      }
    }
    const clean = bestSent.replace(/^[-*•]\s*/, "").trim();
    if (clean && !picked.some((p) => p.text === clean)) {
      picked.push({ text: clean, chunkId: chunk.id, score: chunk.score });
    }
  }

  const lines = picked.map((p) => `- ${p.text} [Chunk ${p.chunkId}]`);
  const topScore = relevant[0].score;
  const confidence = Math.min(98, Math.round(45 + topScore * 16));

  return {
    answer: lines.join("\n"),
    citations: [...new Set(picked.map((p) => p.chunkId))],
    confidence,
    mode: "grounded-local",
  };
}
