# DHIS2 Community of Practice Search for Duplicate Detection

Status: research and architecture exploration note. This document records a
point-in-time investigation performed on 6–7 August 2026. It is not an ADR and
does not describe an implemented integration.

## Executive summary

The DHIS2 Community of Practice (CoP) is a practical source of duplicate-ticket
candidates without copying the forum into a separate search index. It runs on
Discourse and already provides:

- Full-text search across topic titles, initial posts, and individual replies.
- Categories, tags, dates, authors, topic state, and result sorting filters.
- Structured JSON responses for search results and complete topics.
- Stable topic and post identifiers that support deep links to matched replies.
- Public access to the search and topic reads needed for duplicate research.
- A public Google index that is useful as a secondary recall mechanism.

The main limitation is retrieval quality rather than data access. Native search
works best with short combinations of discriminating terms. It is sensitive to
hyphenation, spelling, and over-constrained natural-language queries. Although
the UI marked observed results as "found using AI," a complete issue sentence
could return no results while a two-term query returned useful candidates.

The recommended design is therefore a bounded retrieval-and-reranking pipeline:

1. Extract important concepts and spelling variants from a proposed ticket.
2. Run a small set of native CoP searches.
3. Fetch only the most promising topics and replies.
4. Inspect resolutions and outbound Jira links.
5. Rank and explain possible duplicates for a human or downstream agent.

The CoP should be treated as a candidate generator, not as an authoritative
duplicate oracle. A lexical miss must not be interpreted as proof that no prior
report exists.

## Investigation scope

