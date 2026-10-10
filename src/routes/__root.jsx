import { QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useNavigate,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect } from "react";
import appCss from "../styles.css?url";
import { AppProvider, useApp } from "@/lib/barangay-store";
import ResidentShell from "@/components/ResidentShell";
import { AdminProvider, useAdmin } from "@/lib/admin-store";
import { AdminShell } from "@/components/AdminShell";
import logo from "@/assets/barangay-logo.png";
function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
function ErrorComponent({ error, reset }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}
export const Route = createRootRouteWithContext()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "E-Barangay 902 Management System" },
      {
        name: "description",
        content: "Public information and resident services for Barangay 902, Maynila.",
      },
      { name: "author", content: "Barangay 902" },
      { property: "og:title", content: "E-Barangay 902" },
      {
        property: "og:description",
        content: "Public information and resident services for Barangay 902, Maynila.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});
function RootShell({ children }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
const RESIDENT_PATHS = [
  "/dashboard",
  "/report",
  "/my-reports",
  "/request-document",
  "/my-requests",
  "/feedback",
  "/profile",
];
// FR-17: announcements must be publicly viewable without logging in, so
// this path is intentionally excluded from RESIDENT_PATHS above. Signed-in,
// verified residents still get the full resident nav (PortalGate below);
// everyone else sees the same page under a minimal public header instead
// of being redirected away.
function PublicShell({ children }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-primary px-5 py-3.5 text-primary-foreground">
        <Link to="/" className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white">
            <img src={logo} alt="Barangay 902 logo" className="h-7 w-7 object-contain" />
          </span>
          <span>
            <strong className="block text-sm font-bold leading-tight">E-Barangay 902</strong>
            <span className="block text-xs text-primary-foreground/60">
              Zone 100 · District 6 · Maynila
            </span>
          </span>
        </Link>
        <Link
          to="/"
          className="rounded-md border border-primary-foreground/30 px-3 py-1.5 text-xs font-semibold transition hover:bg-primary-foreground/10"
        >
          ← Back to Home
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
    </div>
  );
}
function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <AdminProvider>
          <PortalGate />
        </AdminProvider>
      </AppProvider>
    </QueryClientProvider>
  );
}
function PortalGate() {
  const { user, restored } = useApp();
  const { admin, adminRestored } = useAdmin();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  const isAnnouncements = pathname === "/announcements";
  const isResidentArea = RESIDENT_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  // Only verified resident accounts may open the resident portal.
  const residentAllowed =
    Boolean(user) && user?.status !== "Pending Verification" && user?.status !== "Rejected";
  useEffect(() => {
    if (isResidentArea && !residentAllowed && restored) navigate({ to: "/" });
    if (isAdminArea && !admin && adminRestored) navigate({ to: "/" });
  }, [isResidentArea, isAdminArea, restored, adminRestored, residentAllowed, admin, navigate]);
  if (isAnnouncements) {
    // Give a signed-in, verified resident the normal resident nav; anyone
    // else (not signed in, pending, or rejected) still gets the page, just
    // under the public header instead of the resident sidebar.
    if (residentAllowed) {
      return (
        <ResidentShell>
          <Outlet />
        </ResidentShell>
      );
    }
    return (
      <PublicShell>
        <Outlet />
      </PublicShell>
    );
  }
  if (isAdminArea) {
    if (!admin)
      return (
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Opening the admin portal…</p>
        </div>
      );
    return (
      <AdminShell>
        <Outlet />
      </AdminShell>
    );
  }
  if (isResidentArea) {
    if (!residentAllowed) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Opening the resident portal…</p>
        </div>
      );
    }
    return (
      <ResidentShell>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </ResidentShell>
    );
  }
  return <Outlet />;
}
