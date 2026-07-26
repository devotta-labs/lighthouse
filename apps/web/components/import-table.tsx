"use client"

import { useEffect, useRef, useState } from "react"
import {
  convexAction,
  convexQuery,
  useConvexMutation,
} from "@convex-dev/react-query"
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query"
import { useAction } from "convex/react"
import { api } from "@workspace/backend/convex/_generated/api"
import { Button } from "@workspace/ui/components/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@workspace/ui/components/combobox"
import { Input } from "@workspace/ui/components/input"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

import { IssueDialog } from "@/components/issue-dialog"

function useDebounced(value: string, delayMs: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timeout)
  }, [value, delayMs])
  return debounced
}

function useInfiniteScroll(
  hasNextPage: boolean,
  isFetchingNextPage: boolean,
  fetchNextPage: () => void
) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasNextPage || isFetchingNextPage) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) fetchNextPage()
      },
      { rootMargin: "200px" }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  return sentinelRef
}

function FilterSelect({
  label,
  values,
  onChange,
  options,
  contentClassName,
}: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  options: string[] | undefined
  contentClassName?: string
}) {
  const selection =
    values.length === 0
      ? "All"
      : values.length <= 2
        ? values.join(", ")
        : `${values.length} selected`
  return (
    <Combobox
      multiple
      items={options ?? []}
      value={values}
      onValueChange={(next) => onChange(next as string[])}
    >
      <ComboboxTrigger className="flex h-7 w-fit items-center justify-between gap-1.5 rounded-none border border-input bg-transparent py-2 pr-2 pl-2.5 text-xs whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50">
        <span className="line-clamp-1 max-w-56 text-left">
          <span className="text-muted-foreground">{label}:</span> {selection}
        </span>
      </ComboboxTrigger>
      <ComboboxContent className={cn("min-w-52", contentClassName)}>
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
  )
}

export function ImportTable() {
  const [searchText, setSearchText] = useState("")
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [issueTypes, setIssueTypes] = useState<string[]>(["Bug"])
  const [statuses, setStatuses] = useState<string[]>(["Open", "To do"])
  const [components, setComponents] = useState<string[]>([])
  const debouncedSearch = useDebounced(searchText, 300)

  const { data: filterOptions } = useQuery(
    convexAction(api.jira.filterOptions, {})
  )

  const searchIssues = useAction(api.jira.searchIssues)
  const { data, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: [
        "jiraIssues",
        debouncedSearch,
        issueTypes,
        statuses,
        components,
      ],
      queryFn: ({ pageParam }) =>
        searchIssues({
          searchText: debouncedSearch || undefined,
          issueTypes: issueTypes.length ? issueTypes : undefined,
          statuses: statuses.length ? statuses : undefined,
          components: components.length ? components : undefined,
          nextPageToken: pageParam,
        }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage) => lastPage.nextPageToken,
    })
  const issues = data?.pages.flatMap((page) => page.issues) ?? []

  const sentinelRef = useInfiniteScroll(
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage
  )

  const { data: tickets } = useQuery(convexQuery(api.tickets.board, {}))
  const importedKeys = new Set(tickets?.map((ticket) => ticket.jiraKey))

  const importTicket = useMutation({
    mutationFn: useConvexMutation(api.tickets.importFromJira),
  })

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Search issues…"
          className="max-w-sm"
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Type"
            values={issueTypes}
            onChange={setIssueTypes}
            options={filterOptions?.issueTypes}
          />
          <FilterSelect
            label="Status"
            values={statuses}
            onChange={setStatuses}
            options={filterOptions?.statuses}
          />
          <FilterSelect
            label="Component"
            values={components}
            onChange={setComponents}
            options={filterOptions?.components}
            contentClassName="w-80"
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
            {isPending ? (
              Array.from({ length: 8 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-5" />
                  </TableCell>
                </TableRow>
              ))
            ) : issues.length ? (
              issues.map((issue) => {
                const imported = importedKeys.has(issue.jiraKey)
                const importing =
                  importTicket.isPending &&
                  importTicket.variables?.jiraKey === issue.jiraKey
                return (
                  <TableRow key={issue.jiraKey}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setActiveKey(issue.jiraKey)}
                        className="cursor-pointer font-mono text-xs text-muted-foreground hover:text-foreground"
                      >
                        {issue.jiraKey}
                      </button>
                    </TableCell>
                    <TableCell className="max-w-md">
                      <button
                        type="button"
                        onClick={() => setActiveKey(issue.jiraKey)}
                        className="block w-full cursor-pointer truncate text-left text-sm font-medium hover:underline"
                      >
                        {issue.summary}
                      </button>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {issue.status ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {issue.affectedVersions.join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {new Date(issue.createdAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-right">
                      {imported ? (
                        <span className="text-xs text-muted-foreground">
                          Imported
                        </span>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={importing}
                          onClick={() =>
                            importTicket.mutate({
                              jiraKey: issue.jiraKey,
                              summary: issue.summary,
                              jiraUrl: issue.jiraUrl,
                              issueType: issue.issueType,
                            })
                          }
                        >
                          {importing ? "Importing…" : "Import"}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  No issues match your filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {hasNextPage && (
          <div
            ref={sentinelRef}
            className="flex justify-center p-3 text-xs text-muted-foreground"
          >
            {isFetchingNextPage ? "Loading more…" : ""}
          </div>
        )}
      </div>
      <IssueDialog
        jiraKey={activeKey}
        imported={activeKey !== null && importedKeys.has(activeKey)}
        importing={
          importTicket.isPending &&
          importTicket.variables?.jiraKey === activeKey
        }
        onImport={() => {
          const issue = issues.find((entry) => entry.jiraKey === activeKey)
          if (issue) {
            importTicket.mutate({
              jiraKey: issue.jiraKey,
              summary: issue.summary,
              jiraUrl: issue.jiraUrl,
              issueType: issue.issueType,
            })
          }
        }}
        onOpenChange={(open) => {
          if (!open) setActiveKey(null)
        }}
      />
    </div>
  )
}
