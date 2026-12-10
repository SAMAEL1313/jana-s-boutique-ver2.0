import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import ProfileDropdown from "@/components/ProfileDropdown";
import ThemeToggle from "@/components/ThemeToggle";
import Wordmark from "@/components/Wordmark";
import { useAuth } from "@/context/AuthContext";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/admindashboard" },
  { label: "Orders", path: "/admin/orders" },
  { label: "Products", path: "/admin/products" },
  { label: "Customers", path: "/admin/customers" },
  { label: "Activity", path: "/admin/activity" },
];

/**
 * Sidebar + top bar shared by every admin page. Redirects non-admins to the
 * admin login (the API routes enforce this server-side too). Below the md
 * breakpoint the sidebar becomes a row of links above the page and nothing is fixed.
 */
export default function AdminLayout({ title = "Admin Dashboard", children }: { title?: string; children: ReactNode }) {
  const router = useRouter();
  const { currentUser, loading, logout } = useAuth();
  const isAdmin = !!currentUser?.isAdmin;

  useEffect(() => {
    if (!loading && !isAdmin) router.replace("/adminlogin");
  }, [loading, isAdmin, router]);

  if (!isAdmin) return null;

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink md:flex-row">
      {/* Sidebar */}
      <aside className="flex flex-col bg-grove text-grove-ink md:fixed md:top-0 md:left-0 md:h-full md:w-60">
        <Link href="/admindashboard" className="flex justify-center border-b border-grove-line py-4 md:py-6" aria-label="Dashboard">
          <Wordmark size="sm" onGrove />
        </Link>
        <nav className="flex flex-wrap gap-1 px-4 py-3 md:flex-col md:flex-nowrap md:py-6">
          {NAV_ITEMS.map((item) => {
            const active = router.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`rounded-sm border-b-2 px-3 py-2 font-display text-base transition-colors md:border-b-0 md:border-l-2 md:px-4 md:py-2.5 md:text-lg ${
                  active
                    ? "border-grove-gold bg-white/10 text-grove-ink"
                    : "border-transparent text-grove-ink/70 hover:bg-white/5 hover:text-grove-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Top bar */}
      <header className="relative z-40 flex items-center justify-between border-b border-line bg-paper/90 px-4 py-4 backdrop-blur-md md:fixed md:top-0 md:right-0 md:left-60 md:px-8 md:py-5">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="font-display text-2xl font-medium">{title}</h1>
        </div>
        <div className="flex items-center gap-4">
          <ThemeToggle />
          <ProfileDropdown email={currentUser?.email} onSignOut={() => logout("/adminlogin")} />
        </div>
      </header>

      {/* min-w-0 flex-1, not w-full: with the sidebar margin, w-full made the page 15rem wider than the screen. */}
      <main className="min-w-0 flex-1 px-4 pt-6 pb-16 md:ml-60 md:px-8 md:pt-32">{children}</main>
    </div>
  );
}
