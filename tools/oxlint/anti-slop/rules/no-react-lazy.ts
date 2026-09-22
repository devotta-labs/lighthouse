import { defineRule } from "@oxlint/plugins";

import { resolveVariable } from "../shared/scope.ts";

import type { ESTree, SourceCode } from "@oxlint/plugins";

function isReactObject(sourceCode: SourceCode, node: ESTree.Expression): boolean {
  if (node.type !== "Identifier") return false;
  const variable = resolveVariable(sourceCode, node);
  return variable?.defs.some((definition) =>
    definition.type === "ImportBinding" &&
    definition.parent?.type === "ImportDeclaration" &&
    definition.parent.source.value === "react" &&
    (definition.node.type === "ImportDefaultSpecifier" ||
      definition.node.type === "ImportNamespaceSpecifier")
  ) ?? false;
}

/** Keep component boundaries explicit and loading states tied to client data. */
export const noReactLazyRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Disallow custom React.lazy splitting; use static component imports and local loading states.",
    },
    schema: [],
    messages: {
      lazy: "Use a static component import and a local data loading state instead of React.lazy splitting.",
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "react" || node.importKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.type !== "ImportSpecifier" || specifier.importKind === "type") continue;
          const name = specifier.imported.type === "Identifier"
            ? specifier.imported.name : specifier.imported.value;
          if (name === "lazy") context.report({ node: specifier, messageId: "lazy" });
        }
      },
      MemberExpression(node) {
        if (!isReactObject(context.sourceCode, node.object)) return;
        const name = node.computed
          ? node.property.type === "Literal" ? node.property.value : null
          : node.property.type === "Identifier" ? node.property.name : null;
        if (name === "lazy") context.report({ node, messageId: "lazy" });
      },
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern" || !node.init || !isReactObject(context.sourceCode, node.init)) return;
        for (const property of node.id.properties) {
          if (property.type !== "Property") continue;
          const name = property.key.type === "Identifier" && !property.computed
            ? property.key.name : property.key.type === "Literal" ? property.key.value : null;
          if (name === "lazy") context.report({ node: property, messageId: "lazy" });
        }
      },
      ExportNamedDeclaration(node) {
        if (node.source?.value !== "react" || node.exportKind === "type") return;
        for (const specifier of node.specifiers) {
          if (specifier.exportKind === "type") continue;
          const name = specifier.local.type === "Identifier"
            ? specifier.local.name : specifier.local.value;
          if (name === "lazy") context.report({ node: specifier, messageId: "lazy" });
        }
      },
    };
  },
});
