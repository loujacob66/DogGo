"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useProfile } from "@/lib/profile-context";
import { supabase } from "@/lib/supabase";
import type { HouseholdInvite, Household } from "@/lib/types";

export default function JoinHouseholdPage() {
  const { user } = useAuth();
  const { profile, refresh } = useProfile();
  const router = useRouter();

  const [pendingInvites, setPendingInvites] = useState<
    (HouseholdInvite & { household: Household })[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Walker: request access by household name
  const [householdSearch, setHouseholdSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Household[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (user) loadInvites();
    else setLoading(false);
  }, [user]);

  async function loadInvites() {
    if (!user?.email) {
      setLoading(false);
      return;
    }

    // Check for invites matching this user's email
    const { data } = await supabase
      .from("household_invites")
      .select("*, household:households(*)")
      .eq("invited_email", user.email.toLowerCase())
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    if (data) {
      setPendingInvites(
        data as (HouseholdInvite & { household: Household })[]
      );
    }
    setLoading(false);
  }

  async function acceptInvite(invite: HouseholdInvite & { household: Household }) {
    setSaving(true);
    setError(null);

    try {
      // 1. Accept the invite
      const { error: inviteErr } = await supabase
        .from("household_invites")
        .update({ status: "accepted", accepted_at: new Date().toISOString() })
        .eq("id", invite.id);
      if (inviteErr) throw new Error(inviteErr.message);

      // 2. Add user as member
      const { error: memberErr } = await supabase
        .from("household_members")
        .insert({
          household_id: invite.household_id,
          profile_id: user!.id,
          role: "member",
        });
      if (memberErr) throw new Error(memberErr.message);

      // 3. Mark onboarding as complete if not already
      if (!profile?.onboarding_completed) {
        await supabase
          .from("profiles")
          .update({ onboarding_completed: true, role: "owner" })
          .eq("id", user!.id);
      }

      await refresh();
      setSuccess(`Joined ${invite.household.name}!`);
      setTimeout(() => router.replace("/"), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  async function declineInvite(inviteId: string) {
    await supabase
      .from("household_invites")
      .update({ status: "declined" })
      .eq("id", inviteId);
    loadInvites();
  }

  async function searchHouseholds(e: React.FormEvent) {
    e.preventDefault();
    if (!householdSearch.trim()) return;
    setSearching(true);
    setError(null);

    const { data } = await supabase
      .from("households")
      .select("*")
      .ilike("name", `%${householdSearch.trim()}%`)
      .limit(5);

    setSearchResults(data ?? []);
    setSearching(false);
  }

  async function requestAccess(householdId: string) {
    if (!user) return;
    setSaving(true);
    setError(null);

    // Check if already requested
    const { data: existing } = await supabase
      .from("walker_households")
      .select("id, status")
      .eq("walker_profile_id", user.id)
      .eq("household_id", householdId)
      .single();

    if (existing) {
      setError(
        existing.status === "pending"
          ? "You already have a pending request for this household."
          : existing.status === "approved"
            ? "You're already approved for this household."
            : "Your previous request was removed. Contact the household admin."
      );
      setSaving(false);
      return;
    }

    const { error: reqErr } = await supabase
      .from("walker_households")
      .insert({
        walker_profile_id: user.id,
        household_id: householdId,
      });

    if (reqErr) {
      setError(reqErr.message);
    } else {
      setSuccess("Request sent! The household admin will review it.");
      setSearchResults([]);
      setHouseholdSearch("");
    }
    setSaving(false);
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;

  if (success) {
    return (
      <div className="max-w-lg mx-auto mt-12 text-center">
        <div className="text-5xl mb-4">🎉</div>
        <h1 className="text-2xl font-bold text-warm-900 mb-2">{success}</h1>
        <p className="text-warm-500">Redirecting...</p>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-2xl font-bold text-warm-900 mb-2">
        Join a Household
      </h1>
      <p className="text-warm-500 text-sm mb-8">
        {profile?.role === "walker"
          ? "Request access to walk a household's dogs"
          : "Accept an invitation to join a family household"}
      </p>

      {error && (
        <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mb-6">
          {error}
        </div>
      )}

      {/* Pending invites */}
      {pendingInvites.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-warm-900 mb-4">
            Your Invitations
          </h2>
          <div className="space-y-3">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="bg-white p-4 rounded-xl border border-warm-200"
              >
                <p className="font-medium text-warm-900">
                  {invite.household.name}
                </p>
                <p className="text-xs text-warm-400 mb-3">
                  Invited on{" "}
                  {new Date(invite.created_at).toLocaleDateString()}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => acceptInvite(invite)}
                    disabled={saving}
                    className="bg-sage-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-sage-700 transition-colors disabled:opacity-50"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => declineInvite(invite.id)}
                    className="bg-warm-200 text-warm-600 px-4 py-2 rounded-lg text-sm hover:bg-warm-300 transition-colors"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Walker: search for households */}
      {profile?.role === "walker" && (
        <section>
          <h2 className="text-lg font-semibold text-warm-900 mb-4">
            Find a Household
          </h2>
          <form
            onSubmit={searchHouseholds}
            className="flex gap-3 items-end mb-4"
          >
            <div className="flex-1">
              <input
                type="text"
                value={householdSearch}
                onChange={(e) => setHouseholdSearch(e.target.value)}
                placeholder="Search by household name..."
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="bg-amber-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-amber-700 transition-colors disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="space-y-2">
              {searchResults.map((hh) => (
                <div
                  key={hh.id}
                  className="bg-white p-4 rounded-xl border border-warm-200 flex items-center justify-between"
                >
                  <p className="font-medium text-warm-900">{hh.name}</p>
                  <button
                    onClick={() => requestAccess(hh.id)}
                    disabled={saving}
                    className="bg-sage-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-sage-700 transition-colors disabled:opacity-50"
                  >
                    Request Access
                  </button>
                </div>
              ))}
            </div>
          )}

          {searchResults.length === 0 &&
            householdSearch &&
            !searching && (
              <p className="text-warm-500 text-sm">
                No households found. Try a different search term.
              </p>
            )}
        </section>
      )}

      {/* Owner without invites */}
      {profile?.role === "owner" && pendingInvites.length === 0 && (
        <div className="bg-white p-8 rounded-xl border border-warm-200 text-center">
          <p className="text-warm-500 text-sm">
            No pending invitations. Ask a household admin to invite you by
            email.
          </p>
        </div>
      )}
    </div>
  );
}
