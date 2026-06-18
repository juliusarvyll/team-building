import { QueryProvider } from "@/components/query-provider";
import { AdminDashboard } from "@/components/admin-dashboard";

export default function AdminPage() {
  return (
    <QueryProvider>
      <AdminDashboard />
    </QueryProvider>
  );
}
