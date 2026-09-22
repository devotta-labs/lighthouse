"use client";

import { convexAction } from "@convex-dev/react-query";
import { ArrowSquareOutIcon, PaperclipIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useConvexAuth } from "convex/react";
import DOMPurify from "dompurify";

const richText = cn(
  "text-sm leading-relaxed break-words",
  "[&_a:hover]:text-foreground [&_a]:underline [&_a]:underline-offset-2",
  "[&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_h1]:mt-4 [&_h1]:text-sm [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:text-sm [&_h3]:font-medium",
  "[&_pre]:bg-muted/50 [&_.panel]:border-none [&_code]:font-mono [&_code]:text-xs [&_pre]:mt-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs",
  "[&_.jira-issue-macro]:bg-muted [&_.jira-issue-macro]:inline-flex [&_.jira-issue-macro]:items-center [&_.jira-issue-macro]:gap-1.5 [&_.jira-issue-macro]:rounded-md [&_.jira-issue-macro]:px-1.5 [&_.jira-issue-macro]:py-0.5 [&_.jira-issue-macro]:align-middle [&_.jira-issue-macro]:text-xs",
  "[&_a.jira-issue-macro-key]:font-medium [&_a.jira-issue-macro-key]:no-underline [&_a.jira-issue-macro-key:hover]:underline",
  "[&_.aui-lozenge]:text-muted-foreground",
  "[&_img]:max-w-full [&_img.icon]:inline [&_img.icon]:align-text-bottom [&_img:not(.icon)]:my-2 [&_img:not(.icon)]:rounded-md [&_img:not(.icon)]:border",
  "[&_blockquote]:text-muted-foreground [&_blockquote]:mt-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3",
  "[&_table]:mt-2 [&_table]:border-collapse [&_td]:border [&_td]:p-1.5 [&_th]:border [&_th]:p-1.5"
);

const sanitize = (html: string) =>
  DOMPurify.sanitize(html, { ADD_ATTR: ["target"] });

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const formatSize = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const MetaRow = ({ label, value }: { label: string; value: string }) => (
  <div>
    <div className="text-muted-foreground text-xs">{label}</div>
    <div className="mt-0.5 text-sm">{value}</div>
  </div>
);

export const IssueDialog = ({
  jiraKey,
  imported,
  importing,
  onImport,
  onOpenChange,
}: {
  jiraKey: string | null;
  imported: boolean;
  importing: boolean;
  onImport: () => void;
  onOpenChange: (open: boolean) => void;
}) => {
  const { isAuthenticated } = useConvexAuth();

  const { data: details, isPending } = useQuery({
    ...convexAction(api.jira.issueDetails, { jiraKey: jiraKey ?? "" }),
    enabled: isAuthenticated && jiraKey !== null,
  });

  return (
    <Dialog onOpenChange={onOpenChange} open={jiraKey !== null}>
      <DialogContent
        appearance="issue"
        className="flex max-h-[85vh] flex-col overflow-hidden sm:max-w-4xl"
      >
        {isPending || !details ? (
          <div className="p-6">
            <DialogTitle className="sr-only">Loading ticket</DialogTitle>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-3 h-6 w-2/3" />
            <Skeleton className="mt-6 h-32" />
          </div>
        ) : (
          <div className="flex min-h-96 w-full min-w-0 flex-1 overflow-hidden">
            <article className="min-w-0 flex-1 overflow-y-auto p-6">
              <div className="text-muted-foreground font-mono text-xs">
                {details.jiraKey}
              </div>
              <DialogTitle appearance="issue" className="mt-1">
                {details.summary}
              </DialogTitle>
              {details.descriptionHtml ? (
                <div
                  className={cn("mt-4", richText)}
                  dangerouslySetInnerHTML={{
                    __html: sanitize(details.descriptionHtml),
                  }}
                />
              ) : (
                <p className="text-muted-foreground mt-4 text-sm">
                  No description.
                </p>
              )}
              {details.attachments.length > 0 && (
                <section className="mt-6">
                  <h3 className="text-muted-foreground text-xs font-medium">
                    Attachments
                  </h3>
                  <ul className="mt-2 space-y-1">
                    {details.attachments.map((attachment) => (
                      <li key={attachment.url}>
                        <a
                          className="inline-flex items-center gap-1.5 text-sm hover:underline"
                          href={
                            attachment.mimeType.startsWith("image/")
                              ? `/attachment?url=${encodeURIComponent(attachment.url)}&name=${encodeURIComponent(attachment.fileName)}`
                              : attachment.url
                          }
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <PaperclipIcon className="text-muted-foreground size-3.5" />
                          {attachment.fileName}
                          <span className="text-muted-foreground text-xs">
                            {formatSize(attachment.size)}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {details.comments.length > 0 && (
                <section className="mt-6 border-t pt-4">
                  <h3 className="text-muted-foreground text-xs font-medium">
                    Comments ({details.comments.length})
                  </h3>
                  <ul className="mt-3 space-y-4">
                    {details.comments.map((comment) => (
                      <li key={`${comment.author}-${comment.createdAt}`}>
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-medium">
                            {comment.author}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {formatDate(comment.createdAt)}
                          </span>
                        </div>
                        <div
                          className={cn("mt-1", richText)}
                          dangerouslySetInnerHTML={{
                            __html: sanitize(comment.bodyHtml),
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </article>
            <aside className="bg-muted/30 flex w-60 shrink-0 flex-col gap-5 overflow-y-auto border-l p-4 pt-10">
              {imported ? (
                <Button disabled variant="outline">
                  Imported
                </Button>
              ) : (
                <Button disabled={importing} onClick={onImport}>
                  {importing ? "Importing…" : "Import"}
                </Button>
              )}
              {details.status && (
                <MetaRow label="Status" value={details.status} />
              )}
              {details.reporter && (
                <MetaRow label="Reporter" value={details.reporter} />
              )}
              <MetaRow label="Created" value={formatDate(details.createdAt)} />
              {details.affectedVersions.length > 0 && (
                <MetaRow
                  label="Affected versions"
                  value={details.affectedVersions.join(", ")}
                />
              )}
              <a
                className="text-muted-foreground hover:text-foreground mt-auto inline-flex items-center gap-1.5 text-xs"
                href={details.jiraUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ArrowSquareOutIcon className="size-3.5" />
                Open in Jira
              </a>
            </aside>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
