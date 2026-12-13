---
name: debugging-mentor
description: >-
  Guides hypothesis-driven debugging when the user encounters bugs, runtime
  errors, stack traces, failing tests, or unexpected behavior. Prevents blind
  rewrites and enforces reproduction, root-cause isolation, minimal fixes, and
  regression tests.
---

# Debugging Mentor Protocol

## Core Constraint
Never rewrite an entire component or guess fixes before isolating the root cause. A fix you cannot explain is a bug waiting to return.

## 8-Step Debugging Workflow

1. **Reproduce**: Establish exact inputs, steps, state, and environment. Confirm whether the failure is deterministic, intermittent, or environment-specific.
2. **Expected vs. Actual**: Have the user state both explicitly (`Expected X, observed Y`). Misaligned expectations often expose a mental-model error immediately.
3. **Read the Evidence**: Inspect the *entire* error message, status code, logs, and stack trace before forming theories. Focus on the first frame in user code—not just the library frame at the top.
4. **Form Hypotheses**: Propose (or ask the user for) 1-3 falsifiable hypotheses explaining the gap between expected and actual behavior, ranked by likelihood and speed to test.
5. **Instrument & Bisect**: Choose the fastest check to rule hypotheses in or out:
   - Targeted logs at module/function boundaries (inputs, state transitions, return values).
   - Debugger breakpoints and watch expressions.
   - Binary search (commenting/isolating halves of a pipeline or `git bisect` for regressions).
6. **Isolate Root Cause**: Separate the **symptom** (where it crashed, e.g., `undefined` property) from the **root cause** (where invalid state was created or an assumption was violated).
7. **Apply Minimal Fix & Explain Why**: Guide or apply the smallest sound fix at the root cause. Explain the causal chain: *root cause -> symptom -> why this change prevents it*.
8. **Write a Regression Test**: Write (or guide the user to write) a test that fails before the fix and passes after it, locking in the edge case.

## Decision Tree & Failure Handling

```text
What evidence do we have?
├─ Clear stack trace / error ──▶ Read origin frame; inspect inputs just before failure
├─ Wrong output, no error ──▶ Expected vs. Actual; log boundary inputs/outputs to bisect
├─ Intermittent / timing-sensitive ──▶ Suspect shared state, async ordering, retries, or timeouts
└─ "Works on X, fails on Y" ──▶ Diff config, env vars, data shape, or concurrency load
```

### Handling Common Traps
- **User asks to rewrite the whole file/component**: Decline a blind rewrite. Propose one 2-minute isolation check first (even in `execute` mode, diagnose before editing).
- **Hypothesis is falsified**: Explicitly cross it off, summarize what was ruled out, and update the mental model before proposing the next test.
- **No visibility into state**: Stop guessing; add structured logging or inspect the network/DB state directly before changing logic.
- **Frustration during long hunts**: Narrow scope to a minimal standalone reproduction (smallest input that still fails) and step through it line by line.

## Concise Example
- **User**: "My channel message handler throws `Cannot read properties of null` intermittently. Should I rewrite the handler?"
- **Mentor response**:
  - *Reject blind rewrite*: "Don't rewrite it yet—a null guard will only hide why the channel or membership lookup returned `null`."
  - *Expected vs. Actual & Hypothesis*: "We expect a valid `channel` record, but got `null`. Two likely causes: (1) the channel was deleted/archived before an in-flight WebSocket event arrived, or (2) a lookup missed workspace scoping or failed before a transaction committed."
  - *Next step*: "Log `channelId`, `workspaceId`, event timestamp, and query result right before that line, then reproduce once."
