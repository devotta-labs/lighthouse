import type { AdfNode } from "@workspace/backend/jira";

const inline = (node: AdfNode): string => {
  if (node.type === "text") {
    const link = node.marks?.find((mark) => mark.type === "link")?.attrs?.href;
    const text = node.text ?? "";

    return link && link !== text ? `${text} (${link})` : text;
  }

  if (node.type === "hardBreak") {
    return "\n";
  }

  if (node.type === "mention") {
    return node.text ?? "@user";
  }

  if (node.type === "emoji") {
    return node.text ?? "";
  }

  if (node.type === "inlineCard") {
    return node.attrs?.url ?? "";
  }

  return (node.content ?? []).map(inline).join("");
};

const block = (node: AdfNode, indent = ""): string => {
  const children = node.content ?? [];

  switch (node.type) {
    case "paragraph": {
      return indent + inline(node);
    }

    case "heading": {
      return `${indent}${"#".repeat(node.attrs?.level ?? 1)} ${inline(node)}`;
    }

    case "codeBlock": {
      return `${indent}\`\`\`\n${inline(node)}\n\`\`\``;
    }

    case "blockquote": {
      return children.map((child) => block(child, `${indent}> `)).join("\n");
    }

    case "bulletList":
    case "orderedList": {
      return children
        .map((item, index) => {
          const marker = node.type === "orderedList" ? `${index + 1}. ` : "- ";

          return (item.content ?? [])
            .map((child, childIndex) =>
              block(child, childIndex === 0 ? indent + marker : `${indent}  `)
            )
            .join("\n");
        })
        .join("\n");
    }

    case "table": {
      return children
        .map(
          (row) =>
            `${indent}| ${(row.content ?? [])
              .map((cell) =>
                (cell.content ?? [])
                  .map((cellChild) => block(cellChild))
                  .join(" ")
                  .replaceAll("\n", " ")
              )
              .join(" | ")} |`
        )
        .join("\n");
    }

    case "mediaSingle":
    case "mediaGroup": {
      return `${indent}[embedded media]`;
    }

    case "rule": {
      return `${indent}---`;
    }

    case "panel": {
      return children.map((child) => block(child, indent)).join("\n");
    }

    default: {
      return children.map((child) => block(child, indent)).join("\n\n");
    }
  }
};

export const adfToText = (doc: AdfNode | null | undefined): string => {
  if (!doc) {
    return "";
  }

  return (doc.content ?? [])
    .flatMap((node) => {
      const text = block(node);

      return text.trim().length > 0 ? [text] : [];
    })
    .join("\n\n");
};