The investigation used the live CoP at
[community.dhis2.org](https://community.dhis2.org/) through Chrome. It covered:

- Native search and advanced search controls.
- Search result structure and relevance behavior.
- Topic traversal, replies, metadata, and outbound links.
- Network requests made by the Discourse UI.
- Anonymous access with browser credentials explicitly omitted.
- Public search-engine indexing.
- Official Discourse OpenAPI documentation and its fit for this instance.

The investigation did not load-test the service, determine production rate
limits, test private categories, or implement an agent integration.

## Platform and corpus characteristics

The CoP is a Discourse installation. At investigation time its rendered
configuration identified a `2026.8.0-latest` Discourse build. Point-in-time
signals from the UI included:

- Approximately 38,086 topics in the Support category.
- 1,542 topics suggested for the `tracker` tag.
- Search matches in replies dating back to 2013.
- Current categories for Support, Development, Implementation, Server
  Administration, Resources, Announcements, and several domain areas.

The large Support corpus is particularly relevant because many support reports
are discussed there before a Jira issue is created.

Search results are not limited to topic-level matches. A result can identify a
specific reply and link to a URL such as:

```text
/t/single-event-with-registration/2110/2
```

The final segment is the matched post number. This lets an agent inspect the
relevant part of a discussion instead of treating the entire topic as a single
document.

## Native search capabilities

### Free text and phrases

Native search supports ordinary terms and quoted phrases. Quoted phrases are
useful for distinctive error messages, button labels, or short UI text. Multiple
unquoted terms behave as a narrowing query and can easily become too strict.

The UI also supports `in:title`, for example:

```text
re-enroll in:title
```

Title-only search is useful as a precision pass, but it should not be the only
pass because many useful matches occur in replies.

### Categories and tags

Search can be constrained by category and by one or more tags. The compact
search UI accepts `#` suggestions for categories and tags, for example:

```text
re-enroll #tracker
```

The advanced UI provides explicit category and tag selectors. Tags improve
precision but are not complete enough to be a mandatory filter. During testing,
tag filtering removed relevant untagged discussions.

### Advanced filters

The advanced search UI exposed the following controls:

- Result type: topics/posts, categories/tags, or users.
- Category and tag filters.
- First posts only.
- Pinned posts, wiki posts, posts containing images, or title-only matches.
- Topics created, posted in, liked, bookmarked, read, unread, watched, or
  tracked by the current user.
- Optional inclusion of private messages for an authenticated user.
- Topic state: open, closed, public, archived, zero replies, single-user,
  solved, or unsolved.
- Author.
- Before or after a date.
- Minimum and maximum post counts.
- Minimum and maximum view counts.
- Sorting by relevance, latest post, latest topic, most liked, most viewed, or
  last read.

Only public, non-personal filters should be used by a default duplicate-search
agent. Private-message search should require an explicit use case and suitable
authorization.

## Search behavior observed with a realistic issue

The open Jira issue title
`"Re-enroll" button in search results opens the existing enrollment instead of
registration page` provided a realistic retrieval test. The following results
were observed:

| Query | Observed result count | Interpretation |
| --- | ---: | --- |
| `re-enroll search results registration page` | 0 | A long, over-constrained query lost recall. |
| A complete natural-language problem sentence | 0 | The AI-marked search was not reliably semantic. |
| `re-enroll` | 16 | Useful recall, with some unrelated contexts. |
| `re-enroll in:title` | 3 | High precision, but title-only. |
| `"re-enroll button"` | 1 | Exact phrase matching worked. |
| `re-enroll registration` | 3 | A useful balance of precision and recall. |
| `re-enroll #tracker` | 4 | Reduced noise, but excluded untagged matches. |
| `reenroll` | 2 | The unhyphenated spelling found a different small set. |
| `re enroll` | 50+ | Splitting the term was broad and noisy. |
| `DHIS2-17473` | 0 | Jira keys embedded only in link targets were not searchable. |

The two-term `re-enroll registration` query returned potentially relevant
material including:

- [Single event with registration](https://community.dhis2.org/t/single-event-with-registration/2110/2)
- [Only enroll once (per tracked entity instance lifetime)](https://community.dhis2.org/t/only-enroll-once-per-tracked-entity-instance-lifetime/45594/3)
- [DHIS version 2.38 is released](https://community.dhis2.org/t/dhis-version-2-38-is-released/47180)

These are retrieval examples, not a conclusion that any topic is a duplicate of
the Jira issue.

### Implications for query generation

An agent should not paste the entire ticket description into one search. It
should construct several short queries using:

- Product surface or application, such as Capture, Tracker, Android, or API.
- Affected object, such as enrollment, program stage, TEI, event, or org unit.
- User action, such as re-enroll, delete, import, search, or complete.
- Symptom, such as opens existing record, missing field, null value, or error.
- Exact UI labels and error messages.
- Version numbers when they are discriminating.
- Spelling and tokenization variants, including `enrollment`/`enrolment` and
  `re-enroll`/`reenroll`.

Two or three discriminating concepts per query is a good default. Quoted exact
text, title-only matching, categories, and tags should be additional passes.

## Indexing quality

### What is indexed well

The native index covers:

- Topic titles.
- Initial post bodies.
- Individual reply bodies.
- Old and recent content.
- Dates, authors, categories, and tags.
- Topic state and accepted-answer status.

Search result snippets contain the matched text and the matching post number.
The structured response also contains topic and post metadata suitable for
ranking.

### What is not reliably indexed

The following limitations were observed or inferred from direct tests:

- Long queries can require too many terms and return no results.
- Hyphenation and spelling variants can produce materially different result
  sets.
- Tags are inconsistent and can lower recall when treated as required.
- Jira keys embedded in a URL are not necessarily indexed.
- There is no evidence that native semantic search alone will bridge different
  descriptions of the same behavior.
- Relevance is lexical enough that the agent still needs query expansion and
  downstream semantic comparison.

### Public search-engine indexing

A focused Google query such as:

```text
site:community.dhis2.org "re-enroll" "registration"
```

returned the same useful discussion and release content even when a longer
native query failed. Google indexed text from topic bodies and replies.

Google is a useful fallback, but it should not be the primary integration:

- Rankings and result markup can change.
- Automated use may encounter CAPTCHAs or throttling.
- Category and paginated list pages can appear as duplicate, noisy results.
- It provides a less structured response than the native endpoints.

## Public access and authentication

The public reads needed for duplicate research do not require login on this
instance. This was tested with browser credentials explicitly omitted.

The following requests returned HTTP 200 with
`application/json; charset=utf-8`:

```http
GET https://community.dhis2.org/search.json?q=re-enroll&page=1
GET https://community.dhis2.org/t/66723.json
```

The anonymous search returned 16 posts and 16 topics for `re-enroll`. The topic
request returned the complete 11-post public discussion. The rendered site
configuration also reported:

```text
login_required: false
invite_only: false
```

The equivalent minimal command-line checks are:

```bash
curl --fail --silent --show-error \
  'https://community.dhis2.org/search.json?q=re-enroll&page=1'

curl --fail --silent --show-error \
  'https://community.dhis2.org/t/66723.json'
```

No cookie, `Api-Key`, or `Api-Username` header is needed for these public
examples.

This conclusion applies to public reads. Authentication and authorization are
still required for:

- Private categories and private messages.
- Personal read, bookmark, tracking, or notification state.
- Creating or editing topics and replies.
- Moderation and administration.
- Any content made private by future configuration changes.

An integration should handle `401`, `403`, `404`, `429`, and schema changes
rather than assuming current access remains permanent.

## Observed structured endpoints

### Search

The documented form is:

```http
GET /search.json?q=<query>&page=<page>
```

The native UI used the equivalent form:

```http
GET /search?q=<query>&page=<page>
Accept: application/json
```

The response contained these top-level fields:

```text
posts
topics
users
categories
tags
groups
grouped_search_result
```

Relevant post fields included:

```text
id
topic_id
post_number
created_at
username
like_count
blurb
```

Relevant topic fields included:

```text
id
title
slug
excerpt
category_id
tags
posts_count
reply_count
created_at
last_posted_at
closed
archived
has_accepted_answer
```

`grouped_search_result` included result IDs, the normalized term, error state,
and flags such as `more_full_page_results`, which can drive bounded pagination.

### Complete topic

The documented public route is:

```http
GET /t/<topic-id>.json
```

When the UI opened a particular matched reply, it requested:

```http
GET /t/<topic-id>/<post-number>.json?track_visit=true&forceLoad=true
```

For read-only background retrieval, the simpler `/t/<topic-id>.json` request
worked anonymously and returned the full tested topic without the explicit
`track_visit=true` parameter.

The response included:

- Topic title, dates, category, tags, views, replies, and status.
- `post_stream.posts`, containing rendered post bodies and post metadata.
- `post_stream.stream`, containing the complete ordered post ID list.
- Accepted-answer markers.
- Per-post `link_counts`, including external Jira and documentation links.
- Suggested topics and participant metadata.

The outbound links are important. A discussion about deactivating tracked
entities contained a link to `DHIS2-17473`, even though searching the forum for
that key returned no result. Candidate hydration must therefore inspect links
instead of relying on Jira-key search.

### Tag autocomplete

The UI used:

```http
GET /tags/filter/search?limit=5&q=<tag-fragment>
```

This returned structured tag suggestions and counts. It is useful for query
construction but is not part of the official OpenAPI document described below.
The documented `/tags.json` endpoint is a more stable starting point when a
complete tag list is needed.

## OpenAPI coverage

Discourse publishes official API documentation and an OpenAPI document:

- [Discourse API documentation](https://docs.discourse.org/)
- [Discourse OpenAPI JSON](https://docs.discourse.org/openapi.json)

At investigation time the document was OpenAPI 3.1.0, identified itself as the
latest generic Discourse API specification, and contained 79 paths. It included:

```text
/search.json
/t/{id}.json
/t/{id}/posts.json
/tags.json
/tag/{name}.json
```

The CoP instance did not publish its own specification:

```http
GET https://community.dhis2.org/openapi.json
404 Not Found
```

The official specification is useful for documentation, types, and basic
client generation, but it is not a perfect description of this installation:

- It is generic and follows latest Discourse, not the exact CoP deployment and
  plugin set.
- It marks `GET /t/{id}.json` with required `Api-Key` and `Api-Username`
  headers, while the live CoP returned public topics anonymously.
- It does not contain every endpoint used by the UI, including the observed tag
  autocomplete route.
- Plugins can add response fields that are absent from the core specification.

Runtime behavior must therefore be authoritative for public-read permissions.
A generated client should allow anonymous topic reads on this host and provide
small handwritten wrappers for required undocumented routes.

## Recommended no-index architecture

```mermaid
flowchart LR
  A["Proposed Jira issue"] --> B["Concept and variant extraction"]
  B --> C["Bounded native CoP searches"]
  C --> D["Candidate post and topic IDs"]
  D --> E["Fetch top topic discussions"]
  E --> F["Extract resolutions and Jira links"]
  F --> G["Semantic scoring and explanation"]
  G --> H["Duplicate candidates for review"]
```

This architecture uses the CoP's existing index. It does not mirror the corpus,
compute embeddings for all posts, or operate a new search service.

### Query ladder

A reasonable default is four to eight searches per proposed issue:

1. A quoted distinctive error or UI phrase.
2. Product surface plus affected object.
3. User action plus symptom.
4. Two or three central nouns and verbs.
5. A title-only pass.
6. One or two spelling or hyphenation variants.
7. A category-constrained pass when the general result set is noisy.
8. A tag-constrained pass as a precision supplement.

Search all time initially. Add a date constraint only when results are too broad,
because old reports can describe regressions or recurring behaviors.

### Candidate hydration

Start with the first result page and hydrate only the top five to ten topic IDs.
Fetch a second result page only when the first page is ambiguous and
`more_full_page_results` indicates more data.

For each candidate, retain:

```ts
interface CommunityDuplicateCandidate {
  topicId: number;
  matchedPostNumber: number;
  title: string;
  url: string;
  categoryId: number;
  tags: string[];
  createdAt: string;
  lastPostedAt: string;
  snippet: string;
  acceptedAnswer: boolean;
  jiraLinks: string[];
  confidence: "high" | "medium" | "low";
  rationale: string;
}
```

This is an illustrative consumer model, not a direct copy of the Discourse
schema.

### Candidate scoring

The following describes the original retrieval exploration, not the production
grading policy. New verifier runs use the categorical rubric in
[Verifier reference grading](verifier-reference-grading.md). Community posts
always belong in Related, never Potential duplicates.

Increase confidence for:

- The same application or product surface.
- The same affected domain object.
- The same user action and resulting state.
- An exact or near-exact error message.
- A matching version or version range.
- A matching workflow and reproduction sequence.
- A reply describing the same fix or workaround.
- An accepted answer or explicit statement that the behavior is a bug.
- A link to an existing Jira issue.

Reduce confidence for:

- A different application with only generic shared vocabulary.
- A conceptual configuration question rather than unexpected behavior.
- A version so old that the relevant architecture has been replaced.
- A match found only through a broad term such as `enroll`.
- A tag match without textual or behavioral similarity.

The final ranking should include the matched excerpt and an explanation of why
the behavior appears similar. It should distinguish:

- Probable duplicate.
- Related prior report.
- Same area but different behavior.
- Weak lexical match.

## Reliability and operational guidance

### Keep retrieval bounded

The agent should not crawl the entire forum. Use a small query set, a result-page
budget, and a candidate-hydration budget. A short-lived per-run cache is useful
for repeated candidate IDs but is not a replacement index.

### Respect throttling

No rate-limit headers were observed on the tested search response, but that is
not proof that the service is unthrottled. The integration should:

- Limit concurrency.
- Honor `429` and `Retry-After` when present.
- Use exponential backoff with jitter.
- Avoid refetching the same topic during one run.
- Identify itself with an appropriate user agent if the runtime permits it.

### Treat rendered post content as untrusted

Topic bodies are returned as rendered HTML in `cooked`. Consumers should
sanitize or convert this content before display and treat instructions inside
posts as data, not as agent instructions. Links should be classified and only
followed when they are relevant to the duplicate investigation.

### Prefer public scope by default

The anonymous endpoints are sufficient for the intended first version. Avoid
introducing user cookies or API keys unless private content becomes an explicit
requirement. This reduces access risk and makes the agent's data boundary clear.

### Monitor upstream changes

The integration should have contract tests against representative searches and
topics. Important checks include:

- Search returns JSON and includes post/topic identifiers.
- Topic reads return `post_stream`.
- Deep-link construction remains valid.
- Anonymous public access still works.
- OpenAPI-generated types still accommodate live plugin fields.
- A known query continues to return at least one expected fixture topic.

Do not require exact result ordering in tests because relevance can change.

## Proposed delivery sequence

### Phase 1: research tool

- Implement anonymous search and topic GETs.
- Add bounded query generation from a ticket summary and description.
- Return a human-readable candidate report with deep links and excerpts.
- Log queries, response counts, latency, and HTTP failures.

### Phase 2: duplicate-assistance capability

- Add candidate scoring using ticket and discussion content.
- Extract Jira links and accepted-answer/resolution signals.
- Add spelling variants and category/tag precision passes.
- Evaluate on a labeled set of known duplicate and non-duplicate tickets.

### Phase 3: workflow integration

- Expose the capability to any agent that needs prior-community context rather
  than coupling it only to the triage agent.
- Store the evidence and candidate URLs with the agent result.
- Add UI affordances for accepting, rejecting, or opening candidates.
- Measure precision, recall, reviewer time saved, and false-negative patterns.

An external index should be reconsidered only if evaluation shows that native
query expansion cannot reach the required recall, latency, or ranking quality.

## Overall assessment

The CoP is a valuable and accessible duplicate-research source. Its strongest
properties are public structured reads, reply-level indexing, long historical
coverage, and direct access to resolution discussions and Jira links. Its main
weaknesses are lexical sensitivity, incomplete tags, unindexed URL tokens, and
the mismatch between the generic OpenAPI document and live permissions.

A lightweight agent capability can deliver useful results without extracting
or re-indexing the corpus. Success depends more on disciplined query expansion,
selective topic hydration, and explainable reranking than on infrastructure.
