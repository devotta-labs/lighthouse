import { notFound } from "next/navigation"

import { requireTriagePageAuthentication } from "@/lib/triage/auth"

const ALLOWED_ORIGIN = "https://dhis2.atlassian.net/"

type SearchParams = Promise<{ url?: string; name?: string }>

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const { name } = await searchParams
  return { title: name ?? "Attachment" }
}

export default async function AttachmentPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  await requireTriagePageAuthentication()

  const { url, name } = await searchParams
  if (!url?.startsWith(ALLOWED_ORIGIN)) notFound()
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <img
        src={url}
        alt={name ?? "Attachment"}
        className="max-h-[calc(100svh-3rem)] max-w-full"
      />
    </div>
  )
}
