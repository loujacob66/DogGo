"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useProfile } from "@/lib/profile-context";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";

const ownerNavLinks = [
  { href: "/", label: "Dashboard" },
  { href: "/dogs", label: "Dogs" },
  { href: "/walks", label: "Walks" },
  { href: "/household", label: "Household" },
];

const walkerNavLinks = [
  { href: "/", label: "Dashboard" },
  { href: "/walks", label: "Walks" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, session, loading: authLoading, signOut } = useAuth();
  const { profile, household, loading: profileLoading } = useProfile();
  const pathname = usePathname();
  const router = useRouter();

  const loading = authLoading || profileLoading;

  const isAuthPage =
    pathname === "/login" || pathname.startsWith("/auth/");
  const isOnboarding = pathname === "/onboarding";
  const isSkipNavPage = isAuthPage || isOnboarding;

  // Redirect unauthenticated users to login
  useEffect(() => {
    if (!loading && !user && !isAuthPage) {
      router.replace("/login");
    }
  }, [loading, user, isAuthPage, router]);

  // Redirect users who haven't completed onboarding
  useEffect(() => {
    if (!loading && user && !isSkipNavPage) {
      if (!profile || !profile.onboarding_completed) {
        router.replace("/onboarding");
      }
    }
  }, [loading, user, profile, isSkipNavPage, router]);

  // Check if user is the system superadmin (for Admin nav link)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    if (!session) {
      setIsSuperAdmin(false);
      return;
    }
    fetch("/api/admin/is-superadmin", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((res) => res.json())
      .then((data) => setIsSuperAdmin(data.isSuperAdmin))
      .catch(() => setIsSuperAdmin(false));
  }, [session]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-warm-50">
        <p className="text-warm-400">Loading...</p>
      </div>
    );
  }

  // Auth pages and onboarding render without nav
  if (isSkipNavPage) {
    return <>{children}</>;
  }

  if (!user || !profile?.onboarding_completed) {
    return null;
  }

  const navLinks =
    profile.role === "walker" ? walkerNavLinks : ownerNavLinks;

  return (
    <>
      <nav className="bg-white border-b border-warm-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-3">
              <Link href="/" className="text-xl font-bold text-amber-700">
                DogGo
              </Link>
              {household && (
                <span className="text-sm text-warm-400 hidden sm:inline">
                  {household.name}
                </span>
              )}
            </div>
            <div className="flex items-center gap-6">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-sm transition-colors ${
                    pathname === link.href
                      ? "text-amber-700 font-medium"
                      : "text-warm-600 hover:text-warm-900"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              {isSuperAdmin && (
                <Link
                  href="/admin"
                  className={`text-sm transition-colors ${
                    pathname.startsWith("/admin")
                      ? "text-amber-700 font-medium"
                      : "text-warm-600 hover:text-warm-900"
                  }`}
                >
                  Admin
                </Link>
              )}
              <div className="flex items-center gap-3 ml-4 pl-4 border-l border-warm-200">
                {(profile.avatar_url ||
                  user.user_metadata?.avatar_url) && (
                  <img
                    src={
                      profile.avatar_url ||
                      user.user_metadata?.avatar_url
                    }
                    alt=""
                    className="w-7 h-7 rounded-full"
                  />
                )}
                <Link
                  href="/profile"
                  className="text-sm text-warm-500 hover:text-warm-700 transition-colors"
                >
                  {profile.display_name || user.email}
                </Link>
                <button
                  onClick={signOut}
                  className="text-sm text-warm-400 hover:text-warm-600 transition-colors"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </>
  );
}
