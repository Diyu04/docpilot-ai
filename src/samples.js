/**
 * Realistic sample documents + golden evaluation test cases for DocPilot AI.
 * Lets recruiters and interviewers test RAG retrieval, citations, and evals in 1 click.
 */

export const SAMPLE_DOCUMENTS = [
  {
    id: "incident-postmortem",
    title: "Checkout API Outage Postmortem",
    tag: "Engineering RCA",
    content: `# Postmortem: Bengaluru Checkout API Latency Spike (INC-2048)

## Executive Summary
On December 14, 2026 between 14:10 IST and 14:52 IST (42 minutes), the Checkout API experienced p99 latency spikes from 180ms to 6,400ms, causing 11.4% of UPI payment confirmations to time out. Approximately 4,820 orders were affected, with an estimated GMV impact of ₹18.6L before traffic was stabilized.

## Root Cause Analysis
A newly deployed webhook retry worker (release v2.18.4) ran without an exponential backoff ceiling or circuit breaker. When our payment gateway partner returned intermittent HTTP 503 responses for 90 seconds, the retry worker amplified request volume by 9x, exhausting the PostgreSQL primary connection pool (max 200 connections) and starving checkout reads.

## Detection & Timeline
- 14:10 IST: Payment gateway returned brief 503 errors; webhook retries surged from 120 req/sec to 1,140 req/sec.
- 14:16 IST: PagerDuty alert fired for PostgreSQL connection pool saturation at 98%.
- 14:28 IST: On-call engineer isolated retry worker traffic and rolled back release v2.18.4.
- 14:52 IST: Connection pool returned to 34% utilization and p99 latency normalized to 175ms.

## Action Items & Owners
- Action Item 1 (Owner: Ananya Rao, due Jan 8): Add strict exponential backoff with jitter and a max-3 retry cap to webhook workers.
- Action Item 2 (Owner: Vikram Nair, due Jan 12): Isolate background webhook workers onto a dedicated PgBouncer connection pool capped at 40 connections.
- Action Item 3 (Owner: Rohan Mehta, due Jan 15): Add load-test chaos scenario simulating 503 gateway bursts in GitHub Actions CI before production deploy.
- Action Item 4 (Owner: Priya Menon, due Jan 10): Publish automated status page updates whenever checkout error rate exceeds 2% for 3 minutes.

## Risks & Follow-ups
Remaining risk: Three legacy order-sync cron jobs still share the primary database pool and need migration to read replicas in Q1 2027.`,
    evalCases: [
      {
        question: "What was the root cause of the Checkout API outage?",
        expectedKeywords: ["webhook", "retry", "backoff", "connection pool", "503"],
      },
      {
        question: "How long did the incident last and what was the p99 latency?",
        expectedKeywords: ["42 minutes", "6,400ms", "180ms"],
      },
      {
        question: "Who owns isolating webhook workers onto PgBouncer and when is it due?",
        expectedKeywords: ["Vikram Nair", "PgBouncer", "Jan 12", "40"],
      },
      {
        question: "What was the estimated GMV impact and how many orders were affected?",
        expectedKeywords: ["18.6L", "4,820"],
      },
      {
        question: "What remaining risk needs to be addressed in Q1 2027?",
        expectedKeywords: ["cron", "read replicas", "primary"],
      },
    ],
  },
  {
    id: "product-prd",
    title: "AI Support Copilot PRD (Q1 2027)",
    tag: "Product Spec",
    content: `# PRD: AI Support Triage & Auto-Draft Copilot

## Goal & Business Context
Our Bengaluru customer experience team handles 3,200 support tickets per week across billing, API integration, and account access. Median first response time (FRT) is currently 4.8 hours, well behind our 45-minute SLA target. This project introduces an AI Support Copilot to triage tickets and draft grounded responses using verified help-center articles.

## Core Functional Requirements
- Automatic Ticket Classification: Classify incoming tickets into 5 categories (Billing, API Bug, Onboarding, Permissions, Feature Request) and 3 priority tiers (P0, P1, P2) with at least 90% precision on our 200-ticket benchmark.
- Grounded Draft Generation: Retrieve top-3 knowledge base chunks via hybrid BM25 + semantic search and cite source article IDs inline so support agents can verify claims in under 15 seconds.
- Guardrail Policy: Never invent refund promises, SLA credits, or undocumented API endpoints. If retrieval confidence falls below 0.65, route directly to human L2 support with an escalation summary.

## Success Metrics (90-Day Targets)
- Reduce median First Response Time from 4.8 hours to under 35 minutes.
- Achieve 68% agent draft acceptance rate (sent with minor or zero edits).
- Maintain customer satisfaction (CSAT) above 4.6 out of 5.0 with zero hallucinated policy commitments.

## Rollout Plan & Action Items
- Action Item 1 (Owner: Diya Sharma, due Jan 18): Build 200-ticket golden evaluation dataset and automated precision/faithfulness test harness.
- Action Item 2 (Owner: Karthik Iyer, due Jan 25): Launch shadow mode for 10 Bengaluru support specialists to log draft edits without auto-sending.
- Action Item 3 (Owner: Meera Krishnan, due Feb 10): Enable assisted reply mode across 100% of Tier-1 support queues after shadow precision exceeds 90%.

## Key Risks & Dependencies
Key risk: Outdated billing documentation in Zendesk could cause stale answers unless the docs sync pipeline runs every 6 hours.`,
    evalCases: [
      {
        question: "What is the current median First Response Time and the 90-day target?",
        expectedKeywords: ["4.8 hours", "35 minutes"],
      },
      {
        question: "What happens if retrieval confidence falls below 0.65?",
        expectedKeywords: ["human", "L2", "escalation", "0.65"],
      },
      {
        question: "What is the target agent draft acceptance rate and CSAT?",
        expectedKeywords: ["68%", "4.6"],
      },
      {
        question: "Who is responsible for launching shadow mode and for how many specialists?",
        expectedKeywords: ["Karthik Iyer", "10", "Jan 25"],
      },
      {
        question: "What is the key risk around Zendesk documentation?",
        expectedKeywords: ["Outdated", "Zendesk", "6 hours"],
      },
    ],
  },
  {
    id: "ops-review",
    title: "Q4 Bengaluru Ops & Support Review",
    tag: "Business Ops",
    content: `# Q4 2026 Bengaluru Operations & Support Review

## Quarterly Performance Highlights
Total active merchant accounts in South India grew 34% quarter-over-quarter from 1,450 to 1,943 merchants. Onboarding turnaround time improved from 5.2 days to 2.1 days after introducing automated KYC document checks and a daily Bengaluru ops standup.

## Bottlenecks & Escalations
- Hardware Dispatch Delays: Courier handoffs in East Bengaluru missed SLA on 14% of shipments due to manual Excel tracking across 3 logistics vendors.
- Refund Ticket Backlog: Duplicate payment refund queries rose 28% during the Diwali sale week, peaking at 640 open tickets on Nov 4.
- Quality Audit Gaps: Only 8% of support calls were QA-reviewed manually each week, leaving script compliance blind spots.

## Q1 2027 Action Plan
- Action Item 1 (Owner: Sneha Verma, due Jan 14): Consolidate all 3 courier trackers into a single automated Google Sheets + SQL dashboard with daily breach alerts.
- Action Item 2 (Owner: Arjun Kapoor, due Jan 20): Implement automated refund status lookup inside the merchant portal to cut refund tickets by 40%.
- Action Item 3 (Owner: Nidhi Joshi, due Jan 28): Roll out LLM-assisted call quality scoring to increase QA coverage from 8% to 75% of all support interactions.

## Budget & Staffing
Approved Q1 budget of ₹12.5L covers two new Operations Associates in Bengaluru and one QA Analyst to lead weekly scorecard audits.`,
    evalCases: [
      {
        question: "How much did active merchant accounts grow in Q4?",
        expectedKeywords: ["34%", "1,450", "1,943"],
      },
      {
        question: "Why did East Bengaluru courier handoffs miss SLA on 14% of shipments?",
        expectedKeywords: ["manual", "Excel", "3 logistics vendors", "14%"],
      },
      {
        question: "How will QA coverage increase from 8% to 75% and who owns it?",
        expectedKeywords: ["Nidhi Joshi", "LLM", "75%", "Jan 28"],
      },
      {
        question: "What is the approved Q1 budget and planned hiring?",
        expectedKeywords: ["12.5L", "Operations Associates", "QA Analyst"],
      },
      {
        question: "How much did onboarding turnaround time improve?",
        expectedKeywords: ["5.2 days", "2.1 days", "KYC"],
      },
    ],
  },
];
