import { RuleTester } from "eslint";
import { describe, it } from "node:test";

import plugin from "../index.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { ecmaVersion: "latest", sourceType: "module" } });

tester.run("no-react-lazy", plugin.rules["no-react-lazy"], {
  valid: [
    'import { ReviewPlayground } from "./review-playground.js";',
    'const data = import("./data.js");',
    'import { lazy } from "other-library"; lazy();',
    'import React from "react"; React.useState();',
    'const React = { lazy() {} }; React.lazy();',
    'import React from "react"; function example(React) { return React.lazy(); }',
    'import * as React from "react"; const { useState } = React;',
    'export { useState } from "react";',
    'export { lazy } from "other-library";',
  ],
  invalid: [
    'import { lazy } from "react"; lazy(() => import("./page.js"));',
    'import { lazy as split } from "react"; split(() => import("./page.js"));',
    'import React from "react"; React.lazy(() => import("./page.js"));',
    'import * as R from "react"; R.lazy(() => import("./page.js"));',
    'import React from "react"; React["lazy"](() => import("./page.js"));',
    'import React from "react"; const split = React.lazy;',
    'import React from "react"; const { lazy: split } = React;',
    'import * as R from "react"; const { ["lazy"]: split } = R;',
    'export { lazy as split } from "react";',
  ].map((code) => ({ code, errors: [{ messageId: "lazy" }] })),
});
