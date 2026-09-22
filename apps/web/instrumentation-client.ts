import { captureRouterTransitionStart, init } from "@sentry/nextjs";
import { sentryOptions } from "./lib/telemetry/options";

init(sentryOptions);
export const onRouterTransitionStart = captureRouterTransitionStart;
