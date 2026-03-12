"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import type { Profile } from "@/lib/types";

type StatusFilter = "all" | "pending" | "expired" | "accepted" | "declined";

interface AdminInvite {
  id: string;
  household_id: string;
  invited_email: string;
  invited_by: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  accepted_at: string | null;
  expires_at: string;
  household: { name: string } | null;
  inviter: Pick<Profile, "display_name" | "email"> | null;
}

export default function AdminInvitesPage() {
  const { session } = useAuth();
  const router = useRouter();

  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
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
          loadInvites();
        }
      })
      .catch(() => {
        setIsSuperAdmin(false);
        router.replace("/");
      });
  }, [session]);

  async function loadInvites() {
    if (!session) return;
    setError(null);

    const res = await fetch("/api/admin/invites", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to load invites");
      setLoading(false);
      return;
    }

    const data = await res.json();
    setInvites(data.invites);
    setLoading(false);
  }

  async function handleCancel(inviteId: string, email: string) {
    if (!session) return;
    if (!confirm(`Cancel the invite to ${email}? This cannot be undone.`))
      return;

    setCancelling(inviteId);

    const res = await fetch("/api/admin/invites", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inviteId }),
    });

    if (!res.ok) {
      const data = await res.json();
      alert("Error: " + (data.error || "Failed to cancel invite"));
    } else {
      setInvites((prev) =>
        prev.map((inv) =>
          inv.id === inviteId ? { ...inv, status: "declined" as const } : inv
        )
      );
    }
    setCancelling(null);
  }

  // Derive effective status (separating "expired" from "pending")
  function getEffectiveStatus(
    invite: AdminInvite
  ): "pending" | "expired" | "accepted" | "declined" {
    if (
      invite.status === "pending" &&
      new Date(invite.expires_at) < new Date()
    ) {
      return "expired";
    }
    return invite.status;
  }

  const filteredInvites = invites.filter((inv) => {
    if (filter === "all") return true;
    return getEffectiveStatus(inv) === filter;
  });

  // Count for each filter
  const counts = invites.reduce(
    (acc, inv) => {
      const s = getEffectiveStatus(inv);
      acc[s] = (acc[s] || 0) + 1;
      acc.all++;
      return acc;
    },
    { all: 0, pending: 0, expired: 0, accepted: 0, declined: 0 } as Record<
      StatusFilter,
      number
    >
  );

  function statusBadge(status: "pending" | "expired" | "accepted" | "declined") {
    const styles: Record<string, string> = {
      pending: "bg-amber-100 text-amber-800",
      expired: "bg-warm-100 text-warm-500",
      accepted: "bg-sage-100 text-sage-800",
      declined: "bg-warm-100 text-warm-500",
    };
    return (
      <span
        className={`text-xs px-1.5 py-0.5 rounded ${styles[status] || ""}`}
      >
        {status}
      </span>
    );
  }

  if (isSuperAdmin === null || (isSuperAdmin && loading)) {
    return <p className="text-warm-500">Loading...</p>;
  }
  if (!isSuperAdmin) return null;

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Link
          href="/admin"
          className="text-warm-400 hover:text-warm-600 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z"
              clipRule="evenodd"
            />
          </svg>
        </Link>
        <h1 className="text-2xl font-bold text-warm-900">
          Invite Management
        </h1>
      </div>
      <p className="text-warm-500 text-sm mb-6">
        Review and manage all household invites across the system (
        {invites.length} total)
      </p>

      {error && (
        <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mb-6">
          {error}
        </div>
      )}

      {/* Filter chips */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {(
          ["all", "pending", "expired", "accepted", "declined"] as StatusFilter[]
        ).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              filter === f
                ? "bg-amber-600 text-white border-amber-600"
                : "bg-white text-warm-600 border-warm-300 hover:border-warm-400"
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)} ({counts[f]})
          </button>
        ))}
      </div>

      {/* Invite list */}
      <div className="space-y-2">
        {filteredInvites.map((inv) => {
          const effective = getEffectiveStatus(inv);
          const canCancel = effective === "pending";

          return (
            <div
              key={inv.id}
              className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium text-warm-900">
                    {inv.invited_email}
                  </p>
                  {statusBadge(effective)}
                </div>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-xs text-warm-500">
                    {inv.household?.name ?? "Unknown household"}
                  </span>
                  <span className="text-xs text-warm-400">&middot;</span>
                  <span className="text-xs text-warm-400">
                    Sent by{" "}
                    {inv.inviter?.display_name || inv.inviter?.email || "Unknown"}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-warm-400">
                    Sent {new Date(inv.created_at).toLocaleDateString()}
                  </span>
                  <span className="text-xs text-warm-400">&middot;</span>
                  <span className="text-xs text-warm-400">
                    {effective === "expired"
                      ? `Expired ${new Date(inv.expires_at).toLocaleDateString()}`
                      : `Expires ${new Date(inv.expires_at).toLocaleDateString()}`}
                  </span>
                </div>
              </div>
              {canCancel && (
                <button
                  onClick={() => handleCancel(inv.id, inv.invited_email)}
                  disabled={cancelling === inv.id}
                  className="text-xs text-warm-400 hover:text-red-600 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {cancelling === inv.id ? "Cancelling..." : "Cancel"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {filteredInvites.length === 0 && !error && (
        <div className="bg-white p-6 rounded-xl border border-warm-200 text-center">
          <p className="text-warm-500 text-sm">
            {filter === "all"
              ? "No invites found."
              : `No ${filter} invites found.`}
          </p>
        </div>
      )}
    </div>
  );
}
