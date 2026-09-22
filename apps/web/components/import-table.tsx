"use client";

import {
  convexAction,
  convexQuery,
  useConvexMutation,
} from "@convex-dev/react-query";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@workspace/ui/components/combobox";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { useAction, useConvexAuth } from "convex/react";
import { useEffect, useRef, useState } from "react";

import { IssueDialog } from "@/components/issue-dialog";

const useDebounced = (value: string, delayMs: number) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);

    return () => clearTimeout(timeout);
  }, [value, delayMs]);

  return debounced;
};

const useInfiniteScroll = (
  hasNextPage: boolean,
  isFetchingNextPage: boolean,
  fetchNextPage: () => void
) => {
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (!(sentinel && hasNextPage) || isFetchingNextPage) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          fetchNextPage();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return sentinelRef;
};

const FilterSelect = ({
  label,
  values,
  onChange,
  options,
  wide,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: string[] | undefined;
  wide?: boolean;
}) => {
  const selection = (() => {
    if (values.length === 0) {
      return "All" as const;
    }

    if (values.length <= 2) {
      return values.join(", ");
    }

    return `${values.length} selected`;
  })();

  return (
    <Combobox
      items={options ?? []}
      multiple
      onValueChange={onChange}
      value={values}
    >
      <ComboboxTrigger
        appearance="filter"
        className="flex h-7 w-fit items-center justify-between whitespace-nowrap select-none"
      >
        <span className="line-clamp-1 max-w-56 text-left">
          <span className="text-muted-foreground">{label}:</span> {selection}
        </span>
      </ComboboxTrigger>
      <ComboboxContent className={wide ? "w-80 min-w-52" : "min-w-52"}>
        <ComboboxInput placeholder="Search…" showTrigger={false} />
        <ComboboxEmpty>No matches.</ComboboxEmpty>
        <ComboboxList>
          {(option: string) => (
            <ComboboxItem key={option} value={option}>
              {option}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};

export const ImportTable = () => {
  const { isAuthenticated } = useConvexAuth();
  const [searchText, setSearchText] = useState("");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [issueTypes, setIssueTypes] = useState<string[]>(["Bug"]);
  const [statuses, setStatuses] = useState<string[]>(["Open", "To do"]);
  const [components, setComponents] = useState<string[]>([]);
  const debouncedSearch = useDebounced(searchText, 300);

  const { data: filterOptions } = useQuery(
    convexAction(api.jira.filterOptions, isAuthenticated ? {} : "skip")
  );

  const searchIssues = useAction(api.jira.searchIssues);

  const { data, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      enabled: isAuthenticated,
      getNextPageParam: (lastPage) => lastPage.nextPageToken,
      initialPageParam: undefined,
      queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
        searchIssues({
          components: components.length ? components : undefined,
          issueTypes: issueTypes.length ? issueTypes : undefined,
          nextPageToken: pageParam,
          searchText: debouncedSearch || undefined,
          statuses: statuses.length ? statuses : undefined,
        }),
      queryKey: [
        "jiraIssues",
        debouncedSearch,
        issueTypes,
        statuses,
        components,
      ],
    });

  const issues = data?.pages.flatMap((page) => page.issues) ?? [];

  const sentinelRef = useInfiniteScroll(
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage
  );

  const { data: tickets } = useQuery(
    convexQuery(api.tickets.board, isAuthenticated ? {} : "skip")
  );

  const importedKeys = new Set(tickets?.map((ticket) => ticket.jiraKey));

  const importTicket = useMutation({
    mutationFn: useConvexMutation(api.tickets.importFromJira),
  });

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-sm"
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Search issues…"
          value={searchText}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Type"
            onChange={setIssueTypes}
            options={filterOptions?.issueTypes}
            values={issueTypes}
          />
          <FilterSelect
            label="Status"
            onChange={setStatuses}
            options={filterOptions?.statuses}
            values={statuses}
          />
          <FilterSelect
            wide
            label="Component"
            onChange={setComponents}
            options={filterOptions?.components}
            values={components}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32">Key</TableHead>
              <TableHead>Summary</TableHead>
              <TableHead className="w-28">Status</TableHead>
              <TableHead className="w-44">Affected versions</TableHead>
              <TableHead className="w-28">Created</TableHead>
              <TableHead className="w-28" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {Boolean(isPending) &&
              Array.from({ length: 8 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-5" />
                  </TableCell>
                </TableRow>
              ))}
            {!isPending &&
              Boolean(issues.length) &&
              issues.map((issue) => {
                const imported = importedKeys.has(issue.jiraKey);

                const importing =
                  importTicket.isPending &&
                  importTicket.variables?.jiraKey === issue.jiraKey;

                return (
                  <TableRow key={issue.jiraKey}>
                    <TableCell>
                      <button
                        className="text-muted-foreground hover:text-foreground cursor-pointer font-mono text-xs"
                        onClick={() => setActiveKey(issue.jiraKey)}
                        type="button"
                      >
                        {issue.jiraKey}
                      </button>
                    </TableCell>
                    <TableCell className="max-w-md">
                      <button
                        className="block w-full cursor-pointer truncate text-left text-sm font-medium hover:underline"
                        onClick={() => setActiveKey(issue.jiraKey)}
                        type="button"
                      >
                        {issue.summary}
                      </button>
                    </TableCell>
                    <TableCell appearance="muted">
                      {issue.status ?? "—"}
                    </TableCell>
                    <TableCell appearance="muted">
                      {issue.affectedVersions.join(", ") || "—"}
                    </TableCell>
                    <TableCell appearance="numeric">
                      {new Date(issue.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-right">
                      {imported ? (
                        <span className="text-muted-foreground text-xs">
                          Imported
                        </span>
                      ) : (
                        <Button
                          disabled={importing}
                          onClick={() =>
                            importTicket.mutate({
                              issueType: issue.issueType,
                              jiraKey: issue.jiraKey,
                              jiraUrl: issue.jiraUrl,
                              summary: issue.summary,
                            })
                          }
                          size="sm"
                          variant="outline"
                        >
                          {importing ? "Importing…" : "Import"}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            {!isPending && !issues.length && (
              <TableRow>
                <TableCell
                  appearance="empty"
                  className="text-center"
                  colSpan={6}
                >
                  No issues match your filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {hasNextPage && (
          <div
            className="text-muted-foreground flex justify-center p-3 text-xs"
            ref={sentinelRef}
          >
            {isFetchingNextPage ? "Loading more…" : ""}
          </div>
        )}
      </div>
      <IssueDialog
        imported={activeKey !== null && importedKeys.has(activeKey)}
        importing={
          importTicket.isPending &&
          importTicket.variables?.jiraKey === activeKey
        }
        jiraKey={activeKey}
        onImport={() => {
          const issue = issues.find((entry) => entry.jiraKey === activeKey);

          if (issue) {
            importTicket.mutate({
              issueType: issue.issueType,
              jiraKey: issue.jiraKey,
              jiraUrl: issue.jiraUrl,
              summary: issue.summary,
            });
          }
        }}
        onOpenChange={(open) => {
          if (!open) {
            setActiveKey(null);
          }
        }}
      />
    </div>
  );
};
