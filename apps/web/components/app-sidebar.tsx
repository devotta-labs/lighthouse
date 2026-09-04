"use client";

import {
  CaretUpDownIcon,
  GearIcon,
  KanbanIcon,
  SignOutIcon,
  SparkleIcon,
  TerminalWindowIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { api } from "@workspace/backend/convex/_generated/api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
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
  useSidebar,
} from "@workspace/ui/components/sidebar";
import { useQuery } from "convex/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isMobile } = useSidebar();
  const { data: session } = authClient.useSession();
  const userRole = useQuery(api.users.myRole);

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1.5">
          <Image
            alt="DHIS2"
            className="h-auto w-7"
            height={182}
            src="/dhis2-logo.svg"
            width={200}
          />
          <span className="font-semibold text-sm">Lighthouse</span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/triage"}
                  render={<Link href="/triage" />}
                >
                  <KanbanIcon />
                  <span>Triage</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={
                    pathname === "/skills" || pathname.startsWith("/skills/")
                  }
                  render={<Link href="/skills" />}
                >
                  <SparkleIcon />
                  <span>Skills</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {userRole === "admin" && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname.startsWith("/workbench")}
                    render={<Link href="/workbench" />}
                  >
                    <TerminalWindowIcon />
                    <span>Workbench</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname === "/admin/users"}
                    render={<Link href="/admin/users" />}
                  >
                    <UsersIcon />
                    <span>People</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname === "/settings"}
                    render={<Link href="/settings" />}
                  >
                    <GearIcon />
                    <span>Settings</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<SidebarMenuButton className="h-auto py-2" size="lg" />}
              >
                <div className="flex size-6 items-center justify-center bg-sidebar-accent font-semibold text-[10px]">
                  {session?.user.name?.slice(0, 1).toUpperCase() ?? "L"}
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <span className="block truncate">
                    {session?.user.name ?? "Lighthouse Operator"}
                  </span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {session?.user.email}
                  </span>
                </div>
                <CaretUpDownIcon className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                side={isMobile ? "bottom" : "right"}
                sideOffset={4}
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span className="truncate font-medium text-foreground">
                        {session?.user.name ?? "Lighthouse Operator"}
                      </span>
                      <span className="truncate text-[10px]">
                        {session?.user.email}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut}>
                  <SignOutIcon />
                  Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
