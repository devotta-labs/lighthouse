"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { KanbanIcon, SignOutIcon } from "@phosphor-icons/react"

import { authClient } from "@/lib/auth-client"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session } = authClient.useSession()

  async function signOut() {
    await authClient.signOut()
    router.replace("/login")
    router.refresh()
  }

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1.5">
          <Image
            src="/dhis2-logo.svg"
            alt="DHIS2"
            width={200}
            height={182}
            className="h-auto w-7"
          />
          <span className="text-sm font-semibold">Factory</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/triage" />}
                  isActive={pathname === "/triage"}
                >
                  <KanbanIcon />
                  <span>Triage</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={signOut}
              tooltip="Sign out"
              className="h-auto py-2"
            >
              <div className="flex size-6 items-center justify-center bg-sidebar-accent text-[10px] font-semibold">
                {session?.user.name?.slice(0, 1).toUpperCase() ?? "F"}
              </div>
              <div className="min-w-0 flex-1 text-left">
                <span className="block truncate">
                  {session?.user.name ?? "Factory Operator"}
                </span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {session?.user.email}
                </span>
              </div>
              <SignOutIcon />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
