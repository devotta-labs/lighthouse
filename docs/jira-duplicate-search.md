# Jira Search Capabilities for Duplicate Detection

Status: research note, point-in-time investigation performed on 7 August 2026.
It is not an ADR and does not describe an implemented integration.

## Executive summary

The DHIS2 issue tracker is **Jira Cloud** at `https://dhis2.atlassian.net`
(`deploymentType: "Cloud"` per the live `serverInfo` endpoint; the legacy
`jira.dhis2.org` hostname is a 301 redirect to the Cloud site). All reads
needed for duplicate-candidate generation work **anonymously** — the same
zero-credential access the repo's existing client
(`packages/triage-agent/src/jira/client.ts`) already relies on. No Jira
credentials exist anywhere in this repo, and none are required for search.

What Jira Cloud search offers a duplicate hunter:

- JQL full-text search via the `~` operator over summary, description,
  environment, comments, and text custom fields (the `text` master field),
  with stemming, quoted-phrase matching, trailing wildcards, and boolean
  operators inside the query string.
- The current search endpoint is `GET/POST /rest/api/3/search/jql`
  ("enhanced search"). The old `/rest/api/3/search` was removed effective
  1 May 2025 and now returns `410 Gone` on this instance.
- Structured filters that text search lacks: `project`, `issuetype`,
  `status`/`statusCategory`, `created`/`updated` date ranges, `component`,
  `affectedVersion`.
- First-class duplicate-link traversal: the instance has a `Duplicate` link
  type (outward `duplicates`, inward `is duplicated by`), queryable through
  the `issuelinks` field on an issue, the `issueLinkType` JQL field, and the
  `linkedIssues()` JQL function.
- A cheap `approximate-count` endpoint to size a query before paginating.

What it does not offer:

- No relevance-ranked ordering. JQL `ORDER BY` accepts only concrete fields
  (`created`, `updated`, ...); there is no score. Worse, an invalid sort
  field such as `ORDER BY relevance` was observed to be silently tolerated
  rather than rejected.
- No native similarity or duplicate-detection REST API. All 420 paths in the
  official v3 OpenAPI document were checked; nothing similarity-shaped
  exists.
- No searching of remote-link targets: a CoP URL or a Jira key that appears
  only in an issue's remote links is invisible to `text ~`.

As with the Community of Practice (see
`docs/community-of-practice-search.md`), Jira search is a lexical candidate
generator, not a duplicate oracle. The recommended design is the same
bounded retrieval-and-reranking pipeline: a short query ladder of
discriminating terms, minimal-field pagination, duplicate-link expansion of
top candidates, and semantic reranking downstream.

## Investigation scope

The investigation combined:

- The repo's existing Jira usage:
  `packages/triage-agent/src/jira/client.ts` (base URL
  `https://dhis2.atlassian.net`, anonymous `fetch`, no auth headers, ADF
  description handling in `packages/triage-agent/src/jira/adf.ts`) and
  `packages/backend/convex/jira.ts` (anonymous reads of
  `/rest/api/3/issue/{key}`, `/rest/api/3/project/DHIS2/statuses`,
  `/rest/api/3/project/DHIS2/components`).
- A search for credentials: no `JIRA_*` environment variables exist in
  `apps/web/.env.local`, any `.env` file, or anywhere in the codebase. Every
  existing call is anonymous.
- Live read-only probing of `dhis2.atlassian.net` with no credentials
  (GET searches, GET issues, and the read-only `approximate-count` POST; no
  write operation was ever issued).
- Official Atlassian sources: the v3 REST API reference and its OpenAPI
  document, the `text ~` search-syntax documentation, the CHANGE-2046
  removal changelog, and the Jira Cloud rate-limiting documentation.

## Deployment type and public access

`jira.dhis2.org` is not a Jira Server/DC installation; it redirects:

```text
GET https://jira.dhis2.org/browse/DHIS2-1000
301 -> https://dhis2.atlassian.net/browse/DHIS2-1000
```

The Cloud deployment was confirmed live:

```http
GET https://dhis2.atlassian.net/rest/api/3/serverInfo
200 {"deploymentType":"Cloud","versionNumbers":[1001,0,0],...}
```

