"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Flex } from "@once-ui-system/core";
import { RouteGuard } from "@/components/RouteGuard";
import { ScrollProgress } from "@/components/motion/ScrollProgress";

type SiteShellProps = {
  header: ReactNode;
  footer: ReactNode;
  chat: ReactNode;
  children: ReactNode;
};

/**
 * Decides which chrome wraps the page. The public site gets the header, the
 * centred main column, the footer and the chat widget; the admin inbox under
 * /admin is a full-screen app and renders bare. Server components are passed
 * in as props so they keep rendering on the server.
 */
export const SiteShell = ({ header, footer, chat, children }: SiteShellProps) => {
  const pathname = usePathname() ?? "";
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <>
      <ScrollProgress />
      <Flex fillWidth minHeight="16" s={{ hide: true }} />
      {header}
      <Flex as="main" id="main-content" zIndex={0} fillWidth padding="l" horizontal="center" flex={1}>
        <Flex horizontal="center" fillWidth minHeight="0">
          <RouteGuard>{children}</RouteGuard>
        </Flex>
      </Flex>
      {footer}
      {chat}
    </>
  );
};
