interface AdfNode {
  attrs?: { level?: number; language?: string; href?: string; url?: string };
  content?: AdfNode[];
  marks?: Array<{ type: string; attrs?: { href?: string } }>;
  text?: string;
  type?: string;
}

function inline(node: AdfNode): string {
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
}

function block(node: AdfNode, indent = ""): string {
  const children = node.content ?? [];
  switch (node.type) {
    case "paragraph":
      return indent + inline(node);
    case "heading":
      return `${indent}${"#".repeat(node.attrs?.level ?? 1)} ${inline(node)}`;
    case "codeBlock":
      return `${indent}\`\`\`\n${inline(node)}\n\`\`\``;
    case "blockquote":
      return children.map((child) => block(child, `${indent}> `)).join("\n");
    case "bulletList":
    case "orderedList":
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
    case "table":
      return children
        .map(
          (row) =>
            indent +
            "| " +
            (row.content ?? [])
              .map((cell) =>
                (cell.content ?? [])
                  .map((cellChild) => block(cellChild))
                  .join(" ")
                  .replaceAll("\n", " ")
              )
              .join(" | ") +
            " |"
        )
        .join("\n");
    case "mediaSingle":
    case "mediaGroup":
      return `${indent}[embedded media]`;
    case "rule":
      return `${indent}---`;
    case "panel":
      return children.map((child) => block(child, indent)).join("\n");
    default:
      return children.map((child) => block(child, indent)).join("\n\n");
  }
}

export function adfToText(doc: unknown): string {
  if (!doc || typeof doc !== "object") {
    return "";
  }
  return (((doc as AdfNode).content ?? []) as AdfNode[])
    .map((node) => block(node))
    .filter((text) => text.trim().length > 0)
    .join("\n\n");
}
