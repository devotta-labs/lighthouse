import { init } from "@sentry/nextjs";
import { sentryOptions } from "./lib/telemetry/options";

init(sentryOptions);
