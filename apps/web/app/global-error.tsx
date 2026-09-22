"use client";

import NextError from "next/error";
import { useEffect } from "react";
import { captureAppError } from "@/lib/telemetry/client";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => captureAppError(error), [error]);
  return (
    <html lang="en">
      <body>
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
