"use client";

import { useEffect, useState } from "react";
import { useProfile } from "@/lib/profile-context";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import type {
  HouseholdMember,
  HouseholdInvite,
  WalkerHousehold,
  Profile,
} from "@/lib/types";

export default function HouseholdPage() {
  const { user, session } = useAuth();
  const { household, refresh } = useProfile();

  const [members, setMembers] = useState<(HouseholdMember & { profile: Profile })[]>([]);
  const [invites, setInvites] = useState<HouseholdInvite[]>([]);
  const [walkerRequests, setWalkerRequests] = useState<(WalkerHousehold & { profile: Profile })[]>([]);
  const [approvedWalkers, setApprovedWalkers] = useState<(WalkerHousehold & { profile: Profile })[]>([]);
  const [loading, setLoading] = useState(true);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSending, setInviteSending] = useState(false);

  useEffect(() => {
    if (household) loadData();
    else setLoading(false);
  }, [household]);

  async function loadData() {
    if (!household) return;

    const [membersRes, invitesRes, walkersRes] = await Promise.all([
      supabase
        .from("household_members")
        .select("*, profile:profiles(*)")
        .eq("household_id", household.id)
        .order("joined_at"),
      supabase
        .from("household_invites")
        .select("*")
        .eq("household_id", household.id)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false }),
      supabase
        .from("walker_households")
        .select("*, profile:profiles(*)")
        .eq("household_id", household.id)
        .order("requested_at"),
    ]);

    if (membersRes.data)
      setMembers(membersRes.data as (HouseholdMember & { profile: Profile })[]);
    if (invitesRes.data) setInvites(invitesRes.data);
    if (walkersRes.data) {
      const walkers = walkersRes.data as (WalkerHousehold & { profile: Profile })[];
      setWalkerRequests(walkers.filter((w) => w.status === "pending"));
      setApprovedWalkers(walkers.filter((w) => w.status === "approved"));
    }
    setLoading(false);
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!household || !session) return;
    setInviteError(null);
    setInviteSending(true);

    try {
      const res = await fetch("/api/household/invite", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: inviteEmail }),
      });

      const data = await res.json();

      if (!res.ok) {
        setInviteError(data.error || "Failed to send invite");
      } else {
        setInviteEmail("");
        loadData();
        if (data.warning) {
          setInviteError(data.warning);
        }
      }
    } catch {
      setInviteError("Network error. Please try again.");
    }

    setInviteSending(false);
  }

  async function handleWalkerAction(
    walkerHouseholdId: string,
    action: "approved" | "removed"
  ) {
    const updates: Record<string, unknown> = { status: action };
    if (action === "approved") updates.approved_at = new Date().toISOString();

    const { error } = await supabase
      .from("walker_households")
      .update(updates)
      .eq("id", walkerHouseholdId);

    if (!error) {
      loadData();
      refresh();
    } else {
      alert("Error: " + error.message);
    }
  }

  // Derive admin status from local members state
  const isHouseholdAdmin = members.some(
    (m) => m.profile_id === user?.id && m.role === "admin"
  );

  async function handleRemoveMember(profileId: string, displayName: string) {
    if (!session) return;
    if (
      !confirm(
        `Remove ${displayName} from the household? They will lose access but their account will NOT be deleted.`
      )
    )
      return;

    const res = await fetch("/api/household/members", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ profileId }),
    });

    if (!res.ok) {
      const data = await res.json();
      alert("Error: " + (data.error || "Failed to remove member"));
    } else {
      loadData();
      refresh();
    }
  }

  async function cancelInvite(inviteId: string) {
    const { error } = await supabase
      .from("household_invites")
      .update({ status: "declined" })
      .eq("id", inviteId);

    if (!error) loadData();
    else alert("Error: " + error.message);
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;

  if (!household) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-warm-900 mb-6">Household</h1>
        <p className="text-warm-500">No household found.</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-warm-900 mb-2">
        {household.name}
      </h1>
      <p className="text-warm-500 text-sm mb-8">
        Manage your household members, invites, and walkers
      </p>

      {/* Members */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-warm-900 mb-4">Members</h2>
        <div className="space-y-2">
          {members.map((member) => (
            <div
              key={member.profile_id}
              className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                {member.profile?.avatar_url && (
                  <img
                    src={member.profile.avatar_url}
                    alt=""
                    className="w-8 h-8 rounded-full"
                  />
                )}
                <div>
                  <p className="font-medium text-warm-900">
                    {member.profile?.display_name || member.profile?.email || "Unknown"}
                    {member.profile_id === user?.id && (
                      <span className="text-warm-400 text-xs ml-2">(you)</span>
                    )}
                  </p>
                  <p className="text-xs text-warm-500">
                    {member.profile?.email}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-2 py-1 rounded-full ${
                    member.role === "admin"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-warm-100 text-warm-600"
                  }`}
                >
                  {member.role}
                </span>
                {isHouseholdAdmin && member.profile_id !== user?.id && (
                  <button
                    onClick={() =>
                      handleRemoveMember(
                        member.profile_id,
                        member.profile?.display_name ||
                          member.profile?.email ||
                          "this member"
                      )
                    }
                    className="text-xs text-warm-400 hover:text-red-600 transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Invite Form (admin only) */}
      {isHouseholdAdmin && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-warm-900 mb-4">
            Invite a Family Member
          </h2>
          <form
            onSubmit={handleInvite}
            className="bg-white p-4 rounded-xl border border-warm-200 flex gap-3 items-end"
          >
            <div className="flex-1">
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
                placeholder="family@example.com"
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={inviteSending}
              className="bg-amber-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-amber-700 transition-colors disabled:opacity-50"
            >
              {inviteSending ? "Sending..." : "Send Invite"}
            </button>
          </form>
          {inviteError && (
            <p className="mt-2 text-sm text-red-600">{inviteError}</p>
          )}
        </section>
      )}

      {/* Pending Invites (admin only) */}
      {isHouseholdAdmin && invites.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-warm-900 mb-4">
            Pending Invites
          </h2>
          <div className="space-y-2">
            {invites.map((invite) => (
              <div
                key={invite.id}
                className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-warm-900">
                    {invite.invited_email}
                  </p>
                  <p className="text-xs text-warm-400">
                    Sent {new Date(invite.created_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={() => cancelInvite(invite.id)}
                  className="text-xs text-warm-400 hover:text-red-600 transition-colors"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Walker Requests */}
      {walkerRequests.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-warm-900 mb-4">
            Walker Requests
          </h2>
          <div className="space-y-2">
            {walkerRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-warm-900">
                    {req.profile?.display_name || req.profile?.email || "Unknown Walker"}
                  </p>
                  {req.profile?.bio && (
                    <p className="text-xs text-warm-500 mt-1">
                      {req.profile.bio}
                    </p>
                  )}
                  <p className="text-xs text-warm-400 mt-1">
                    Requested{" "}
                    {new Date(req.requested_at).toLocaleDateString()}
                  </p>
                </div>
                {isHouseholdAdmin && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleWalkerAction(req.id, "approved")}
                      className="bg-sage-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-sage-700 transition-colors"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleWalkerAction(req.id, "removed")}
                      className="bg-warm-200 text-warm-600 px-3 py-1.5 rounded-lg text-xs hover:bg-warm-300 transition-colors"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Approved Walkers */}
      <section>
        <h2 className="text-lg font-semibold text-warm-900 mb-4">
          Approved Walkers
        </h2>
        {approvedWalkers.length === 0 ? (
          <div className="bg-white p-6 rounded-xl border border-warm-200 text-center">
            <p className="text-warm-500 text-sm">
              No walkers yet. Walkers can request to join your household.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {approvedWalkers.map((walker) => (
              <div
                key={walker.id}
                className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  {walker.profile?.avatar_url && (
                    <img
                      src={walker.profile.avatar_url}
                      alt=""
                      className="w-8 h-8 rounded-full"
                    />
                  )}
                  <div>
                    <p className="font-medium text-warm-900">
                      {walker.profile?.display_name || walker.profile?.email || "Unknown"}
                    </p>
                    {walker.profile?.bio && (
                      <p className="text-xs text-warm-500">
                        {walker.profile.bio}
                      </p>
                    )}
                  </div>
                </div>
                {isHouseholdAdmin && (
                  <button
                    onClick={() => handleWalkerAction(walker.id, "removed")}
                    className="text-xs text-warm-400 hover:text-red-600 transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
