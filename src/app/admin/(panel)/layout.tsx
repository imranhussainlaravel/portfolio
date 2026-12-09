import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_SESSION_COOKIE, verifySessionToken } from "@/lib/chat/session";

export const dynamic = "force-dynamic";

/** Everything under this group requires a valid admin session cookie. */
export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  if (!(await verifySessionToken(store.get(ADMIN_SESSION_COOKIE)?.value))) redirect("/admin/login");
  return <>{children}</>;
}
