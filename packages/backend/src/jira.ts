import { z } from "zod";

const namedSchema = z.object({ name: z.string().optional() });

const personSchema = z.object({ displayName: z.string().optional() });

export const adfNodeSchema = z.object({
  attrs: z
    .object({
      href: z.string().optional(),
      language: z.string().optional(),
      level: z.number().int().nonnegative().optional(),
      url: z.string().optional(),
    })
    .optional(),
  get content() {
    return z.array(adfNodeSchema).optional();
  },
  marks: z
    .array(
      z.object({
        attrs: z.object({ href: z.string().optional() }).optional(),
        type: z.string(),
      })
    )
    .optional(),
  text: z.string().optional(),
  type: z.string().optional(),
});

export type AdfNode = z.infer<typeof adfNodeSchema>;

const attachmentSchema = z.object({
  content: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  size: z.number(),
});

const metadataFieldsSchema = z.object({
  created: z.string(),
  issuetype: namedSchema.nullish(),
  reporter: personSchema.nullish(),
  status: namedSchema.nullish(),
  versions: z.array(namedSchema).nullish(),
});

export const jiraIssueMetadataSchema = z.object({
  fields: metadataFieldsSchema,
});

export const jiraSearchResponseSchema = z.object({
  isLast: z.boolean(),
  issues: z.array(
    z.object({
      key: z.string(),
      fields: metadataFieldsSchema
        .omit({ reporter: true })
        .extend({ summary: z.string() }),
    })
  ),
  nextPageToken: z.string().optional(),
});

export const jiraProjectStatusesSchema = z.array(
  z.object({
    name: z.string(),
    statuses: z.array(z.object({ name: z.string() })),
  })
);

export const jiraComponentsSchema = z.array(z.object({ name: z.string() }));

export const jiraIssueDetailsSchema = z.object({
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
  key: z.string(),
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
  key: z.string(),
});

export type JiraIssue = z.infer<typeof jiraAgentIssueSchema>;
