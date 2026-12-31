/**
 * Optional Live Google Gemini API client (uses user's free AI Studio key in-browser).
 * Enforces strict grounded answering with explicit [Chunk N] inline citations.
 */

export async function askGeminiGrounded({ apiKey, query, retrievedChunks, model = "gemini-2.5-flash" }) {
  const contextBlock = retrievedChunks
    .map((c) => `[Chunk ${c.id}] (relevance: ${c.score})\n${c.text}`)
    .join("\n\n");

  const prompt = `You are DocPilot AI, a precise grounded document analyst.
Answer the user's question using ONLY the provided source chunks below.
Rules:
1. Cite every factual claim inline using exact tags like [Chunk 1] or [Chunk 3].
2. Be crisp, clear, and structured (2-5 bullet points or a tight paragraph).
3. If the answer is not in the chunks, explicitly state that the document does not contain that information. Never invent numbers or facts.

SOURCE CHUNKS:
${contextBlock}

USER QUESTION:
${query}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 512 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!text.trim()) {
    throw new Error("Gemini returned an empty response.");
  }

  const citations = [...new Set([...text.matchAll(/\[Chunk\s+(\d+)\]/gi)].map((m) => Number(m[1])))];
  return {
    answer: text.trim(),
    citations,
    confidence: citations.length > 0 ? 94 : 70,
    mode: `gemini (${model})`,
  };
}
