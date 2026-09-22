interface WorkflowCapability {
  hash: string;
  token: string;
}

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");

export const createWorkflowCapability =
  async (): Promise<WorkflowCapability> => {
    const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

    const hash = toHex(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))
    );

    return { hash, token };
  };
