import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { ADMIN_SESSION_COOKIE, verifySessionToken } from "@/lib/chat/session";
import { person } from "@/resources";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const store = await cookies();
  if (await verifySessionToken(store.get(ADMIN_SESSION_COOKIE)?.value)) redirect("/admin");
  return <AdminLogin name={person.name} avatar={person.avatar} />;
}
