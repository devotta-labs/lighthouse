import { z } from "zod";

const namedSchema = z.object({ name: z.string().optional() });
const personSchema = z.object({ displayName: z.string().optional() });

export const adfNodeSchema = z.object({
  attrs: z
    .object({
      level: z.number().int().nonnegative().optional(),
      language: z.string().optional(),
      href: z.string().optional(),
      url: z.string().optional(),
    })
    .optional(),
  get content() {
    return z.array(adfNodeSchema).optional();
  },
  marks: z
    .array(
      z.object({
        type: z.string(),
        attrs: z.object({ href: z.string().optional() }).optional(),
      })
    )
    .optional(),
  text: z.string().optional(),
  type: z.string().optional(),
});
export type AdfNode = z.infer<typeof adfNodeSchema>;

const attachmentSchema = z.object({
  filename: z.string(),
  mimeType: z.string(),
  size: z.number(),
  content: z.string(),
});

const metadataFieldsSchema = z.object({
  created: z.string(),
  status: namedSchema.nullish(),
  issuetype: namedSchema.nullish(),
  reporter: personSchema.nullish(),
  versions: z.array(namedSchema).nullish(),
});

export const jiraIssueMetadataSchema = z.object({
  fields: metadataFieldsSchema,
});
export const jiraSearchResponseSchema = z.object({
  isLast: z.boolean(),
  nextPageToken: z.string().optional(),
  issues: z.array(
    z.object({
      key: z.string(),
      fields: metadataFieldsSchema
        .omit({ reporter: true })
        .extend({ summary: z.string() }),
    })
  ),
});
export const jiraProjectStatusesSchema = z.array(
  z.object({
    name: z.string(),
    statuses: z.array(z.object({ name: z.string() })),
  })
);
export const jiraComponentsSchema = z.array(z.object({ name: z.string() }));

export const jiraIssueDetailsSchema = z.object({
  key: z.string(),
  fields: metadataFieldsSchema.extend({
    summary: z.string(),
    attachment: z.array(attachmentSchema).nullish(),
    comment: z
      .object({
        comments: z.array(
          z.object({
            author: personSchema.nullish(),
            created: z.string(),
          })
        ),
      })
      .nullish(),
  }),
  renderedFields: z
    .object({
      description: z.string().nullish(),
      comment: z
        .object({ comments: z.array(z.object({ body: z.string().nullish() })) })
        .nullish(),
    })
    .nullish(),
});

export const jiraAgentIssueSchema = z.object({
  key: z.string(),
  fields: z.object({
    summary: z.string(),
    description: adfNodeSchema.nullish(),
    issuetype: namedSchema.nullish(),
    versions: z.array(namedSchema).nullish(),
    attachment: z.array(attachmentSchema).nullish(),
    comment: z
      .object({
        comments: z
          .array(
            z.object({
              author: personSchema.nullish(),
              body: adfNodeSchema.nullish(),
            })
          )
          .optional(),
      })
      .nullish(),
  }),
});
export type JiraIssue = z.infer<typeof jiraAgentIssueSchema>;
