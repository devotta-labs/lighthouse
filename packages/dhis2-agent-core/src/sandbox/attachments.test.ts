import assert from "node:assert/strict";
import { it } from "node:test";

import { planAttachmentFiles } from "./attachments.ts";

it("sanitizes and de-duplicates turn attachment paths", () => {
  const planned = planAttachmentFiles([
    {
      filename: "../example.csv",
      mimeType: "text/csv",
      size: 1,
      url: "https://example.com/first",
    },
    {
      filename: "example.csv",
      mimeType: "text/csv",
      size: 1,
      url: "https://example.com/second",
    },
  ]);

  assert.deepEqual(
    planned.map((attachment) => attachment.path),
    ["attachments/example.csv", "attachments/1-example.csv"]
  );
});
