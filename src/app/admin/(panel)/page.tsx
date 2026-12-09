import { AdminInbox } from "@/components/admin/AdminInbox";
import { person, social } from "@/resources";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  return (
    <AdminInbox
      name={person.name}
      avatar={person.avatar}
      whatsappLink={social.find((s) => s.icon === "whatsapp")?.link ?? ""}
    />
  );
}
