# DHIS2 Software Factory

An app where team members triage DHIS2 tickets with AI agents. Agents draw on a curated set of skills developed in this repository.

## Language

### Skills

**Skill**: A unit of agent capability authored in this repository and registered in the skill registry. _Avoid_: developer-installed skills, plugin skills (never part of the product)

**Skill registry**: The single source of truth listing every skill together with its category; all agent skill sets derive from it. _Avoid_: skill list, skills index

**Category**: The only grouping of skills — exactly two: **Agent** and **Platform**. Agent contains tooling and research skills; Platform contains one shared DHIS2 platform skill and app-specific skills. A category describes what kind of capability a skill is, never which agent uses it. _Avoid_: tag, group, agent membership

**Skills page**: A read-only page for signed-in team members showing the registered skills grouped by category, always reflecting the currently deployed build. It shows the capabilities available in the system, never which agent uses them. _Avoid_: skills admin, skills editor

### Triage

**Ticket dashboard**: The page for a single imported ticket, where a triager sees its state and acts on it. _Avoid_: ticket detail page, dashboard (alone — the board is a different page)

**Ticket timeline**: The chronological progression of one ticket shown on its dashboard: imported, every triage run with its outcome, and status changes such as moved to done. _Avoid_: activity feed, history

**Ticket event**: One append-only record of something that happened to a ticket; the timeline renders from these. _Avoid_: audit log entry, status change (an event is broader)

**Verifier**: The agent that runs before the triage agent, assessing whether a ticket is of high enough quality to triage and researching existing documentation and related items, ending in a structured verdict. _Avoid_: validation agent, verifier agent, intake agent, screening agent

**Gate**: The verifier's pass-or-fail call on whether triage proceeds, set deliberately low so only clearly inadequate tickets fail — when in doubt, it passes. _Avoid_: quality check, validation

**Gated**: The outcome of a run stopped after the verifier stage because the gate failed. The run itself succeeded — gating is a verdict, not an execution failure — and the ticket moves to needs human. _Avoid_: blocked, rejected, failed (an execution outcome, not a gate outcome)

**Verifier verdict**: The verifier's structured output for one run: the gate outcome, a one-line summary, a short rationale covering anything missing from the ticket, the related items, and the sources consulted. Far briefer than the run report. _Avoid_: verifier result, verifier report, validation result

**Related item**: A ticket, community post, branch, pull request, commit, or other useful reference carried on the verifier verdict. For new runs, potential duplicates are other Jira tickets categorized as A (matching report, probably a duplicate), B (incomplete evidence), or C (conflicting evidence). B and C explain what prevents an A conclusion; C takes precedence when evidence is both missing and conflicting. Related items are categorized by contribution as A (direct context), B (closely related experience), or C (relevant guidance), primarily drawing on CoP posts and documentation. Each must add a concrete source-supported fact this ticket lacks; speculative usefulness, general overlap, and empty backlinks are omitted. Source type alone does not determine placement. Each item explains the evidence and material differences or uncertainty. Letters categorize the relationship, not a confirmed duplicate, cause, or fix. Historical verdicts retain their confidence labels and original placement. See `docs/verifier-reference-grading.md`. _Avoid_: duplicate (unconfirmed until a human judges it), duplicate candidate (too narrow for the collection)

**Source**: A citable reference the verifier leaned on for its verdict — a docs page, community thread, Jira ticket, or code reference — listed on the verdict by title and link. Sources includes every reference that materially informed the assessment, including references also displayed in Potential duplicates or Related; it is ungraded and is not a search history. _Avoid_: documentation finding, citation

**Skip verifier**: The human choice, available on any manual rerun, to leave out the verifier stage entirely — the run goes straight to triage and carries no verdict. The usual answer to a failed gate; the gated verdict stays on the earlier run. Independent of the rerun note. _Avoid_: triage anyway, gate override, advisory gate (the verifier never runs, so there is no gate to override)

**Rerun note**: The optional explanation a human can give when starting any run after a ticket's first, shown on the run dashboard and given to the agents of every stage that runs. Doubles as feedback for improving the system. Independent of the skip-verifier choice. _Avoid_: harness feedback (a different, agent-authored concept)

**Needs human**: The ticket status meaning a human must look at the ticket before it progresses — whether because triage was inconclusive or because the run was gated. What the human validates is theirs to judge; the status never encodes it. _Avoid_: needs info, gated (a run outcome, not a ticket status)

**Run timeline**: A vertical step-by-step view of one run's progression, start to finish, shown on the ticket dashboard; completed steps open their detailed output. Distinct from the ticket timeline. _Avoid_: ticket timeline (a different concept), run status widget, progress widget

**Stage**: One agent's portion of a run — two at most, in order: verifier, then triage. Either can be skipped: triage when the gate fails, the verifier when a rerun skips it. _Avoid_: phase, step (a run timeline entry, not a stage)

**Run dashboard**: The page for a single run, where a triager sees the verifier's verdict, the run report, and the way into each stage's transcript. _Avoid_: run detail page, run page

**Run report**: The presentation of one run's triage result — overall verdict, summary, per-version checks, artifacts — shown on the run dashboard, made for the triager to grasp what the agent did and concluded. _Avoid_: triage result, last run report

**Run transcript**: The live stream of what an agent did during one stage of a run, each stage on its own page. Distinct from the run report. _Avoid_: run log

**Imported**: The birth of a ticket — created from Jira, opening in the open status. _Avoid_: created, synced
