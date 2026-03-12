"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import type { Profile } from "@/lib/types";

interface AdminUser {
  id: string;
  email: string | undefined;
  created_at: string;
  last_sign_in_at: string | null;
  provider: string;
  profile: Profile | null;
}

export default function AdminPage() {
  const { user, session } = useAuth();
  const router = useRouter();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;

    fetch("/api/admin/is-superadmin", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        setIsSuperAdmin(data.isSuperAdmin);
        if (!data.isSuperAdmin) {
          router.replace("/");
        } else {
          loadUsers();
        }
      })
      .catch(() => {
        setIsSuperAdmin(false);
        router.replace("/");
      });
  }, [session]);

  async function loadUsers() {
    if (!session) return;
    setError(null);

    const res = await fetch("/api/admin/users", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to load users");
      setLoading(false);
      return;
    }

    const data = await res.json();
    setUsers(data.users);
    setLoading(false);
  }

  async function handleDelete(userId: string, email?: string) {
    if (!session) return;
    if (
      !confirm(
        `Delete ${email || "this user"}? This permanently removes their account, profile, and all memberships. This cannot be undone.`
      )
    )
      return;

    setDeleting(userId);

    const res = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId }),
    });

    if (!res.ok) {
      const data = await res.json();
      alert("Error: " + (data.error || "Failed to delete user"));
    } else {
      setUsers((prev) => prev.filter((u) => u.id !== userId));
    }
    setDeleting(null);
  }

  if (isSuperAdmin === null || (isSuperAdmin && loading)) {
    return <p className="text-warm-500">Loading...</p>;
  }
  if (!isSuperAdmin) return null;

  return (
    <div>
      <h1 className="text-2xl font-bold text-warm-900 mb-2">
        User Management
      </h1>
      <p className="text-warm-500 text-sm mb-4">
        View and manage all registered users ({users.length} total)
      </p>
      <Link
        href="/admin/invites"
        className="inline-block text-sm text-amber-700 hover:text-amber-800 font-medium mb-6 transition-colors"
      >
        View Invite Management &rarr;
      </Link>

      {error && (
        <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mb-6">
          {error}
        </div>
      )}

      <div className="space-y-2">
        {users.map((u) => (
          <div
            key={u.id}
            className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              {u.profile?.avatar_url && (
                <img
                  src={u.profile.avatar_url}
                  alt=""
                  className="w-9 h-9 rounded-full"
                />
              )}
              <div>
                <p className="font-medium text-warm-900">
                  {u.profile?.display_name || u.email || "Unknown"}
                  {u.id === user?.id && (
                    <span className="text-warm-400 text-xs ml-2">(you)</span>
                  )}
                </p>
                <p className="text-xs text-warm-500">
                  {u.email}
                  {u.provider !== "email" && (
                    <span className="ml-1 text-warm-400">
                      via {u.provider}
                    </span>
                  )}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  {u.profile ? (
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded ${
                        u.profile.role === "owner"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-sage-100 text-sage-800"
                      }`}
                    >
                      {u.profile.role}
                    </span>
                  ) : (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-warm-100 text-warm-500">
                      no profile
                    </span>
                  )}
                  {u.profile?.onboarding_completed === false && (
                    <span className="text-xs text-warm-400">
                      (onboarding incomplete)
                    </span>
                  )}
                  <span className="text-xs text-warm-400">
                    · Joined {new Date(u.created_at).toLocaleDateString()}
                  </span>
                  {u.last_sign_in_at && (
                    <span className="text-xs text-warm-400">
                      · Last seen{" "}
                      {new Date(u.last_sign_in_at).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {u.id !== user?.id && (
              <button
                onClick={() => handleDelete(u.id, u.email)}
                disabled={deleting === u.id}
                className="text-xs text-warm-400 hover:text-red-600 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {deleting === u.id ? "Deleting..." : "Delete"}
              </button>
            )}
          </div>
        ))}
      </div>

      {users.length === 0 && !error && (
        <div className="bg-white p-6 rounded-xl border border-warm-200 text-center">
          <p className="text-warm-500 text-sm">No users found.</p>
        </div>
      )}
    </div>
  );
}
