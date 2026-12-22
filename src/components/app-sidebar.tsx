import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Contact, Info, LayoutDashboard, Mail, UsersRound } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAgentData, useHandovers } from "@/hooks/use-agent-data";

const items = [
  { title: "Overview", url: "/", icon: LayoutDashboard },
  { title: "Handover queue", url: "/handover", icon: UsersRound },
  { title: "Outbox", url: "/outbox", icon: Mail },
  { title: "Team", url: "/team", icon: Contact },
  { title: "Live run", url: "/live", icon: Activity },
  { title: "About", url: "/about", icon: Info },
] as const;

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-sidebar-primary" />
      <path
        d="M8 20.5 13 15l4 3.5L24 10"
        fill="none"
        className="stroke-sidebar-primary-foreground"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="10" r="2.4" className="fill-sidebar-primary-foreground" />
      <path
        d="M8 24.5h16"
        className="stroke-sidebar-primary-foreground"
        strokeOpacity=".45"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppSidebar() {
  const { state, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { summary } = useAgentData();
  const { kpis } = useHandovers();

  const isActive = (url: string) =>
    url === "/"
      ? pathname === "/"
      : pathname.startsWith(url) || (url === "/handover" && pathname.startsWith("/accounts"));

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-4">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setOpenMobile(false)}>
          <LogoMark className="size-8 shrink-0" />
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-display text-sm font-bold text-sidebar-accent-foreground">
                Scaled CS Agent
              </span>
              <span className="block truncate text-[11px] text-sidebar-foreground/60">
                Customer success console
              </span>
            </span>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/50">Console</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                    <Link to={item.url} onClick={() => setOpenMobile(false)}>
                      <item.icon className="size-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                  {item.url === "/handover" && summary.sentToHuman > 0 ? (
                    <SidebarMenuBadge className="bg-sidebar-primary text-sidebar-primary-foreground">
                      {summary.sentToHuman}
                    </SidebarMenuBadge>
                  ) : null}
                  {item.url === "/outbox" && kpis.drafts > 0 ? (
                    <SidebarMenuBadge className="bg-watch text-sidebar">
                      {kpis.drafts}
                    </SidebarMenuBadge>
                  ) : null}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {!collapsed && (
        <SidebarFooter className="p-3">
          <p className="rounded-lg bg-sidebar-accent/60 p-3 text-xs leading-relaxed text-sidebar-foreground/75">
            AI handles the volume, humans handle what matters.
          </p>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
