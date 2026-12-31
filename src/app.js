import {
  chunkDocument,
  retrieveChunks,
  extractStructuredInsights,
  generateQuizFromChunks,
  synthesizeGroundedAnswer,
} from "./rag.js";
import { SAMPLE_DOCUMENTS } from "./samples.js";
import { runEvalBenchmark } from "./eval.js";
import { askGeminiGrounded } from "./gemini.js";

const state = {
  docs: [...SAMPLE_DOCUMENTS],
  activeDocId: SAMPLE_DOCUMENTS[0].id,
  maxWords: 85,
  topK: 3,
  chunks: [],
  insights: null,
  messages: [],
  geminiKey: sessionStorage.getItem("docpilot_gemini_key") || "",
};

const els = {
  sampleList: document.getElementById("sampleList"),
  activeDocTitle: document.getElementById("activeDocTitle"),
  activeDocTag: document.getElementById("activeDocTag"),
  chunkSizeRange: document.getElementById("chunkSizeRange"),
  chunkSizeVal: document.getElementById("chunkSizeVal"),
  topKRange: document.getElementById("topKRange"),
  topKVal: document.getElementById("topKVal"),
  docStats: document.getElementById("docStats"),
  chunkCountBadge: document.getElementById("chunkCountBadge"),
  chunkList: document.getElementById("chunkList"),
  quickPrompts: document.getElementById("quickPrompts"),
  chatMessages: document.getElementById("chatMessages"),
  chatForm: document.getElementById("chatForm"),
  chatInput: document.getElementById("chatInput"),
  summaryBody: document.getElementById("summaryBody"),
  quizBody: document.getElementById("quizBody"),
  evalBody: document.getElementById("evalBody"),
  runEvalBtn: document.getElementById("runEvalBtn"),
  fileInput: document.getElementById("fileInput"),
  uploadBtn: document.getElementById("uploadBtn"),
  dropZone: document.getElementById("dropZone"),
  pasteToggleBtn: document.getElementById("pasteToggleBtn"),
  pastePanel: document.getElementById("pastePanel"),
  pasteTitle: document.getElementById("pasteTitle"),
  pasteContent: document.getElementById("pasteContent"),
  loadPasteBtn: document.getElementById("loadPasteBtn"),
  cancelPasteBtn: document.getElementById("cancelPasteBtn"),
  exportJsonBtn: document.getElementById("exportJsonBtn"),
  apiKeyBtn: document.getElementById("apiKeyBtn"),
  modeBadge: document.getElementById("modeBadge"),
  apiModal: document.getElementById("apiModal"),
  apiKeyInput: document.getElementById("apiKeyInput"),
  saveApiKeyBtn: document.getElementById("saveApiKeyBtn"),
  clearApiKeyBtn: document.getElementById("clearApiKeyBtn"),
  closeModalBtn: document.getElementById("closeModalBtn"),
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getActiveDoc() {
  return state.docs.find((d) => d.id === state.activeDocId) || state.docs[0];
}

function updateModeBadge() {
  if (state.geminiKey) {
    els.modeBadge.textContent = "Live Gemini 2.5 Flash";
    els.modeBadge.className = "badge badge-live";
  } else {
    els.modeBadge.textContent = "Zero-Key Demo Mode";
    els.modeBadge.className = "badge badge-demo";
  }
}

function reindexActiveDoc() {
  const doc = getActiveDoc();
  state.chunks = chunkDocument(doc.content, { maxWords: state.maxWords, overlapSentences: 1 });
  state.insights = extractStructuredInsights(doc.content, state.chunks);
  state.messages = [
    {
      role: "ai",
      answer: `Indexed **${doc.title}** into ${state.chunks.length} overlapping chunks (${state.insights.wordCount} words). Ask any question below or click a suggested prompt to inspect BM25 retrieval scores and grounded citations.`,
      citations: [],
      retrieved: [],
      confidence: 100,
      mode: "system",
    },
  ];
  renderAll();
}

function renderSampleList() {
  els.sampleList.innerHTML = state.docs
    .map(
      (d) => `
      <button class="sample-btn ${d.id === state.activeDocId ? "active" : ""}" data-doc-id="${escapeHtml(d.id)}" type="button">
        <span class="stag">${escapeHtml(d.tag)}</span>
        <span class="stitle">${escapeHtml(d.title)}</span>
      </button>`
    )
    .join("");
}

function renderDocStats() {
  const ins = state.insights;
  els.docStats.innerHTML = `
    <div class="stat-card"><div class="stat-num">${ins.wordCount}</div><div class="stat-lbl">Words</div></div>
    <div class="stat-card"><div class="stat-num">${ins.chunkCount}</div><div class="stat-lbl">Chunks</div></div>
    <div class="stat-card"><div class="stat-num">${ins.actionItems.length}</div><div class="stat-lbl">Action Items</div></div>
    <div class="stat-card"><div class="stat-num">${ins.metrics.length}</div><div class="stat-lbl">Key Metrics</div></div>
  `;
}

function renderChunks(highlightIds = []) {
  const hi = new Set(highlightIds);
  els.chunkCountBadge.textContent = `${state.chunks.length} chunks`;
  els.chunkList.innerHTML = state.chunks
    .map(
      (c) => `
      <article id="chunk-card-${c.id}" class="chunk-card ${hi.has(c.id) ? "highlighted" : ""}">
        <div class="chunk-head">
          <span>Chunk ${c.id}</span>
          <span>${c.wordCount} words</span>
        </div>
        <div>${escapeHtml(c.text)}</div>
      </article>`
    )
    .join("");
}

function highlightChunk(chunkId) {
  document.querySelectorAll(".chunk-card.highlighted").forEach((el) => el.classList.remove("highlighted"));
  const target = document.getElementById(`chunk-card-${chunkId}`);
  if (target) {
    target.classList.add("highlighted");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

function formatAnswerWithCitations(text) {
  let safe = escapeHtml(text);
  safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(
    /\[Chunk\s+(\d+)\]/gi,
    (_, num) => `<button type="button" class="cite-btn" data-chunk-id="${num}">[Chunk ${num}]</button>`
  );
  return safe.replace(/\n/g, "<br>");
}

function renderQuickPrompts() {
  const doc = getActiveDoc();
  const prompts = (doc.evalCases && doc.evalCases.length)
    ? doc.evalCases.slice(0, 4).map((e) => e.question)
    : [
        "Summarize the key findings and metrics in this document.",
        "What are the main action items and owners?",
        "What risks or blockers are mentioned?",
      ];
  els.quickPrompts.innerHTML = prompts
    .map((q) => `<button type="button" class="prompt-chip" data-prompt="${escapeHtml(q)}">${escapeHtml(q)}</button>`)
    .join("");
}

function renderChat() {
  els.chatMessages.innerHTML = state.messages
    .map((m) => {
      if (m.role === "user") {
        return `<div class="msg msg-user">${escapeHtml(m.text)}</div>`;
      }
      const maxScore = Math.max(...(m.retrieved || []).map((r) => r.score), 1);
      const retrievalHtml = (m.retrieved && m.retrieved.length)
        ? `
          <details class="retrieval-details">
            <summary>Retrieval Inspector (${m.retrieved.length} chunks scored via BM25)</summary>
            ${m.retrieved
              .map((r) => {
                const pct = Math.min(100, Math.round((r.score / maxScore) * 100));
                return `
                  <div class="score-row">
                    <button type="button" class="cite-btn" data-chunk-id="${r.id}">Chunk ${r.id}</button>
                    <div class="score-bar-bg"><div class="score-bar-fill" style="width:${pct}%"></div></div>
                    <span>${r.score}</span>
                  </div>`;
              })
              .join("")}
          </details>`
        : "";
      const metaHtml = m.mode !== "system"
        ? `
          <div class="msg-meta">
            <span>Mode: <strong>${escapeHtml(m.mode)}</strong> &middot; Grounding confidence: <strong>${m.confidence}%</strong></span>
            <span>${m.latencyMs ? `${m.latencyMs} ms` : ""}</span>
          </div>`
        : "";
      return `
        <div class="msg msg-ai">
          <div>${formatAnswerWithCitations(m.answer)}</div>
          ${retrievalHtml}
          ${metaHtml}
        </div>`;
    })
    .join("");
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
}

function renderSummary() {
  const ins = state.insights;
  const metricsHtml = ins.metrics.length
    ? ins.metrics.map((m) => `<span class="pill pill-green">${escapeHtml(m)}</span>`).join("")
    : `<span class="pill pill-muted">No numeric metrics detected</span>`;
  const bulletsHtml = ins.summaryBullets.length
    ? ins.summaryBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")
    : `<li>Add more text to generate summary highlights.</li>`;
  const actionsHtml = ins.actionItems.length
    ? ins.actionItems
        .map(
          (a) => `
          <div class="action-item">
            <div>${escapeHtml(a.text)}</div>
            <div class="action-tags">
              <span class="pill">${escapeHtml(a.owner)}</span>
              <span class="pill pill-amber">${escapeHtml(a.due)}</span>
            </div>
          </div>`
        )
        .join("")
    : `<p style="font-size:13px;color:var(--muted)">No explicit action items detected in this document.</p>`;
  const risksHtml = ins.risks.length
    ? ins.risks.map((r) => `<li>${escapeHtml(r)}</li>`).join("")
    : `<li>No explicit risks or blockers detected.</li>`;

  els.summaryBody.innerHTML = `
    <div class="card">
      <h3>Key Metrics Extracted</h3>
      <div class="metrics-row">${metricsHtml}</div>
    </div>
    <div class="card">
      <h3>Executive Summary</h3>
      <ul>${bulletsHtml}</ul>
    </div>
    <div class="card">
      <h3>Action Items &amp; Owners (${ins.actionItems.length})</h3>
      ${actionsHtml}
    </div>
    <div class="card">
      <h3>Risks &amp; Bottlenecks</h3>
      <ul>${risksHtml}</ul>
    </div>
  `;
}

function renderQuiz() {
  const quiz = generateQuizFromChunks(state.chunks, 5);
  if (!quiz.length) {
    els.quizBody.innerHTML = `<div class="card">Upload a longer document to generate flashcards.</div>`;
    return;
  }
  els.quizBody.innerHTML = quiz
    .map(
      (q) => `
      <div class="quiz-card">
        <div class="quiz-q">Q${q.id}. ${escapeHtml(q.question)}</div>
        <button type="button" class="btn btn-ghost btn-sm reveal-btn" data-qid="${q.id}">Show Answer</button>
        <button type="button" class="cite-btn" data-chunk-id="${q.citationChunkId}">[Chunk ${q.citationChunkId}]</button>
        <div id="quiz-ans-${q.id}" class="quiz-a hidden">${escapeHtml(q.answer)}</div>
      </div>`
    )
    .join("");
}

function renderEval() {
  const doc = getActiveDoc();
  const cases = (doc.evalCases && doc.evalCases.length)
    ? doc.evalCases
    : generateQuizFromChunks(state.chunks, 3).map((q) => ({
        question: q.question,
        expectedKeywords: q.answer.split(/\s+/).filter((w) => w.length > 5).slice(0, 3),
      }));
  const report = runEvalBenchmark(state.chunks, cases);

  els.evalBody.innerHTML = `
    <div class="eval-kpis">
      <div class="stat-card"><div class="stat-num">${report.passedCases}/${report.totalCases}</div><div class="stat-lbl">Cases Passed</div></div>
      <div class="stat-card"><div class="stat-num">${report.avgRetrievalRecall}%</div><div class="stat-lbl">Retrieval Recall</div></div>
      <div class="stat-card"><div class="stat-num">${report.avgAnswerCoverage}%</div><div class="stat-lbl">Answer Grounding</div></div>
      <div class="stat-card"><div class="stat-num">${report.citationRate}%</div><div class="stat-lbl">Citation Coverage</div></div>
    </div>
    ${report.results
      .map(
        (r, i) => `
        <div class="eval-row">
          <div class="eval-row-top">
            <strong>#${i + 1} ${escapeHtml(r.question)}</strong>
            <span class="pill ${r.passed ? "pill-green" : "pill-red"}">${r.passed ? "PASS" : "CHECK"} (${r.retrievalRecall}% recall)</span>
          </div>
          <div style="font-size:12px;color:var(--muted)">
            Citations: ${r.citations.map((id) => `<button type="button" class="cite-btn" data-chunk-id="${id}">[Chunk ${id}]</button>`).join(" ") || "None"}
            &middot; Top BM25: <strong>${r.topChunkScore}</strong>
            &middot; Latency: <strong>${r.latencyMs} ms</strong>
            &middot; Matched: <code>${escapeHtml(r.matchedKeywords.join(", ") || "none")}</code>
          </div>
        </div>`
      )
      .join("")}
  `;
}

function renderAll() {
  const doc = getActiveDoc();
  els.activeDocTitle.textContent = doc.title;
  els.activeDocTag.textContent = doc.tag;
  renderSampleList();
  renderDocStats();
  renderChunks();
  renderQuickPrompts();
  renderChat();
  renderSummary();
  renderQuiz();
  renderEval();
  updateModeBadge();
}

async function handleAsk(query) {
  const trimmed = query.trim();
  if (!trimmed) return;
  state.messages.push({ role: "user", text: trimmed });
  renderChat();

  const t0 = performance.now();
  const retrieved = retrieveChunks(trimmed, state.chunks, { topK: state.topK });
  let result;

  if (state.geminiKey) {
    try {
      result = await askGeminiGrounded({
        apiKey: state.geminiKey,
        query: trimmed,
        retrievedChunks: retrieved,
      });
    } catch (err) {
      const fallback = synthesizeGroundedAnswer(trimmed, retrieved);
      result = {
        ...fallback,
        answer: `(Gemini call failed: ${err.message} — fell back to local grounded RAG)\n\n${fallback.answer}`,
      };
    }
  } else {
    result = synthesizeGroundedAnswer(trimmed, retrieved);
  }

  result.latencyMs = Number((performance.now() - t0).toFixed(1));
  result.retrieved = retrieved;
  state.messages.push({ role: "ai", ...result });
  renderChat();
  if (result.citations.length) {
    renderChunks(result.citations);
    highlightChunk(result.citations[0]);
  }
}

async function extractPdfTextInBrowser(file) {
  const pdfjsLib = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    fullText += content.items.map((it) => it.str).join(" ") + "\n\n";
  }
  return fullText.trim();
}

async function handleFileUpload(file) {
  if (!file) return;
  let text = "";
  if (file.name.toLowerCase().endsWith(".pdf")) {
    try {
      text = await extractPdfTextInBrowser(file);
    } catch (err) {
      alert(`Could not parse PDF locally (${err.message}). Try pasting text or uploading .txt/.md.`);
      return;
    }
  } else {
    text = await file.text();
  }
  if (!text.trim()) {
    alert("The uploaded file appears empty.");
    return;
  }
  const newDoc = {
    id: `upload-${Date.now()}`,
    title: file.name,
    tag: "Uploaded File",
    content: text,
    evalCases: [],
  };
  state.docs.unshift(newDoc);
  state.activeDocId = newDoc.id;
  reindexActiveDoc();
}

// Event bindings
els.sampleList.addEventListener("click", (e) => {
  const btn = e.target.closest(".sample-btn");
  if (!btn) return;
  state.activeDocId = btn.dataset.docId;
  reindexActiveDoc();
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
  });
});

