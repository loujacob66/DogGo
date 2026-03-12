"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useProfile } from "@/lib/profile-context";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import type { WalkSummary, Dog, Profile } from "@/lib/types";

export default function WalksPage() {
  const { user } = useAuth();
  const { profile, household } = useProfile();
  const [walks, setWalks] = useState<WalkSummary[]>([]);
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [walkerProfiles, setWalkerProfiles] = useState<Profile[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (household) loadData();
    else setLoading(false);
  }, [household]);

  async function loadData() {
    if (!household) return;

    // Fetch walks scoped to this household, dogs, and approved walkers
    const [walksRes, dogsRes, walkersRes] = await Promise.all([
      supabase
        .from("v_walk_summary")
        .select("*")
        .eq("household_id", household.id)
        .order("scheduled_at", { ascending: false }),
      supabase
        .from("dogs")
        .select("*")
        .eq("household_id", household.id)
        .order("name"),
      // Get approved walkers for this household + household members as potential walkers
      supabase
        .from("walker_households")
        .select("*, profile:profiles(*)")
        .eq("household_id", household.id)
        .eq("status", "approved"),
    ]);

    if (walksRes.data) setWalks(walksRes.data);
    if (dogsRes.data) setDogs(dogsRes.data);

    // Build list of potential walkers: approved walkers + household members
    const approvedWalkers = (walkersRes.data ?? []).map(
      (wh: { profile: Profile }) => wh.profile
    );

    // Also fetch household members as potential walkers
    const { data: membersData } = await supabase
      .from("household_members")
      .select("*, profile:profiles(*)")
      .eq("household_id", household.id);

    const memberProfiles = (membersData ?? []).map(
      (m: { profile: Profile }) => m.profile
    );

    // Merge and deduplicate
    const allWalkers = [...memberProfiles, ...approvedWalkers];
    const uniqueWalkers = allWalkers.filter(
      (w, i, arr) => arr.findIndex((p) => p.id === w.id) === i
    );

    setWalkerProfiles(uniqueWalkers);
    setLoading(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const { error } = await supabase.from("walks").insert({
      dog_id: formData.get("dog_id"),
      walker_id: formData.get("walker_id"),
      scheduled_at: formData.get("scheduled_at"),
      route_notes: formData.get("route_notes") || null,
    });

    if (!error) {
      form.reset();
      setShowForm(false);
      loadData();
    } else {
      alert("Error: " + error.message);
    }
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;

  if (!household) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-warm-900 mb-6">Walks</h1>
        <div className="bg-white p-8 rounded-xl border border-warm-200 text-center">
          <p className="text-warm-500">
            {profile?.role === "walker"
              ? "Join a household to see and schedule walks."
              : "Set up your household first."}
          </p>
        </div>
      </div>
    );
  }

  const statusColors: Record<string, string> = {
    scheduled: "bg-amber-100 text-amber-800",
    in_progress: "bg-yellow-100 text-yellow-800",
    completed: "bg-sage-100 text-sage-800",
    cancelled: "bg-warm-100 text-warm-500",
  };

  // For walkers, show only their walks
  const displayWalks =
    profile?.role === "walker"
      ? walks.filter((w) => w.walker_id === user?.id)
      : walks;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-warm-900">Walks</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-amber-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-amber-700 transition-colors"
        >
          {showForm ? "Cancel" : "+ New Walk"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 rounded-xl border border-warm-200 mb-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Dog *
              </label>
              <select
                name="dog_id"
                required
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select dog</option>
                {dogs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Walker *
              </label>
              <select
                name="walker_id"
                required
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select walker</option>
                {walkerProfiles.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.display_name || w.email}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Scheduled At *
              </label>
              <input
                name="scheduled_at"
                type="datetime-local"
                required
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-warm-700 mb-1">
              Route Notes
            </label>
            <textarea
              name="route_notes"
              rows={2}
              className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="bg-sage-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-sage-700 transition-colors"
          >
            Schedule Walk
          </button>
        </form>
      )}

      <div className="space-y-3">
        {displayWalks.map((walk) => (
          <Link
            key={walk.walk_id}
            href={`/walks/${walk.walk_id}`}
            className="block bg-white p-4 rounded-xl border border-warm-200 hover:border-amber-300 transition-colors"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-warm-900">
                  {walk.dog_name}{" "}
                  <span className="text-warm-400 font-normal">with</span>{" "}
                  {walk.walker_name}
                </p>
                <p className="text-sm text-warm-500">
                  {new Date(walk.scheduled_at).toLocaleDateString()} at{" "}
                  {new Date(walk.scheduled_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {walk.distance_miles && ` · ${walk.distance_miles} mi`}
                  {walk.duration_minutes && ` · ${walk.duration_minutes} min`}
                </p>
              </div>
              <span
                className={`text-xs px-2 py-1 rounded-full ${statusColors[walk.status]}`}
              >
                {walk.status.replace("_", " ")}
              </span>
            </div>
          </Link>
        ))}
        {displayWalks.length === 0 && (
          <div className="bg-white p-8 rounded-xl border border-warm-200 text-center">
            <div className="text-4xl mb-3">🦮</div>
            <p className="text-warm-500 text-sm">
              No walks yet. Schedule one to get started!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
