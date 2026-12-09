import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminLogin } from "@/components/admin/AdminLogin";
import { verifyAdminSession } from "@/lib/chat/adminAuth";
import { ADMIN_SESSION_COOKIE } from "@/lib/chat/session";
import { person } from "@/resources";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const store = await cookies();
  if (await verifyAdminSession(store.get(ADMIN_SESSION_COOKIE)?.value)) redirect("/admin");
  return <AdminLogin name={person.name} avatar={person.avatar} />;
}