els.chunkSizeRange.addEventListener("input", () => {
  state.maxWords = Number(els.chunkSizeRange.value);
  els.chunkSizeVal.textContent = String(state.maxWords);
  reindexActiveDoc();
});

els.topKRange.addEventListener("input", () => {
  state.topK = Number(els.topKRange.value);
  els.topKVal.textContent = String(state.topK);
});

els.quickPrompts.addEventListener("click", (e) => {
  const chip = e.target.closest(".prompt-chip");
  if (!chip) return;
  handleAsk(chip.dataset.prompt);
});

els.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const q = els.chatInput.value;
  els.chatInput.value = "";
  handleAsk(q);
});

document.body.addEventListener("click", (e) => {
  const cite = e.target.closest(".cite-btn");
  if (cite) {
    highlightChunk(Number(cite.dataset.chunkId));
    return;
  }
  const rev = e.target.closest(".reveal-btn");
  if (rev) {
    const ans = document.getElementById(`quiz-ans-${rev.dataset.qid}`);
    if (ans) {
      ans.classList.toggle("hidden");
      rev.textContent = ans.classList.contains("hidden") ? "Show Answer" : "Hide Answer";
    }
  }
});

els.runEvalBtn.addEventListener("click", renderEval);

els.uploadBtn.addEventListener("click", () => els.fileInput.click());
els.fileInput.addEventListener("change", (e) => handleFileUpload(e.target.files[0]));
els.dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropZone.classList.add("dragover");
});
els.dropZone.addEventListener("dragleave", () => els.dropZone.classList.remove("dragover"));
els.dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropZone.classList.remove("dragover");
  handleFileUpload(e.dataTransfer.files[0]);
});

