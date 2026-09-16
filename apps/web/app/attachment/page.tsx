import { notFound } from "next/navigation";

import { LoginRedirect } from "@/components/login-redirect";
import { getCurrentUser } from "@/lib/current-user-server";
import { requireTriagePageAuthentication } from "@/lib/triage/auth";

const ALLOWED_ORIGIN = "https://dhis2.atlassian.net";

function allowedAttachmentUrl(value: string | undefined) {
  if (!value) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.origin !== ALLOWED_ORIGIN) {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  return parsed.toString();
}

type SearchParams = Promise<{ url?: string; name?: string }>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { name } = await searchParams;
  return { title: name ?? "Attachment" };
}

export default async function AttachmentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  if (!(await getCurrentUser())) {
    return <LoginRedirect />;
  }
  await requireTriagePageAuthentication();

  const { url, name } = await searchParams;
  const attachmentUrl = allowedAttachmentUrl(url);
  if (!attachmentUrl) {
    notFound();
  }
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <img
        alt={name ?? "Attachment"}
        className="max-h-[calc(100svh-3rem)] max-w-full"
        src={attachmentUrl}
      />
    </div>
  );
}
