import { init, vercelAIIntegration } from "@sentry/nextjs";
import { sentryOptions } from "./lib/telemetry/options";

init({
  ...sentryOptions,
  integrations: [
    vercelAIIntegration({ recordInputs: false, recordOutputs: false }),
  ],
});
