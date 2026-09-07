import { z } from "zod";

export const TRIAGE_RESULT_JSON_SCHEMA_PATH = "/tmp/triage-result.schema.json";

export const TRIAGE_RESULT_FORMATTING =
  "Use bold only for the opening conclusion and exceptionally important findings. Keep routine UI labels, control names, dates, settings, and reproduction steps in plain text. Use Markdown headings for section titles and inline code for exact technical evidence.";

const checkSchema = z.object({
  dhis2Version: z
    .string()
    .describe(
      'The DHIS2 version line this check ran against, e.g. "2.44 (dev)", "2.43", "2.42", "2.41".'
    ),
  apps: z
    .array(
      z.object({
        id: z.string().describe('App id, e.g. "capture".'),
        version: z
          .string()
          .describe(
            "The exact app version that was tested, as reported by the instance."
          ),
      })
    )
    .describe(
      "The apps involved in this check with the exact versions tested. Empty for API-only checks."
    ),
  verdict: z
    .enum(["reproduced", "notReproduced", "skipped"])
    .describe(
      "reproduced = the bug was observed on this version. notReproduced = the steps ran to completion and the bug was not observed. skipped = the check was not executed; details must say why, e.g. the feature does not exist on this version, or something prevented the check from running."
    ),
  details: z
    .string()
    .describe(
      `Markdown with two sections. '### Observed': concrete observations only — exact error messages, response codes, observed vs expected values — plain language first, evidence after; no speculation about causes. '### Environment': two-column markdown table (component, version) with the DHIS2 version and revision, the exact app versions tested, and the Global Shell version. Write the prose in ASD-STE100 Simplified Technical English: short sentences, active voice, simple words; keep technical terms and evidence exact. ${TRIAGE_RESULT_FORMATTING}`
    ),
});

export const triageResultSchema = z.object({
  overallVerdict: z
    .enum(["reproduced", "notReproducible", "needsHuman"])
    .describe(
      "reproduced = observed on at least one version. notReproducible = every applicable check came back clean; checks skipped because the feature does not exist on that version do not count against this. needsHuman = the evidence is inconclusive, or a version was skipped for any reason other than the feature not existing there."
    ),
  summary: z
    .string()
    .describe(
      `Markdown: a bold one-line plain-language conclusion, a short factual overview of what was observed across versions, then one '### Steps to reproduce' section with portable steps. State facts and observations only; do not infer root causes or guess at explanations. Write the prose in ASD-STE100 Simplified Technical English: short sentences, active voice, simple words; keep technical terms and evidence exact. ${TRIAGE_RESULT_FORMATTING}`
    ),
  checks: z
    .array(checkSchema)
    .describe("One entry per DHIS2 version tested, newest first."),
});

export type TriageResult = z.infer<typeof triageResultSchema>;

export const TRIAGE_RESULT_JSON_SCHEMA = `${JSON.stringify(
  z.toJSONSchema(triageResultSchema, { target: "draft-7" }),
  null,
  2
)}\n`;
