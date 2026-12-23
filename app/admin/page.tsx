import { redirect } from "next/navigation";

/** So that typing /admin is enough. proxy.ts has already refused anyone who is not an admin. */
export default function AdminHomePage() {
  redirect("/admin/dashboard");
}
