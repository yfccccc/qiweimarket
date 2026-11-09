import { AdminShell } from "@/components/admin/admin-shell";
import "./admin.css";
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell testEnvironment={process.env.NODE_ENV !== "production" && process.env.AUTH_MODE === "test"}>{children}</AdminShell>;
}
