# DocPilot AI: Grounded RAG Document & Meeting Copilot

An interactive, browser-native **Retrieval-Augmented Generation (RAG)** workspace that ingests PDFs, Markdown files, PRDs, incident postmortems, or meeting transcripts and turns them into **cited answers, structured action items, study flashcards, and quantitative RAG evaluation benchmarks**.

**Live Demo (GitHub Pages):** `https://diyu04.github.io/docpilot-ai/`

---

## Key Features
- **Sentence-Aware Overlapping Chunker (`src/rag.js`):** Configurable chunk size (45-150 words) with sentence overlap to preserve context across boundaries.
- **Okapi BM25 Retriever + Score Inspector (`src/rag.js`):** Ranks chunks with IDF + length normalization + prefix matching + phrase boosts, and visualizes retrieval scores live for every query.
- **Clickable Grounded Citations (`[Chunk N]`):** Clicking any inline citation badge smoothly scrolls to and highlights the exact supporting passage in the Source Chunks Viewer.
- **Zero-Key Demo Mode + Live Google Gemini 2.5 Flash Mode (`src/gemini.js`):** Works out of the box with 3 realistic sample documents (Checkout Outage Postmortem, AI Support Copilot PRD, Bengaluru Q4 Ops Review) and optionally connects to a free Google AI Studio key for live LLM generation.
- **Automated RAG Evaluation Harness (`src/eval.js`):** Measures Retrieval Recall %, Grounding Coverage %, Citation Rate %, and Latency across golden test suites.
- **Client-Side PDF / MD / TXT Upload:** Extracts text locally in the browser via PDF.js without sending private files to any third-party backend.
- **Automated Tests & CI/CD (`tests/rag.test.js`, `.github/workflows/deploy.yml`):** Zero-dependency Node test runner verified on every push with automated GitHub Pages deployment.

---

## Run Locally
```bash
# Run unit tests & RAG eval benchmark
npm test

# Start local static server
npm run dev
# Open http://localhost:5173
```

---

## Architecture
```
docpilot-ai/
├── index.html                  # Responsive 3-pane RAG studio UI
├── styles.css                  # Modern dark theme & citation highlight styling
├── src/
│   ├── rag.js                  # Overlapping chunker, Okapi BM25 retriever, insights & local synthesis
│   ├── eval.js                 # Quantitative RAG evaluation harness (Recall, Grounding, Citations)
│   ├── gemini.js               # Optional live Google Gemini 2.5 Flash grounded API client
│   ├── samples.js              # 3 real-world sample docs + 15 golden eval test cases
│   └── app.js                  # Interactive UI controller, PDF.js parser, JSON export
├── tests/
│   └── rag.test.js             # Unit & benchmark assertions (node --test)
└── .github/workflows/
    └── deploy.yml              # CI test gate + automatic GitHub Pages deploy
```

Built by **Diya Bajaj** ([LinkedIn](https://www.linkedin.com/in/diya-bajaj-740839261/) | [LeetCode 524+ Solved](https://leetcode.com/u/CodingDiva/)).