els.pasteToggleBtn.addEventListener("click", () => els.pastePanel.classList.toggle("hidden"));
els.cancelPasteBtn.addEventListener("click", () => els.pastePanel.classList.add("hidden"));
els.loadPasteBtn.addEventListener("click", () => {
  const content = els.pasteContent.value.trim();
  if (!content) return;
  const newDoc = {
    id: `paste-${Date.now()}`,
    title: els.pasteTitle.value.trim() || "Pasted Document",
    tag: "Custom Text",
    content,
    evalCases: [],
  };
  state.docs.unshift(newDoc);
  state.activeDocId = newDoc.id;
  els.pasteTitle.value = "";
  els.pasteContent.value = "";
  els.pastePanel.classList.add("hidden");
  reindexActiveDoc();
});

els.exportJsonBtn.addEventListener("click", () => {
  const doc = getActiveDoc();
  const payload = {
    document: doc.title,
    exportedAt: new Date().toISOString(),
    insights: state.insights,
    chunkCount: state.chunks.length,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${doc.id}-insights.json`;
  a.click();
});

els.apiKeyBtn.addEventListener("click", () => {
  els.apiKeyInput.value = state.geminiKey;
  els.apiModal.classList.remove("hidden");
});
els.closeModalBtn.addEventListener("click", () => els.apiModal.classList.add("hidden"));
els.saveApiKeyBtn.addEventListener("click", () => {
  state.geminiKey = els.apiKeyInput.value.trim();
  sessionStorage.setItem("docpilot_gemini_key", state.geminiKey);
  updateModeBadge();
  els.apiModal.classList.add("hidden");
});
els.clearApiKeyBtn.addEventListener("click", () => {
  state.geminiKey = "";
  sessionStorage.removeItem("docpilot_gemini_key");
  updateModeBadge();
  els.apiModal.classList.add("hidden");
});

// Boot
reindexActiveDoc();
