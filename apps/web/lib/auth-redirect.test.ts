import assert from "node:assert/strict";
import { it } from "node:test";

import { loginUrl, safeRedirectPath } from "./auth-redirect";

it("keeps in-app paths as redirect targets", () => {
  assert.equal(safeRedirectPath("/triage"), "/triage");
  assert.equal(
    safeRedirectPath("/workbench/runs/abc123?turn=2"),
    "/workbench/runs/abc123?turn=2"
  );
});

it("rejects external or malformed targets", () => {
  assert.equal(safeRedirectPath("https://evil.example.com"), undefined);
  assert.equal(safeRedirectPath("//evil.example.com/triage"), undefined);
  assert.equal(safeRedirectPath("javascript:alert(1)"), undefined);
  assert.equal(safeRedirectPath("triage"), undefined);
  assert.equal(safeRedirectPath(""), undefined);
  assert.equal(safeRedirectPath(null), undefined);
  assert.equal(safeRedirectPath(undefined), undefined);
});

it("rejects characters URL parsers normalize or strip", () => {
  // Browsers treat `\` as `/`: `/\host` navigates to `//host`.
  assert.equal(safeRedirectPath("/\\evil.example.com"), undefined);
  // Tab/CR/LF are stripped during URL parsing and can hide a second slash.
  assert.equal(safeRedirectPath("/\t/evil.example.com"), undefined);
  assert.equal(safeRedirectPath("/triage\r\njavascript:alert(1)"), undefined);
});

it("rejects targets that loop through login or hit the API", () => {
  assert.equal(safeRedirectPath("/login"), undefined);
  assert.equal(safeRedirectPath("/login?redirectTo=/triage"), undefined);
  assert.equal(safeRedirectPath("/login#form"), undefined);
  assert.equal(safeRedirectPath("/api/auth/get-session"), undefined);
  assert.equal(safeRedirectPath("/api#fragment"), undefined);
});

it("builds login URLs that round-trip the attempted page", () => {
  assert.equal(
    loginUrl("/workbench/runs/abc123"),
    "/login?redirectTo=%2Fworkbench%2Fruns%2Fabc123"
  );
  assert.equal(loginUrl("https://evil.example.com"), "/login");
  assert.equal(loginUrl(undefined), "/login");
});
