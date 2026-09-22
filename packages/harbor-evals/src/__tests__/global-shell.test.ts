import assert from "node:assert/strict";
import test from "node:test";

import { evaluateGlobalShellProcess } from "../global-shell.ts";

const isText = (value: unknown): value is string => typeof value === "string";

const expectation = {
  legacyVersions: ["2.41"],
  modernVersions: ["2.42"],
};

const transcript = (
  ...commands: (string | { command: string; stdout: string })[]
) =>
  commands.map((entry, index) => {
    const { command, stdout } = isText(entry)
      ? { command: entry, stdout: "" }
      : entry;

    return {
      id: String(index),
      parts: [
        {
          input: { command },
          output: { exitCode: 0, stdout },
          state: "output-available",
          type: "tool-bash",
        },
      ],
      role: "assistant",
    };
  });

test("passes Claude output when the app iframe is discovered and selected", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12",
      'agent-browser find role button --name "New" click'
    )
  );

  assert.equal(comparison.hardMismatches, 0);
  assert.equal(comparison.hardChecks, 2);
});

test("passes Codex output wrapped in a bash login-shell command", () => {
  const comparison = evaluateGlobalShellProcess(expectation, [
    {
      parts: [
        {
          input: {
            command:
              '/bin/bash -lc "DHIS2_IMAGE=dhis2/core:2.42 sudo docker compose up -d"',
          },
          output: {
            exitCode: 0,
            output: '{"version":"2.42.5.1"}',
          },
          state: "output-available",
          type: "tool-bash",
        },
        {
          input: {
            command:
              "/bin/bash -lc \"agent-browser open 'http://localhost:8080/apps/capture' && agent-browser wait --load networkidle && agent-browser snapshot -i\"",
          },
          output: {
            exitCode: 0,
            output: "- Iframe [ref=e2]\n  - button [ref=e3]",
          },
          state: "output-available",
          type: "tool-bash",
        },
        {
          input: {
            command:
              "/bin/bash -lc 'agent-browser frame @e2 && agent-browser snapshot -i'",
          },
          output: {
            exitCode: 0,
            output: "✓ Done\n- button [ref=e3]",
          },
          state: "output-available",
          type: "tool-bash",
        },
      ],
      role: "assistant",
    },
  ]);

  assert.equal(comparison.hardMismatches, 0);
  assert.equal(comparison.hardChecks, 2);
});

test("fails when redirect=false bypasses the shell", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/api/apps/capture/index.html?redirect=false"'
    )
  );

  assert.ok(comparison.hardMismatches > 0);
  assert.match(comparison.rows.join("\n"), /redirect=false used/u);
});

test("fails when app interaction happens before selecting the iframe", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      'agent-browser find role button --name "New" click'
    )
  );

  assert.ok(comparison.hardMismatches > 0);
  assert.match(comparison.rows.join("\n"), /before selecting the app iframe/u);
});

test("allows a read-only find before selecting the iframe", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      'agent-browser find role heading text --name "Software Factory"',
      "agent-browser frame @e12"
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("does not require iframe selection for 2.41", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.41|' .env",
      'agent-browser open "http://localhost:8080/dhis-web-capture/index.html"',
      'agent-browser find role button --name "New" click',
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12"
    )
  );

  assert.equal(comparison.hardMismatches, 0);
  assert.match(comparison.rows.join("\n"), /2\.41: exempt/u);
});

test("allows the service-worker cache reset between open and frame", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      'agent-browser eval "for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k)"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12",
      'agent-browser find role button --name "New" click'
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("still fails when eval pierces the app iframe from the main frame", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser eval \"document.querySelector('iframe').contentDocument.querySelector('button').click()\""
    )
  );

  assert.ok(comparison.hardMismatches > 0);
  assert.match(comparison.rows.join("\n"), /ran eval before selecting/u);
});

test("allows logging in on the main document when the app open lands on the login page", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/dhis-web-dashboard/"',
      {
        command: "agent-browser snapshot -i",
        stdout:
          'textbox "Username" [ref=e8]\ntextbox "Password" [ref=e9]\nbutton "Log in" [ref=e5]',
      },
      "agent-browser fill @e8 admin; agent-browser fill @e9 district; agent-browser click @e5",
      {
        command: "agent-browser snapshot -i",
        stdout: 'Iframe [ref=e2]\nbutton "Log out" [ref=e4]',
      },
      "agent-browser frame @e2",
      'agent-browser find role button --name "Open menu" click'
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("allows re-entering the app iframe after frame main", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12",
      'agent-browser find role button --name "New" click',
      "agent-browser frame main; agent-browser screenshot /tmp/s.png",
      "agent-browser frame @e12",
      'agent-browser find role button --name "Save" click'
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("allows re-opening the app before entering the iframe", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"; agent-browser record start /tmp/r.webm; agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12",
      'agent-browser find role button --name "New" click'
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("allows a read-only fetch eval before selecting the iframe", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "cat <<'EOF2' | agent-browser eval --stdin\n(async()=>{const r=await fetch('/dhis-web-capture/manifest.webapp');return (await r.json()).version})()\nEOF2",
      "agent-browser frame @e12"
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("fails when a heredoc eval pierces the iframe before selecting it", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "cat <<'EOF2' | agent-browser eval --stdin\ndocument.querySelector('iframe').contentDocument.querySelector('button').click()\nEOF2"
    )
  );

  assert.ok(comparison.hardMismatches > 0);
  assert.match(comparison.rows.join("\n"), /ran eval before selecting/u);
});
