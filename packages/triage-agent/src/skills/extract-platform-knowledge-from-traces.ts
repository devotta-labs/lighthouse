import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `# Extract platform knowledge from traces

Use agent traces to find facts about the DHIS2 platform or an app. A good skill
point prevents an incorrect conclusion that can occur again. Do not include a
point only because an error occurred.

## Knowledge to include

Include a point only if it has these four parts:

- An app or platform has a hidden behavior.
- The behavior causes a result that appears to have a different meaning.
- The agent can interpret the result incorrectly.
- A check or an action can prevent the incorrect conclusion.

The point must describe normal app or platform behavior, not the defect that the
ticket asks the agent to test. It must be useful in a different ticket with
different test data. Evidence must support the point, and the applicable
condition must be clear. The behavior must be specific to DHIS2 or one of its
apps. Standard HTTP, browser, operating system, or debugging knowledge does not
qualify by itself. It can qualify when DHIS2 uses it in a way that creates a
recurring incorrect conclusion across apps.

The misleading result must occur during normal app testing. Never include a
selector, iframe, DOM, page-context, route-selection, browser-automation, or
other agent-tool limitation. It is agent-tooling knowledge even when app
architecture causes it.

One trace can support a candidate point. Tests on several versions in one trace
can show the scope of a behavior. They do not show that the behavior has caused
incorrect conclusions in several tickets. Several failed recovery actions in
one session are also one observation, not repeated evidence.

The missing knowledge must cause at least four unnecessary tool calls in the
trace. Count only calls that the agent would not make if it knew the point
before the task. Do not count calls required to reproduce the ticket, test the
version matrix, verify the final result, collect evidence, or report the result.

State the durable rule and the preventive action. Remove ticket names, test
data, object identifiers, and reproduction details. Include an exact version,
URL, or API path only when it defines a necessary and stable condition.
Include only the minimum fact needed for the preventive action. Do not combine
separate claims in one point.

Each point must fit this form:

> Because X has a hidden behavior, Y can look like Z. Do A before concluding Z.

Reject the point if it needs more than one behavior, misleading result, or
preventive action.

Two types of knowledge can qualify:

- **Technical or behavioral facts:** Examples include metadata cache behavior,
  analytics data updates, default filters, browser downloads, and differences
  between an API and the UI.
- **Product lineage facts:** Examples include a new app that replaces an old
  app and an app name that changes.

For example, \`/api/apps\` can omit a bundled legacy app. App Management can
still show the app. Thus, API absence does not always mean that the app is not
installed.

For example, Capture replaces Tracker Capture. Check Capture before you decide
that an old Tracker Capture issue is current.

Use these questions:

> If the agent knew this point before the task, would it change how the agent
> tests the issue?
>
> Would it prevent the same incorrect conclusion in another task?
>
> Is it still useful after all ticket-specific details are removed?

## Knowledge to reject

Do not include:

- A navigation, click, or tool error that occurs one time.
- A browser automation detail, selector, iframe, DOM structure, page context,
  or route-selection detail.
- An error that the agent immediately identifies and corrects.
- The defect or symptom that the ticket asks the agent to test, even when the
  agent observes it on several versions.
- Data, configuration, or test steps that apply to only one ticket.
- A test setup step, unless it states a stable product rule that can create the
  same misleading result in other tickets.
- General advice to check permissions, reload the page, or examine the network.
- Standard protocol behavior or a generic verification step with no
  DHIS2-specific consequence.
- A symptom with no underlying rule or corrective action.
- A temporary UI detail that is likely to change.
- A workaround that does not explain when it is necessary.
- An assumption from one failed attempt.
- A point that caused fewer than four unnecessary tool calls.
- A possible or low-confidence rule when the trace does not establish its
  cause or condition. Do not include it with a caveat.
- A fact that is already in a platform knowledge skill.
- A narrower example of a fact in a platform knowledge skill when the existing
  action already prevents the same incorrect conclusion.
- An edge case, alternate action, or contradiction for behavior that a platform
  knowledge skill already covers, when only one trace supports the change.`;

export const extractPlatformKnowledgeFromTracesSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Load this before you review agent traces. Use it to find shared or app-specific knowledge for a Platform knowledge skill.",
  name: "extract-platform-knowledge-from-traces",
};
