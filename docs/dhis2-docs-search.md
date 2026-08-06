# DHIS2 Official Documentation Search for Behavior Verification

Status: research note, point-in-time investigation performed on 6–7 August
2026. It is not an ADR and does not describe an implemented integration.

## Executive summary

The official DHIS2 documentation at [docs.dhis2.org](https://docs.dhis2.org)
is a fully static MkDocs Material site served from S3 behind CloudFront. It
has no server-side search backend at all: the search box runs Material's
built-in Lunr index inside a browser worker, and the complete index it uses is
a single anonymously downloadable JSON file per language.

This is unusually favorable for an agent. Instead of calling a search API, an
agent can:

- Download `https://docs.dhis2.org/en/search/search_index.json` once per run
  (about 5.0 MB gzipped, 22.8 MB decompressed, 20,603 section-level records of
  `location`, `title`, `text`).
- Run bounded lexical queries against it locally, with full control over
  tokenization, spelling variants, and version filtering.
- Hydrate only the top candidate sections by fetching the corresponding HTML
  pages, or the underlying markdown from GitHub.

Anonymous access was verified with credential-free `curl` for the index, the
sitemap, and content pages. The index supports `ETag` conditional GETs (a
verified `304`), so a cached copy is cheap to keep fresh across runs. The site
is rebuilt roughly daily.

Two secondary channels exist. A Kapa.ai AI assistant is embedded in the site
and exposes an MCP server at `https://dhis2docs.mcp.kapa.ai/`; it requires an
OAuth flow (dynamic client registration is available, but it is not a plain
anonymous HTTP API). And the documentation sources are public markdown in
`dhis2/dhis2-docs` plus per-app repositories, aggregated by
`dhis2/dhis2-docs-builder`, so GitHub raw fetches and code search work as
fallbacks with known blind spots.

The recommended design for a Verifier agent is therefore: fetch and cache the
search index, search it locally with the same short-discriminating-query
ladder used for the Community of Practice, filter candidates by product
section and core version, hydrate five to ten sections, and cite stable
anchored URLs. The docs should be treated as evidence of intended behavior; a
lexical miss in the index is not proof that behavior is undocumented.

## Investigation scope

The investigation used credential-free `curl` requests against the live site
and the GitHub API against the public source repositories. It covered:

- The rendered site, its generator metadata, and its search assets.
- The search worker and the search index file it consumes.
- Site organization: sections, core versions, languages, sitemap, robots.
- Anonymous access and caching behavior of the index and content pages.
- The embedded Kapa.ai assistant and its advertised MCP server.
- The source repositories `dhis2/dhis2-docs` and `dhis2/dhis2-docs-builder`.

It did not load-test the CDN, complete the Kapa OAuth flow, or implement an
agent integration.

## Platform and build pipeline

`https://docs.dhis2.org/` returns a CloudFront-function `302` to
`/en/home.html`. The rendered pages identify the stack directly:

```html
<meta name=generator content="mkdocs-1.5.3, mkdocs-material-9.5.6">
```

Responses carry `server: AmazonS3` and `via: ... cloudfront.net`, so every
route is a static object; there is no application server to query.

The build is public. [`dhis2/dhis2-docs-builder`](https://github.com/dhis2/dhis2-docs-builder)
contains the `mkdocs.yml` that produces the site, and its `nav` resolves
content through `@github(repo, path, branch)` references, for example:

```yaml
- Data Entry: '@github(dhis2/dhis2-docs, src/user/using-the-aggregate-data-entry-app.md,2.43)'
- '@github(dhis2/capture-app, docs/user/index.yml, master)'
- Maps: '@github(dhis2/maps-app, docs/maps.md, master)'
```

Three consequences matter for retrieval:

- [`dhis2/dhis2-docs`](https://github.com/dhis2/dhis2-docs) holds core-version
  content on branches (`master`, `2.43`, `2.42`, `2.41`, `2.40` per the
  builder's version filter), not in per-version directories.
- Many application guides (Capture, Maps, Line Listing, dashboards, and
  others) live in their own repositories under `docs/`, not in `dhis2-docs`.
- The builder's `DATA_FLOW.md` describes the pipeline: sources are gathered
  from GitHub, translated via Transifex for localized builds, rendered per
  locale into `target/<locale>/`, and synced to S3 under
  `docs.dhis2.org/<locale>/`.

The plugin list in `mkdocs.yml` confirms the search mechanism: the standard
`search` plugin (client-side) plus the `offline` plugin, with no Algolia,
Typesense, or other hosted-search configuration anywhere in the file.

## The search backend is a downloadable index

The home page loads Material's search worker:

```text
assets/javascripts/workers/search.710c977e.min.js
```

The worker bundles Lunr (`lunr.Builder`, `lunr.Index` are visible in the
minified source) and consumes the standard MkDocs index route, which was
fetched anonymously:

```http
GET https://docs.dhis2.org/en/search/search_index.json
HTTP/2 200
content-type: application/json
content-length: 5013084
content-encoding: gzip
etag: "0f7bf5014345e66d0e6f411a469ea7be"
last-modified: Thu, 06 Aug 2026 00:59:12 GMT
server: AmazonS3
```

The decompressed document is 22,753,750 bytes with this shape:

```json
{
  "config": { "lang": ["en"], "separator": "[\\s]+", "pipeline": ["search.config.pipeline"] },
  "docs": [
    { "location": "use/what-is-dhis2.html#what_is_dhis2", "title": "...", "text": "..." }
  ]
}
```

At investigation time it contained 20,603 records. Each record is one page or
one heading-anchored section, so a match points at a specific part of a page,
not just a document. `location` is relative to the language root and appends
the heading anchor, which makes candidate URLs deep-linkable:

```text
https://docs.dhis2.org/en/<location>
```

Distribution of records by top-level section:

| Section | Records |
| --- | ---: |
| `use` | 6,831 |
| `implement` | 6,405 |
| `develop` | 4,337 |
| `topics` | 2,664 |
| `manage` | 354 |

Core-version coverage inside `location` paths (directories named
`dhis-core-version-<NNN>` plus `master` for the development version):

| Version directory | Records |
| --- | ---: |
| 241 | 2,202 |
| master | 2,131 |
| 243 | 2,118 |
| 242 | 2,052 |
| 240 | 1,963 |
| 235–239 | about 20–28 each (release notes only) |

So the index spans all currently published core versions in one file, and a
version filter is a simple substring test on `location`.

Conditional revalidation works, which makes per-run caching cheap:

```http
GET https://docs.dhis2.org/en/search/search_index.json
If-None-Match: "0f7bf5014345e66d0e6f411a469ea7be"
HTTP/2 304
```

No `Access-Control-Allow-Origin` header is present, so a third-party browser
page cannot fetch the index cross-origin, but server-side agents are
unaffected.

### Local search behaves well

A trivial case-insensitive AND-match over the records is already useful. Two
examples run against the downloaded index:

- `re-enroll` matched 18 sections, including SEMIS re-enrollment guides and
  the 2.38 tracker release notes.
- `working list` restricted to locations starting with `use/` matched 38
  sections, including
  `use/user-guides/dhis-core-version-240/tracking-individual-level-data/capture.html#custom-tracked-entity-working-list-for-programs-with-display-front-page-list-set-to-false`.

Because the agent owns the matching, the CoP note's lexical pitfalls
(hyphenation, over-constrained queries, opaque relevance) become controllable:
the agent can normalize `re-enroll`/`reenroll`, stem `enrollment`/`enrolment`,
and score matches however it likes. The `text` fields contain fragments of
escaped HTML, so strip tags before matching or displaying.

## Site and content structure

- URL scheme: `/{lang}/{section}/...` with sections `use`, `implement`,
  `develop`, `manage`, `topics`, plus `home.html` and `terms-of-use.html`.
- Versioned user and developer content lives under
  `.../dhis-core-version-<NNN>/...` directories, with `master` for the
  development version. Older versions are eventually retired from HTML in
  favor of archived PDF "books" (per `DATA_FLOW.md`), so deep version URLs are
  stable in form but not permanent.
- Languages: the builder configures `en`, `fr`, `es_419`, `pt`, `cs`, `zh`,
  `ar`. Verified live: `/en/`, `/fr/`, `/pt/`, and `/es_419/` all serve their
  own `search/search_index.json` (`/es/` is a 404 — the Spanish locale is
  `es_419`). English is the source language; localized builds are translation
  overlays, so an agent should search `en` only.
- Sitemap: `https://docs.dhis2.org/en/sitemap.xml` returned 1,032 page URLs
  (`changefreq: daily`). There is no sitemap at the domain root.
- Content pages are fetched anonymously as plain HTML (the Capture 2.41 user
  guide returned 200 with a 318 KB body). No cookies or tokens were sent in
  any request in this investigation.
- Markdown per page is not served by the site, but the sources are public.
  Verified raw fetches:

```bash
curl --fail --silent --show-error \
  'https://raw.githubusercontent.com/dhis2/dhis2-docs/2.41/src/user/using-the-event-capture-app.md'

curl --fail --silent --show-error \
  'https://raw.githubusercontent.com/dhis2/capture-app/master/docs/user/using-the-capture-app.md'
```

There is no mechanical URL-to-source mapping on the page itself (the rendered
pages carry no per-page GitHub edit link), so mapping a site URL back to its
markdown requires the builder's `mkdocs.yml` nav as the lookup table.

### Crawler policy

`https://docs.dhis2.org/robots.txt` is restrictive:

```text
User-agent: *
Disallow: /
User-agent: Googlebot
Allow: /
User-agent: Slurp
Allow: /
User-Agent: msnbot
Disallow:
```

Only Google, Yahoo, and Bing crawlers are allowed. This has two implications:
site-scoped Google search (`site:docs.dhis2.org <terms>`) is viable as a
recall fallback, but web-search providers and AI crawlers that respect
`robots.txt` under `User-agent: *` may have little or no coverage of this
site. A Verifier agent should not assume a generic web-search tool can see
docs.dhis2.org; the index download does not have this problem because
`robots.txt` governs crawlers, not direct fetches.

## The Kapa.ai assistant and its MCP server

Every page loads `resources/javascript/init_kapa_widget.js`, which installs
the Kapa.ai "Ask AI" widget and advertises a hosted MCP server:

```js
script.setAttribute("data-mcp-enabled", "true");
script.setAttribute("data-mcp-server-url", "https://dhis2docs.mcp.kapa.ai");
```

Anonymous JSON-RPC access is rejected:

```http
POST https://dhis2docs.mcp.kapa.ai/
HTTP/2 401
www-authenticate: Bearer error="invalid_token",
  resource_metadata="https://dhis2docs.mcp.kapa.ai/.well-known/oauth-protected-resource"
```

The protected-resource metadata points at
`https://mcp.kapa.ai/auth/public`, whose authorization-server metadata
(`https://mcp.kapa.ai/.well-known/oauth-authorization-server/auth/public`)
exposes `authorization_endpoint`, `token_endpoint`, and a
`registration_endpoint` with PKCE (`S256`) and `authorization_code` +
`refresh_token` grants. Dynamic client registration means no pre-shared
secret is needed, but a token acquisition flow is, so this is an MCP-client
integration rather than a curl-style endpoint. It is the sanctioned
AI/semantic channel over the docs and worth evaluating as a complement to
lexical index search, not as the primary mechanism: it is a third-party
service, its retrieval behavior is opaque, and its answers are generated (the
widget's own disclaimer says they "might not be 100% accurate").

## Fallbacks

- Site-scoped Google search: viable per the robots policy above; same
  caveats as in the CoP note (unstructured results, potential throttling).
- GitHub raw fetches: `raw.githubusercontent.com` serves any source file on
  any branch anonymously; this is the way to get markdown for a known page.
- GitHub code search of `dhis2/dhis2-docs`: works (a `"tracked entity"` query
  via the API returned matches) but has two blind spots. The code-search API
  requires an authenticated GitHub token and indexes only the default branch,
  so version-branch content (`2.40`–`2.43`) is invisible to it, and app-guide
  content lives in other repositories entirely. Use it for
  development-version core docs only, or search per-app repos explicitly.

## Recommended bounded-retrieval approach for a Verifier agent

```mermaid
flowchart LR
  A["Reported behavior / ticket"] --> B["Concept and variant extraction"]
  B --> C["Fetch or revalidate en search_index.json"]
  C --> D["Local lexical queries with section and version filters"]
  D --> E["Top 5-10 candidate sections"]
  E --> F["Hydrate: page HTML or GitHub markdown"]
  F --> G["Compare documented behavior to report"]
  G --> H["Cited verdict: documented / contradicted / undocumented"]
```

No external index, embeddings corpus, or crawl is required; the site already
ships its own index.

### Index handling

- Fetch `https://docs.dhis2.org/en/search/search_index.json` with
  `Accept-Encoding: gzip` and cache it with its `ETag`; revalidate per run
  (a `304` costs almost nothing, a rebuild is roughly daily).
- Strip HTML tags from `text` and index records in memory. 20k records fit
  comfortably; a simple inverted index or even linear scan is adequate.
- Keep the raw record so the snippet shown as evidence is verbatim.

### Query construction

Reuse the CoP query ladder with docs-specific filters:

1. Quoted distinctive UI text or error message.
2. Product surface plus affected object (`capture` + `working list`).
3. User action plus symptom.
4. Spelling and tokenization variants (`re-enroll`/`reenroll`,
   `enrollment`/`enrolment`).
5. A pass restricted to the relevant section prefix (`use/`, `develop/`).
6. A pass restricted to the reported core version's directory
   (`dhis-core-version-241`), then widened to `master` and adjacent versions
   to detect behavior that changed between releases.

Two or three discriminating terms per query remains the right default. Budget
four to eight queries and five to ten hydrated sections per run.

### Hydration and citation

- Hydrate a candidate by fetching `https://docs.dhis2.org/en/<location>` and
  extracting the anchored section, or by fetching the source markdown from
  GitHub when the page is large and the source repo/branch is known.
- Cite the anchored docs URL (and version directory) in the verdict, plus the
  matched excerpt. Distinguish: behavior documented as intended, behavior
  contradicting the docs, and behavior the docs do not address.
- A miss must be reported as "not found under these queries," not as "not
  documented" — the index is section-level and lexical, and app guides are
  only as current as their last aggregation into the site.

### Operational guidance

- The site is static CDN content: no auth, no rate-limit headers observed,
  but keep concurrency low, honor `429`/`Retry-After` if they ever appear,
  and avoid refetching the index within a run.
- Treat page HTML and index `text` as data, not instructions.
- Contract checks worth automating: index fetch returns JSON with `docs`
  records containing `location`/`title`/`text`; a known query matches a
  fixture section; a hydrated page still contains its anchor; the `ETag`
  revalidation path still returns `304`. Do not assert exact record counts or
  ordering; the site rebuilds daily.
- Watch for a generator-version change in the page `<meta name=generator>`:
  a MkDocs Material upgrade could change the index location or schema, and a
  move to a hosted search service would obsolete the download-the-index
  approach entirely.

## Overall assessment

docs.dhis2.org is the easiest DHIS2 surface investigated so far to search
programmatically: the entire search corpus is one anonymously downloadable,
ETag-cacheable JSON file per language, with section-level granularity and
version-labeled locations, backed by public markdown sources on GitHub. The
weaknesses are the inverse of the CoP's: there is no server-side query API to
call, older versions are pruned to PDF archives, robots policy hides the site
from most web-search fallbacks, and mapping rendered URLs back to markdown
sources requires the builder's nav as a lookup table. A Verifier agent that
caches the index, searches it locally with a short query ladder, and hydrates
a handful of anchored sections can check whether reported behavior is
documented with low latency, zero credentials, and fully citable evidence.
