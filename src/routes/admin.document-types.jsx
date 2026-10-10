import { createFileRoute } from "@tanstack/react-router";
import { DocumentTypesPage } from "@/components/DocumentTypesPage";

export const Route = createFileRoute("/admin/document-types")({
  head: () => ({
    meta: [
      { title: "Document Types — E-Barangay 902" },
      {
        name: "description",
        content: "Define document types, required proofs, validity period, and fee.",
      },
      { property: "og:title", content: "Document Types — E-Barangay 902" },
      {
        property: "og:description",
        content: "Define document types, required proofs, validity period, and fee.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DocumentTypesPage,
});
