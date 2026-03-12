"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Dog, Walk, HealthLog, Profile } from "@/lib/types";

export default function DogProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [dog, setDog] = useState<Dog | null>(null);
  const [walks, setWalks] = useState<(Walk & { walker: Profile })[]>([]);
  const [healthLogs, setHealthLogs] = useState<HealthLog[]>([]);
  const [showHealthForm, setShowHealthForm] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    const [dogRes, walksRes, healthRes] = await Promise.all([
      supabase.from("dogs").select("*").eq("id", id).single(),
      supabase
        .from("walks")
        .select("*, walker:profiles(*)")
        .eq("dog_id", id)
        .order("scheduled_at", { ascending: false }),
      supabase
        .from("health_logs")
        .select("*")
        .eq("dog_id", id)
        .order("logged_at", { ascending: false }),
    ]);
    if (dogRes.data) setDog(dogRes.data);
    if (walksRes.data) setWalks(walksRes.data as (Walk & { walker: Profile })[]);
    if (healthRes.data) setHealthLogs(healthRes.data);
    setLoading(false);
  }

  async function handleHealthSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const { error } = await supabase.from("health_logs").insert({
      dog_id: id,
      log_type: formData.get("log_type"),
      value: formData.get("value") || null,
      unit: formData.get("unit") || null,
      notes: formData.get("notes") || null,
    });

    if (!error) {
      form.reset();
      setShowHealthForm(false);
      loadData();
    } else {
      alert("Error: " + error.message);
    }
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;
  if (!dog) return <p className="text-warm-500">Dog not found.</p>;

  const age = dog.birthday
    ? Math.floor(
        (Date.now() - new Date(dog.birthday).getTime()) /
          (365.25 * 24 * 60 * 60 * 1000)
      )
    : null;

  const statusColors: Record<string, string> = {
    scheduled: "bg-amber-100 text-amber-800",
    in_progress: "bg-yellow-100 text-yellow-800",
    completed: "bg-sage-100 text-sage-800",
    cancelled: "bg-warm-100 text-warm-500",
  };

  return (
    <div>
      <Link href="/dogs" className="text-sm text-amber-700 hover:underline">
        &larr; All Dogs
      </Link>

      <div className="mt-4 bg-white p-6 rounded-xl border border-warm-200">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-warm-900">{dog.name}</h1>
            <p className="text-warm-500">
              {dog.breed || "Unknown breed"}
              {dog.gender && ` · ${dog.gender}`}
              {dog.weight_lbs ? ` · ${dog.weight_lbs} lbs` : ""}
              {age !== null && ` · ${age} years old`}
            </p>
            <p className="text-sm text-warm-400 mt-1">
              {dog.home_city_state || "No location set"}
            </p>
          </div>
          {dog.is_lost && (
            <span className="bg-red-100 text-red-800 text-sm px-3 py-1 rounded-full font-medium">
              LOST
            </span>
          )}
        </div>
        {dog.notes && (
          <p className="mt-4 text-sm text-warm-600 border-t pt-4">
            {dog.notes}
          </p>
        )}
      </div>

      {/* Walk History */}
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-warm-900 mb-4">
          Walk History
        </h2>
        {walks.length === 0 ? (
          <p className="text-sm text-warm-500">No walks recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {walks.map((walk) => (
              <Link
                key={walk.id}
                href={`/walks/${walk.id}`}
                className="block bg-white p-4 rounded-xl border border-warm-200 hover:border-amber-300 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-warm-900">
                      {new Date(walk.scheduled_at).toLocaleDateString()} at{" "}
                      {new Date(walk.scheduled_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="text-xs text-warm-500">
                      Walker: {walk.walker?.display_name || "Unknown"}
                      {walk.distance_miles &&
                        ` · ${walk.distance_miles} mi`}
                      {walk.duration_minutes &&
                        ` · ${walk.duration_minutes} min`}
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
          </div>
        )}
      </div>

      {/* Health Logs */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-warm-900">Health Logs</h2>
          <button
            onClick={() => setShowHealthForm(!showHealthForm)}
            className="bg-amber-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-amber-700 transition-colors"
          >
            {showHealthForm ? "Cancel" : "+ Add Log"}
          </button>
        </div>

        {showHealthForm && (
          <form
            onSubmit={handleHealthSubmit}
            className="bg-white p-4 rounded-xl border border-warm-200 mb-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1">
                  Type *
                </label>
                <select
                  name="log_type"
                  required
                  className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="weight">Weight</option>
                  <option value="vet_visit">Vet Visit</option>
                  <option value="medication">Medication</option>
                  <option value="note">Note</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1">
                  Value
                </label>
                <input
                  name="value"
                  className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1">
                  Unit
                </label>
                <input
                  name="unit"
                  className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Notes
              </label>
              <textarea
                name="notes"
                rows={2}
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="bg-sage-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-sage-700 transition-colors"
            >
              Save
            </button>
          </form>
        )}

        {healthLogs.length === 0 ? (
          <p className="text-sm text-warm-500">No health logs yet.</p>
        ) : (
          <div className="space-y-2">
            {healthLogs.map((log) => (
              <div
                key={log.id}
                className="bg-white p-3 rounded-xl border border-warm-200"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-warm-500 bg-warm-100 px-2 py-0.5 rounded">
                    {log.log_type.replace("_", " ")}
                  </span>
                  {log.value && (
                    <span className="text-sm text-warm-900">
                      {log.value}
                      {log.unit && ` ${log.unit}`}
                    </span>
                  )}
                  <span className="text-xs text-warm-400 ml-auto">
                    {new Date(log.logged_at).toLocaleDateString()}
                  </span>
                </div>
                {log.notes && (
                  <p className="text-xs text-warm-500 mt-1">{log.notes}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