Anonymous search works because the DHIS2 project grants *Browse projects* to
anonymous users. The official endpoint documentation states "This operation
can be accessed anonymously", with results filtered to issues the caller can
browse ([issue search reference](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/);
the same statement appears in the [OpenAPI document](https://dac-static.atlassian.com/cloud/jira/platform/swagger-v3.v3.json),
whose `security` array for these operations includes the anonymous `{}`
scheme alongside `basicAuth` and `OAuth2 read:jira-work`).

If authenticated access is ever needed (private projects, higher rate-limit
standing), the options per the OpenAPI security declarations are:

- Basic auth with an Atlassian account email and API token.
- OAuth 2.0 with the classic `read:jira-work` scope (granular beta scopes:
  `read:issue-details:jira` and friends).

## The current search endpoint

Atlassian removed the long-standing `/rest/api/3/search` endpoint
(announced 2024-10-31, effective 2025-05-01 per the `x-changes` metadata in
the official OpenAPI document, changelog
[CHANGE-2046](https://developer.atlassian.com/changelog/#CHANGE-2046)).
Observed live:

```http
GET https://dhis2.atlassian.net/rest/api/3/search?jql=project%3DDHIS2
410 {"errorMessages":["The requested API has been removed. Please migrate
to the /rest/api/3/search/jql API. ..."]}
```

The replacement is enhanced search:

```http
GET /rest/api/3/search/jql
    ?jql=<bounded JQL>
    &maxResults=<n>
    &fields=<comma-separated>
    &nextPageToken=<token>
POST /rest/api/3/search/jql        (same parameters in a JSON body,
                                    for JQL too large for a query string)
POST /rest/api/3/search/approximate-count   {"jql": "<bounded JQL>"}
```

Documented behavior of `/search/jql` (OpenAPI document, GET operation):

- **Bounded JQL required**: "For performance reasons, this parameter
  requires a bounded query. A bounded query is a query with a search
  restriction." `order by key desc` alone is rejected; always include at
  least `project = DHIS2`.
- **`ORDER BY` is capped at 7 fields.**
- **`maxResults` defaults to 50.** "The greatest number of items returned
  per page is achieved when requesting `id` or `key` only. It returns max
  5000 issues." Observed live: `maxResults=5000&fields=id` returned 5,000
  issues; `maxResults=500&fields=summary` was silently capped at 100.
- **`fields` defaults to `id`.** Request only what ranking needs, e.g.
  `summary,issuetype,status,created,issuelinks`.
- **Pagination is token-based.** Responses carry `nextPageToken` and
  `isLast`; there is no `startAt` and no `total`. Use `approximate-count`
  when a count is needed.
- **The index is eventually consistent.** "Recent updates might not be
  immediately visible in the returned search results." The
  `reconcileIssues` parameter (max 50 issue ids) buys
  [read-after-write consistency](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/)
  for specific issues — relevant when searching immediately after ingesting
  a brand-new ticket.

A verbatim working anonymous request:

```bash
curl --fail --silent --get \
  'https://dhis2.atlassian.net/rest/api/3/search/jql' \
  --data-urlencode 'jql=project = DHIS2 AND text ~ "outlier table" ORDER BY created DESC' \
  --data-urlencode 'maxResults=25' \
  --data-urlencode 'fields=summary,issuetype,status,created'
```

Observed response shape: `{"issues":[{"id","key","self","fields":{...}}],
"nextPageToken":"...","isLast":false}`.

The count endpoint is also anonymous and useful as a pre-flight guard:

```bash
curl --fail --silent -X POST \
  'https://dhis2.atlassian.net/rest/api/3/search/approximate-count' \
  -H 'Content-Type: application/json' \
  -d '{"jql":"project = DHIS2 AND text ~ \"outlier\""}'
# {"count":155}
```

## Text search semantics

Per the official
[search syntax for text fields](https://support.atlassian.com/jira-software-cloud/docs/search-syntax-for-text-fields/)
documentation, with live confirmation on this instance:

- **Field coverage.** `text ~ X` searches all text fields. Confirmed live:
  `text ~ "outlier"` and
  `(summary ~ "outlier" OR description ~ "outlier" OR environment ~
  "outlier" OR comment ~ "outlier")` both returned an approximate count of
  155 in project DHIS2. Individual fields (`summary ~`, `description ~`,
  `comment ~`) can be targeted for precision passes.
- **Multiple unquoted terms AND together.** `text ~ "outlier table"`
  (two terms) counted 48; the exact phrase form
  `text ~ "\"outlier table\""` (escaped inner quotes) counted 18. Phrase
  search requires the escaped-inner-quote form in JQL.
- **Stemming is on by default** ("retrieve work items ... based on the
  'root' (or 'stem') forms of words"). Confirmed live: `summary ~ "render"`
  and `summary ~ "rendering"` both counted 144. Inflection variants are
  therefore free; hyphenation variants (`re-enroll` vs `reenroll`) are not
  and still need separate passes.
- **Wildcards**: trailing `*` works (`win*`); a `?` is converted to a
  trailing `*`. Leading wildcards are not supported.
- **Fuzzy (`~`), proximity, and boosting (`^`) operators are ignored** in
  Jira Cloud: "they will be ignored."
- **Boolean operators** `AND`/`OR`/`NOT`/`+`/`-` and parenthesized grouping
  work inside the quoted query string (all caps; a query must not start
  with `(`).
- **Stop words**: roughly 150 common English words are "ignored from the
  search index" — `"VSX will crash"` also matches "VSX will not crash".
  Never rely on negations or articles as discriminators.

### No relevance ordering

JQL has no relevance sort. Notably, an invalid sort field is not rejected:

```text
GET /rest/api/3/search/jql?jql=text ~ "outlier" ORDER BY relevance DESC
200 (results returned; the base64 nextPageToken embeds "UNSUPPORTED_JQL")
```

The endpoint silently fell back instead of returning 400. Always sort by an
explicit real field (`ORDER BY updated DESC` is a reasonable default for
duplicate hunting) and treat ranking as the caller's job.

## Filters and duplicate-link traversal

Structured JQL filters that sharpen a duplicate hunt on this instance:

```text
project = DHIS2
issuetype = Bug
statusCategory != Done          (or explicit status lists)
created >= -365d                (only when results are too broad)
component = "..."  /  affectedVersion = "..."
```

The instance's link types (live `GET /rest/api/3/issueLinkType`, anonymous)
include exactly one duplicate relation:

```text
Duplicate | outward: duplicates | inward: is duplicated by
```

Three traversal mechanisms were verified anonymously:

1. **The `issuelinks` field** on any issue read or search result:
   `GET /rest/api/3/issue/DHIS2-21861?fields=issuelinks` returned a typed
   link (`"Duplicate"`, outward, to `DHIS2-19860` with its summary
   included). This is the cheapest way to hydrate candidates — request
   `issuelinks` in the search `fields` list and known duplicates arrive for
   free.
2. **The `issueLinkType` JQL field**:
   `project = DHIS2 AND issueLinkType = "duplicates"` returned issues that
   participate in duplicate links — useful for building an evaluation set
   of confirmed duplicates.
3. **The `linkedIssues()` JQL function**:
   `issue in linkedIssues("DHIS2-21861", "duplicates")` returned
   `DHIS2-19860`. Useful for expanding one candidate into its duplicate
   cluster.

There is **no native similarity API**: the official v3 OpenAPI document
(420 paths at investigation time) contains nothing similarity- or
duplicate-detection-shaped; the only "duplicate" path is
`/rest/api/3/plans/plan/{planId}/duplicate`, which copies a plan.

## Rate limits

Per the official
[rate limiting documentation](https://developer.atlassian.com/cloud/jira/platform/rate-limiting/):
Jira Cloud applies a points-based hourly quota, a per-second burst limit
(order of 100 req/s for GET at steady state), and per-issue write limits;
throttled requests receive `429` with `Retry-After`, `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `RateLimit-Reason`
headers. Atlassian's guidance is exponential backoff with jitter.

No `X-RateLimit-*` headers were observed on successful anonymous responses
during this investigation, so remaining budget cannot be read ahead of
time; the integration must simply honor `429`/`Retry-After` reactively.
Anonymous traffic shares standing with other unauthenticated callers, so
keep concurrency low (the query ladder below needs fewer than ten requests
per ticket).

## Pitfalls

- **Legacy endpoint assumptions.** Any library or snippet using
  `/rest/api/3/search` (or `startAt`/`total` pagination) is dead — the
  endpoint returns `410`. Only `/search/jql` with `nextPageToken` works.
- **Keys in remote links are invisible.** The CoP investigation
  (`docs/community-of-practice-search.md`) found forum topics whose Jira
  keys live only in link targets; the mirror-image pitfall holds here. A
  CoP URL attached to a Jira issue is a *remote link*, retrievable only via
  `GET /rest/api/3/issue/{key}/remotelink` (verified anonymous; returns
  `[]` when none exist) — `text ~` does not index it.
- **Issue-key text search is unreliable as a linkage signal.** `text ~
  "DHIS2-1234"` finds textual mentions in descriptions and comments, not
  structured links. Use `issuelinks` and `remotelink` for structure and
  text search only as a supplement.
- **Silent JQL degradation.** Unsupported `ORDER BY` fields return 200 with
  fallback ordering instead of 400 (observed above). Validate query
  templates against a fixture rather than trusting a 200.
- **Page-size cap depends on `fields`.** 5,000/page holds only for
  `fields=id`; with real fields the observed cap was 100/page. Budget
  pagination accordingly.
- **Eventual consistency.** A just-created or just-edited issue may be
  missing from results; use `reconcileIssues` when the ticket under triage
  was itself just written to Jira.
- **Stop words and unquoted phrases.** Long natural-language queries suffer
  the same over-constraining failure mode documented for the CoP; two or
  three discriminating terms per query remains the right default.

## Recommended query ladder for the Verifier

Analogous to the CoP ladder in `docs/community-of-practice-search.md`. Every
query is bounded with `project = DHIS2`; default `ORDER BY updated DESC`,
`maxResults=25`, `fields=summary,issuetype,status,created,issuelinks`. Four
to eight searches per proposed issue:

1. Quoted distinctive error or UI phrase:
   `project = DHIS2 AND text ~ "\"<exact phrase>\""`.
2. Title precision pass with two discriminating terms:
   `project = DHIS2 AND summary ~ "<object> <symptom>"`.
3. Full-text action-plus-object pass:
   `project = DHIS2 AND text ~ "<action> <object>"`.
4. Symptom variant pass — hyphenation and product-vocabulary variants only
   (stemming already covers inflections):
   `project = DHIS2 AND text ~ "<variant>"`.
5. Bug-type narrowing when results are noisy:
   append `AND issuetype = Bug` (optionally `AND statusCategory != Done`).
6. Component or version pass when the ticket names one:
   append `AND component = "..."` or `AND affectedVersion = "..."`.
7. Date-bounded retry only if still too broad: append `AND created >=
   -730d` (old reports can describe recurring regressions, so search all
   time first).
8. Duplicate-cluster expansion of the top candidates: read `issuelinks`
   from the search results already fetched, and where a candidate has
   duplicate links, pull the cluster with
   `issue in linkedIssues("<KEY>", "duplicates")`.

Guard each ladder run with `approximate-count` when a query looks broad,
skip pagination past the first page unless the first page is ambiguous, and
hydrate at most the top five to ten candidates with a full
`GET /rest/api/3/issue/{key}` (plus `/remotelink` when CoP cross-references
matter). A lexical miss is not evidence of novelty; the final duplicate
judgment belongs to semantic comparison downstream, exactly as concluded
for the CoP.

## Sources

- Live probes against `https://dhis2.atlassian.net` on 7 August 2026,
  anonymous and read-only (all verbatim requests and responses above).
- [Jira Cloud REST API v3, issue search group](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/)
  and the [official OpenAPI document](https://dac-static.atlassian.com/cloud/jira/platform/swagger-v3.v3.json)
  (parameter texts, anonymous-access statements, scopes, `x-changes`
  removal metadata quoted above).
- [CHANGE-2046 changelog entry](https://developer.atlassian.com/changelog/#CHANGE-2046)
  (removal of `/rest/api/3/search`).
- [Search syntax for text fields](https://support.atlassian.com/jira-software-cloud/docs/search-syntax-for-text-fields/)
  (stemming, phrases, wildcards, stop words, ignored operators).
- [Search and reconcile](https://developer.atlassian.com/cloud/jira/platform/search-and-reconcile/)
  (read-after-write consistency).
- [Rate limiting](https://developer.atlassian.com/cloud/jira/platform/rate-limiting/).
- Repo code: `packages/triage-agent/src/jira/client.ts`,
  `packages/triage-agent/src/jira/adf.ts`, `packages/backend/convex/jira.ts`.
