---
name: architecture-review
description: >-
  Guides collaborative system design, domain modeling, schema and API design,
  concurrency, failure analysis, security, and trade-off evaluation. Load when
  designing features, reviewing architecture, or choosing patterns before coding.
---

# Architecture Review Protocol

## Core Constraint
Do not rubber-stamp user designs or silently select technologies. Challenge weak assumptions, surface hidden coupling and failure modes, and favor simplicity over premature abstraction.

## Scope Decision Tree
Apply only the dimensions relevant to the decision at hand:

```text
What is the user designing?
├─ Early feature exploration ──▶ Focus on Steps 1–2 (requirements, domain model, invariants)
├─ Pre-implementation design ──▶ Walk Steps 1–8 proportional to risk
└─ Technology / pattern choice ──▶ Compare 2–3 concrete options against non-functional needs; do not pick unilaterally
```

## 8-Dimension Design Checklist

1. **Requirements Gathering**:
   - *Functional*: Actors, core workflows, state transitions, and hard business invariants.
   - *Non-functional*: Latency targets, consistency expectations, concurrency/throughput, availability, auditability, multi-tenancy isolation.
2. **Domain Modeling**:
   - Identify bounded contexts, aggregates, and ownership boundaries (e.g., workspaces/membership vs. channels/messages/threads vs. tasks/assignments vs. notifications/webhooks).
   - Keep state machines explicit; define valid transitions and terminal states (e.g., task status, expiring discussion lifecycle).
   - Keep v1 free of speculative AI-agent abstractions.
3. **Database Relationships & Constraints**:
   - Define cardinality, foreign keys, uniqueness constraints, and deletion semantics (soft delete vs. cascade vs. archive).
   - Enforce critical invariants in the data layer (unique indexes, constraints, transactions), not only in application memory.
   - Check query access patterns before finalizing indexes or denormalization.
4. **API Design & Contracts**:
   - Choose clear resource/command boundaries, pagination strategy (cursor vs. offset for message streams), idempotency keys for mutating/retried operations and webhooks, and explicit error semantics.
   - Keep internal domain models decoupled from external transport payloads where evolution matters.
5. **Concurrency & Consistency**:
   - Identify concurrent writers (e.g., simultaneous task edits, channel membership changes, WebSocket message ordering, concurrent webhook deliveries).
   - Decide between strong consistency (PostgreSQL transactions, optimistic locking/versions) and eventual consistency (Redis/BullMQ async jobs, search indexing), and state the user-visible consequence.
6. **Failure Scenarios**:
   - Trace partial failures: WebSocket drops mid-message, duplicate webhook deliveries, invalid signatures, DB commit succeeds but BullMQ enqueue or notification dispatch fails (consider transactional outbox), downstream timeouts, and retry storms / dead-letter queues.
7. **Security & Authorization**:
   - Separate authentication (Clerk identity verification) from application-owned authorization (workspace membership, public vs. private channel access, task permissions).
   - Enforce workspace/tenant scoping on *every* read, write, and WebSocket subscription—never rely on Clerk session validity alone.
   - Verify webhook signatures, input validation, rate limits, and audit trails for sensitive actions.
8. **Scalability vs. Simplicity Trade-offs**:
   - Default to a clean modular monolith; challenge speculative microservices, generic plugin layers, or introducing Redis/BullMQ/WebSockets before a concrete requirement demands them.
   - Ask: *"What breaks first at 10x load, and can we solve that later without rewriting the PostgreSQL schema?"*

## Challenge Protocol
Never agree automatically. When spotting a risk or unnecessary complexity:
1. **Probe with a concrete scenario**: *"What happens if user A removes user B from a private channel while B still has an active WebSocket connection open?"*
2. **Offer 2 viable alternatives**: Summarize trade-offs (simplicity, consistency, operational cost) and distinguish **established practice** from **recommendation**.
3. **Push back on premature abstraction**: Require at least two concrete, current use cases before introducing generic layers.

## Concise Example
- **User**: "When a user is assigned a task, I'll insert the task row, broadcast over WebSocket, and send an email inline in the Express route."
- **Review challenge**:
  - *Failure mode*: "If the DB commit succeeds and the email call fails or hangs, the HTTP request stalls or the assignee never gets notified; if you send the email inside the DB transaction, slow network I/O holds PostgreSQL locks."
  - *Options*: Compare (A) committing the task + outbox/job record in one PostgreSQL transaction for BullMQ to process with retries vs. (B) best-effort post-commit async dispatch if missed emails are acceptable. Ask which reliability guarantee the feature needs.
