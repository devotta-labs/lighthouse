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
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { useCurrentUser } from "@/components/auth-boundary";
import { authClient } from "@/lib/auth-client";

export const AppSidebar = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { isMobile } = useSidebar();
  const currentUser = useCurrentUser();

  const signOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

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
          <span className="text-sm font-semibold">Lighthouse</span>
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
        {currentUser.role === "admin" && (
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
      <SidebarFooter appearance="divided">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    appearance="profile"
                    className="h-auto"
                    size="lg"
                  />
                }
              >
                <div className="bg-sidebar-accent flex size-6 items-center justify-center text-xs font-semibold">
                  {currentUser.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <span className="block truncate">{currentUser.name}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {currentUser.email}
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
                      <span className="text-foreground truncate font-medium">
                        {currentUser.name}
                      </span>
                      <span className="truncate text-xs">
                        {currentUser.email}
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
};
