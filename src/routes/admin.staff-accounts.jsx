import { createFileRoute } from "@tanstack/react-router";
import { StaffAccountsPage } from "@/components/StaffAccountsPage";
export const Route = createFileRoute("/admin/staff-accounts")({
  head: () => ({
    meta: [
      { title: "Staff Accounts — E-Barangay 902" },
      { name: "description", content: "Create and deactivate Barangay 902 staff/admin accounts." },
      { property: "og:title", content: "Staff Accounts — E-Barangay 902" },
      {
        property: "og:description",
        content: "Create and deactivate Barangay 902 staff/admin accounts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StaffAccountsPage,
});
