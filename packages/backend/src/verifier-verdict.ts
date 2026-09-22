import { z } from "zod";

import {
  JIRA_ISSUE_URL_PATTERN,
  jiraIssueKey,
  VERIFIER_RUBRIC_VERSION,
} from "./verifier-rubric";

const referenceFields = {
  rationale: z
    .string()
    .trim()
    .min(1)
    .describe(
      "At most two short ASD-STE100 sentences and 40 words. State the matching evidence, any material difference or uncertainty, and the practical use. Choose the category that best explains these facts. For potential duplicates, state the concrete basis for suspecting the same problem."
    ),
  snippet: z
    .string()
    .optional()
    .describe("The shortest useful source extract."),
  title: z.string().trim().min(1),
  url: z.url(),
};

const jiraReferenceFields = {
  source: z.literal("jira"),
  url: z
    .url()
    .regex(JIRA_ISSUE_URL_PATTERN)
    .describe(
      "Canonical https://dhis2.atlassian.net/browse/KEY URL of another Jira ticket whose contents you read. Never a community post or the current ticket."
    ),
};

const duplicateFields = {
  ...referenceFields,
  ...jiraReferenceFields,
  relation: z.literal("potential_duplicate"),
};

const relatedFields = {
  ...referenceFields,
  grade: z.enum(["A", "B", "C"]),
  relation: z
    .literal("related")
    .describe(
      "Include only source-supported context adding a concrete fact this ticket lacks. Explain the documented connection, contribution, and important limitation in rationale. Omit speculative usefulness, general topic overlap, and empty backlinks. Categories describe the contribution independently of source type."
    ),
};

export const gradedRelatedItemSchema = z.union([
  z.object({ ...duplicateFields, grade: z.literal("A") }),
  z.object({
    ...duplicateFields,
    grade: z.literal("B"),
    missingEvidence: z
      .string()
      .trim()
      .min(1)
      .describe(
        "The missing information that prevents a probable-duplicate conclusion, and which report lacks it. If material conflicting evidence also exists, choose C instead."
      ),
  }),
  z.object({
    ...duplicateFields,
    conflictingEvidence: z
      .string()
      .trim()
      .min(1)
      .describe(
        "The material differences or conflicting claims that prevent an A conclusion. Explain what remains unresolved, including missing information when relevant. A confirmed separate defect belongs in Related."
      ),
    grade: z.literal("C"),
  }),
  z.object({
    ...relatedFields,
    ...jiraReferenceFields,
  }),
  z.object({
    ...relatedFields,
    source: z.enum(["community", "other"]),
  }),
]);

export const gradedVerifierVerdictSchema = z.object({
  gate: z
    .enum(["passed", "failed"])
    .describe(
      "Pass unless the ticket is clearly too incomplete to attempt. When in doubt, pass."
    ),
  rationale: z
    .string()
    .describe(
      "Two or three short ASD-STE100 sentences of at most 60 words total. Give the decisive evidence and only missing information that materially limits reproduction."
    ),
  relatedItems: z.array(gradedRelatedItemSchema),
  rubricVersion: z.literal(VERIFIER_RUBRIC_VERSION),
  sources: z
    .array(z.object({ title: z.string(), url: z.url() }))
    .describe(
      "Every reference that materially informed the assessment, including references also listed in relatedItems. Not every visited page or search result."
    ),
  summary: z
    .string()
    .describe(
      "One direct ASD-STE100 Simplified Technical English sentence of at most 25 words that explains the gate."
    ),
});

const referenceIdentity = (value: string): string => {
  const url = new URL(value);
  url.hash = "";

  return jiraIssueKey(value) ?? url.href;
};

export const validateGradedVerifierVerdict = (
  // eslint-disable-next-line anti-slop/no-unknown-parameters -- This validator is the I/O boundary and parses the input before accessing it.
  value: unknown,
  currentJiraKey: string
) => {
  const verdict = gradedVerifierVerdictSchema.parse(value);

  const sources = new Set(
    verdict.sources.map((source) => referenceIdentity(source.url))
  );

  const seen = new Set<string>();

  for (const item of verdict.relatedItems) {
    const issueKey = jiraIssueKey(item.url);

    if (issueKey === currentJiraKey) {
      throw new Error("The current Jira ticket belongs only in Sources.");
    }

    const reference = referenceIdentity(item.url);

    if (seen.has(reference)) {
      throw new Error(
        "List each reference only once across Potential duplicates and Related."
      );
    }

    seen.add(reference);
  }

  for (const item of verdict.relatedItems) {
    if (!sources.has(referenceIdentity(item.url))) {
      throw new Error(`Include the reference in Sources: ${item.url}`);
    }
  }

  return verdict;
};
