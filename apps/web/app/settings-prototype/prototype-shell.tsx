"use client";

import {
  CaretUpDownIcon,
  FlaskIcon,
  GearSixIcon,
  KanbanIcon,
  SignOutIcon,
  SparkleIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@workspace/ui/components/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Separator } from "@workspace/ui/components/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@workspace/ui/components/sidebar";
import Image from "next/image";
import Link from "next/link";

export type NavPlacement = "footer" | "sidebar";

function PrototypeSidebar({ nav }: { nav: NavPlacement }) {
  const { isMobile } = useSidebar();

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
                <SidebarMenuButton render={<Link href="/triage" />}>
                  <KanbanIcon />
                  <span>Triage</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton render={<Link href="#workbench" />}>
                  <FlaskIcon />
                  <span>Workbench</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton render={<Link href="/skills" />}>
                  <SparkleIcon />
                  <span>Skills</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {nav === "sidebar" && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive
                    render={<Link href="/settings-prototype" />}
                  >
                    <GearSixIcon />
                    <span>Settings</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Admin</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton render={<Link href="/admin/users" />}>
                  <UsersIcon />
                  <span>People</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<SidebarMenuButton className="h-auto py-2" size="lg" />}
              >
                <div className="flex size-6 items-center justify-center bg-sidebar-accent font-semibold text-[10px]">
                  L
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <span className="block truncate">Lighthouse Operator</span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    admin@dhis2.org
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
                        Lighthouse Operator
                      </span>
                      <span className="truncate text-[10px]">
                        admin@dhis2.org
                      </span>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {nav === "footer" && (
                  <>
                    <DropdownMenuItem
                      render={<Link href="/settings-prototype" />}
                    >
                      <GearSixIcon />
                      Settings
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem>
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

export function PrototypeShell({
  children,
  nav,
}: {
  children: React.ReactNode;
  nav: NavPlacement;
}) {
  return (
    <SidebarProvider>
      <PrototypeSidebar nav={nav} />
      <SidebarInset className="h-svh min-w-0">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator className="mr-2" orientation="vertical" />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block">
                <BreadcrumbLink href="/triage">Lighthouse</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem>
                <BreadcrumbPage>Settings (prototype)</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto p-4">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
