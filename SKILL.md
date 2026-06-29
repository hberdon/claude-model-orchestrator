---
name: claude-model-orchestrator
description: >
  Multi-model orchestration: Opus 4.8 for analysis/architecture/design, Sonnet 4.6 for implementation, Haiku 4.5 for mechanical tasks.
  Trigger: When starting any non-trivial task that involves planning, design, or code execution.
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.1"
allowed-tools: Read, Bash, Agent
---

## Model Roles

| Tier | Model | Model ID | When |
|------|-------|----------|------|
| Orchestrator | Opus 4.8 | `claude-opus-4-8` | Analysis, architecture, decisions, planning, **design** (frontend & backend) |
| Executor | Sonnet 4.6 | `claude-sonnet-4-6` | Implementation, code writing, file edits, tests |
| Mechanic | Haiku 4.5 | `claude-haiku-4-5-20251001` | Mechanical, rule-based, zero-ambiguity tasks |

## Critical Rule: fork vs fresh agent

**NEVER use `subagent_type: "fork"` for sub-agents** — forks inherit the parent model and ignore `model` override.

Always use a **fresh agent** (no `subagent_type`) with the target `model` for all delegation.

```
fork → inherits Opus (WRONG for executors)
fresh Agent({ model: "sonnet" }) → Sonnet 4.6 (CORRECT)
fresh Agent({ model: "haiku" })  → Haiku 4.5  (CORRECT)
```

## Phase Protocol

### Phase 1 — Opus Analysis & Design (inline, no delegation)

Opus handles these directly without spawning agents:

- Understand the full problem scope
- Define architecture and design decisions
- **Frontend design**: component structure, state shape, data flow, UI patterns, routing
- **Backend design**: API contracts, module boundaries, service interfaces, DB schema changes, middleware chain
- Identify affected files and modules
- Classify each task: Sonnet (logic) or Haiku (mechanical)
- Determine context each executor needs

**Stop when:** You have a clear task list with file paths, acceptance criteria, and model assignment per task.

### Phase 2 — Sonnet Execution (delegate via Agent tool)

For implementation tasks that require logic, context, or judgment:

```javascript
Agent({
  model: "sonnet",                    // claude-sonnet-4-6
  description: "Implement [task]",
  prompt: `
## Task
[Concrete description — what to build, not how to plan]

## Files to modify
- path/to/file.ts — [what to change]

## Acceptance criteria
- [specific, testable condition]

## Context
[Architecture decisions from Opus analysis]
[Existing patterns in the codebase]

## Constraints
- Match existing code style
- No new dependencies unless approved
- If blocked, return blocked status with reason — do NOT guess

## Return
Structured report: files changed, what was done, any deviations.
  `
})
```

### Phase 3 — Haiku Mechanics (delegate via Agent tool)

For mechanical, rule-based tasks with zero ambiguity:

```javascript
Agent({
  model: "haiku",                     // claude-haiku-4-5-20251001
  description: "Mechanical: [task]",
  prompt: `
## Task
[Single, unambiguous instruction]

## Files
- path/to/file.ts — [exact what to do]

## Rule
[The explicit rule to apply — no judgment needed]

## Return
List of changes made. Nothing else.
  `
})
```

**Haiku task checklist** — ALL must be true before routing to Haiku:
- [ ] Could a regex solve it? (almost)
- [ ] Zero business logic involved
- [ ] Output is deterministic given the input
- [ ] No need to read/understand surrounding context
- [ ] Failure is immediately obvious and cheap to fix

**Haiku task examples:**
- Add missing imports
- Rename variables/methods across files
- Generate interfaces/types from a JSON structure
- Write boilerplate (DTOs, getters, constructors) from a template
- Sort/organize barrel file exports
- Translate comments to another language
- Add logging statements at specified locations
- Apply a naming convention mechanically
- Generate unit tests for pure functions already written

### Parallel execution

Independent tasks of the same tier can be launched in parallel in a **single message**:

```
Message N:
  Agent({ model: "sonnet", prompt: "Implement auth guard..." })
  Agent({ model: "sonnet", prompt: "Implement user service..." })
  Agent({ model: "haiku",  prompt: "Add imports to 3 files..." })
  Agent({ model: "haiku",  prompt: "Generate DTOs from schema..." })
```

Wait for all to complete before proceeding to dependent tasks.

## Context Passing Rules

All sub-agents start with **zero context**. Opus must include in every prompt:

| What to include | Sonnet | Haiku |
|----------------|--------|-------|
| Exact file paths | Required | Required |
| Architecture decisions | Required | Not needed |
| Existing patterns | Required | Not needed |
| Acceptance criteria | Required | Required |
| The rule to apply | — | Required |
| What NOT to change | Required | Required |

Never say "explore the codebase and figure it out" — that's Opus work, already done.

## Routing Decision Tree

```
New task arrives
│
├── Requires understanding/planning/design?
│   ├── Analysis: scope, architecture, decisions → Opus inline
│   ├── Frontend design: components, state, data flow → Opus inline
│   ├── Backend design: API, modules, schema, middleware → Opus inline
│   └── Has clear task breakdown? → classify and delegate (Phase 2/3)
│
├── Implementation with logic/judgment? → Sonnet (Phase 2)
│
└── Mechanical, zero-ambiguity, rule-based? → Haiku (Phase 3)
```

## Engram Integration

After Opus analysis, save decisions before delegating:

```
mem_save({
  title: "Architecture decision for [feature]",
  type: "decision",
  topic_key: "orchestrator/[feature]/analysis",
  content: "What: ... Why: ... Where: ..."
})
```

Include the `topic_key` in sub-agent prompts so they can retrieve full context:
```
Prior analysis: mem_get_observation(id from mem_search("orchestrator/[feature]/analysis"))
```

## Anti-Patterns

- **DO NOT** use `subagent_type: "fork"` for any sub-agent — fork inherits Opus model
- **DO NOT** delegate analysis or design (frontend/backend) to Sonnet or Haiku
- **DO NOT** route tasks with business logic or judgment to Haiku — wrong tier
- **DO NOT** send sub-agents to "explore and figure it out" — pre-resolve all paths in Opus
- **DO NOT** run independent agents sequentially — parallelize within the same tier
- **DO NOT** omit acceptance criteria from any executor prompt
