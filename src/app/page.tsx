"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useProfile } from "@/lib/profile-context";
import { supabase } from "@/lib/supabase";
import type { WalkSummary, Dog, DogStats } from "@/lib/types";

export default function DashboardPage() {
  const { profile, household, members } = useProfile();
  const [recentWalks, setRecentWalks] = useState<WalkSummary[]>([]);
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [dogStats, setDogStats] = useState<Record<string, DogStats>>({});
  const [counts, setCounts] = useState({ dogs: 0, members: 0, walks: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (household) {
      loadData();
    } else {
      setLoading(false);
    }
  }, [household]);

  async function loadData() {
    if (!household) return;

    const [walksRes, dogsRes, walksCount] = await Promise.all([
      supabase
        .from("v_walk_summary")
        .select("*")
        .eq("household_id", household.id)
        .order("scheduled_at", { ascending: false })
        .limit(5),
      supabase
        .from("dogs")
        .select("*")
        .eq("household_id", household.id)
        .order("name"),
      supabase
        .from("walks")
        .select("id, dog:dogs!inner(household_id)", { count: "exact", head: true })
        .eq("dog.household_id", household.id),
    ]);

    if (walksRes.data) setRecentWalks(walksRes.data);

    const dogsData = dogsRes.data ?? [];
    setDogs(dogsData);
    setCounts({
      dogs: dogsData.length,
      members: members.length,
      walks: walksCount.count ?? 0,
    });

    // Fetch stats for each dog using the get_dog_stats function
    const statsMap: Record<string, DogStats> = {};
    await Promise.all(
      dogsData.map(async (dog) => {
        const { data } = await supabase.rpc("get_dog_stats", {
          p_dog_id: dog.id,
        });
        if (data && data.length > 0) {
          statsMap[dog.id] = data[0];
        }
      })
    );
    setDogStats(statsMap);
    setLoading(false);
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;

  // Walker dashboard (no household yet)
  if (profile?.role === "walker" && !household) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-warm-900 mb-6">Dashboard</h1>
        <div className="bg-white p-8 rounded-xl border border-warm-200 text-center">
          <div className="text-4xl mb-4">🚶</div>
          <h2 className="text-lg font-semibold text-warm-900 mb-2">
            Welcome, {profile.display_name || "Walker"}!
          </h2>
          <p className="text-warm-500 mb-6">
            You haven&apos;t joined any households yet. Request access to a
            household to start walking dogs.
          </p>
          <Link
            href="/household/join"
            className="inline-block bg-amber-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors"
          >
            Find a Household
          </Link>
        </div>
      </div>
    );
  }

  // Owner dashboard with no dogs yet
  if (!household) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-warm-900 mb-6">Dashboard</h1>
        <p className="text-warm-500">
          Something went wrong. Please try signing out and back in.
        </p>
      </div>
    );
  }

  const statusColors: Record<string, string> = {
    scheduled: "bg-amber-100 text-amber-800",
    in_progress: "bg-yellow-100 text-yellow-800",
    completed: "bg-sage-100 text-sage-800",
    cancelled: "bg-warm-100 text-warm-500",
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-warm-900 mb-6">Dashboard</h1>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-5 rounded-xl border border-warm-200">
          <p className="text-sm text-warm-500">Dogs</p>
          <p className="text-3xl font-bold text-warm-900">{counts.dogs}</p>
        </div>
        <div className="bg-white p-5 rounded-xl border border-warm-200">
          <p className="text-sm text-warm-500">Household Members</p>
          <p className="text-3xl font-bold text-warm-900">{counts.members}</p>
        </div>
        <div className="bg-white p-5 rounded-xl border border-warm-200">
          <p className="text-sm text-warm-500">Total Walks</p>
          <p className="text-3xl font-bold text-warm-900">{counts.walks}</p>
        </div>
      </div>

      {/* Dog stats */}
      <h2 className="text-lg font-semibold text-warm-900 mb-4">Your Dogs</h2>
      {dogs.length === 0 ? (
        <div className="bg-white p-6 rounded-xl border border-warm-200 text-center mb-8">
          <p className="text-warm-500 mb-3">No dogs yet in your household.</p>
          <Link
            href="/dogs"
            className="text-amber-700 text-sm font-medium hover:underline"
          >
            Add your first dog &rarr;
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          {dogs.map((dog) => {
            const stats = dogStats[dog.id];
            return (
              <Link
                key={dog.id}
                href={`/dogs/${dog.id}`}
                className="bg-white p-4 rounded-xl border border-warm-200 hover:border-amber-300 transition-colors"
              >
                <h3 className="font-semibold text-warm-900">{dog.name}</h3>
                <p className="text-xs text-warm-400">{dog.breed}</p>
                {stats ? (
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-lg font-bold text-warm-900">
                        {stats.total_walks}
                      </p>
                      <p className="text-xs text-warm-500">walks</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-warm-900">
                        {stats.total_distance}
                      </p>
                      <p className="text-xs text-warm-500">miles</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold text-warm-900">
                        {stats.avg_duration}
                      </p>
                      <p className="text-xs text-warm-500">avg min</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-warm-400">
                    No completed walks yet
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      )}

      {/* Recent walks */}
      <h2 className="text-lg font-semibold text-warm-900 mb-4">
        Recent Walks
      </h2>
      <div className="space-y-3">
        {recentWalks.map((walk) => (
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
        {recentWalks.length === 0 && (
          <div className="bg-white p-6 rounded-xl border border-warm-200 text-center">
            <p className="text-warm-500 text-sm">
              No walks yet. Schedule one to get started!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
