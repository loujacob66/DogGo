"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Walk, Dog, Profile, WalkEvent } from "@/lib/types";

type WalkWithJoins = Walk & { dog: Dog; walker: Profile };

export default function WalkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [walk, setWalk] = useState<WalkWithJoins | null>(null);
  const [events, setEvents] = useState<WalkEvent[]>([]);
  const [showEventForm, setShowEventForm] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    const [walkRes, eventsRes] = await Promise.all([
      supabase
        .from("walks")
        .select("*, dog:dogs(*), walker:profiles(*)")
        .eq("id", id)
        .single(),
      supabase
        .from("walk_events")
        .select("*")
        .eq("walk_id", id)
        .order("noted_at"),
    ]);
    if (walkRes.data) setWalk(walkRes.data as WalkWithJoins);
    if (eventsRes.data) setEvents(eventsRes.data);
    setLoading(false);
  }

  async function updateStatus(newStatus: string) {
    const updates: Record<string, unknown> = { status: newStatus };
    if (newStatus === "in_progress") updates.started_at = new Date().toISOString();

    const { error } = await supabase
      .from("walks")
      .update(updates)
      .eq("id", id);

    if (!error) loadData();
    else alert("Error: " + error.message);
  }

  async function updateWalkDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    const { error } = await supabase
      .from("walks")
      .update({
        distance_miles: formData.get("distance_miles")
          ? Number(formData.get("distance_miles"))
          : null,
        duration_minutes: formData.get("duration_minutes")
          ? Number(formData.get("duration_minutes"))
          : null,
        route_notes: formData.get("route_notes") || null,
      })
      .eq("id", id);

    if (!error) loadData();
    else alert("Error: " + error.message);
  }

  async function handleEventSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const { error } = await supabase.from("walk_events").insert({
      walk_id: id,
      event_type: formData.get("event_type"),
      notes: formData.get("notes") || null,
    });

    if (!error) {
      form.reset();
      setShowEventForm(false);
      loadData();
    } else {
      alert("Error: " + error.message);
    }
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;
  if (!walk) return <p className="text-warm-500">Walk not found.</p>;

  const statusColors: Record<string, string> = {
    scheduled: "bg-amber-100 text-amber-800",
    in_progress: "bg-yellow-100 text-yellow-800",
    completed: "bg-sage-100 text-sage-800",
    cancelled: "bg-warm-100 text-warm-500",
  };

  const eventIcons: Record<string, string> = {
    pee: "💧",
    poo: "💩",
    drink: "🥤",
    rest: "😴",
    incident: "⚠️",
  };

  return (
    <div>
      <Link href="/walks" className="text-sm text-amber-700 hover:underline">
        &larr; All Walks
      </Link>

      <div className="mt-4 bg-white p-6 rounded-xl border border-warm-200">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-warm-900">
              Walk with {walk.dog.name}
            </h1>
            <p className="text-warm-500">
              Walker: {walk.walker?.display_name || "Unknown"} &middot;{" "}
              {new Date(walk.scheduled_at).toLocaleDateString()} at{" "}
              {new Date(walk.scheduled_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
          <span
            className={`text-sm px-3 py-1 rounded-full ${statusColors[walk.status]}`}
          >
            {walk.status.replace("_", " ")}
          </span>
        </div>

        {/* Status actions */}
        <div className="mt-4 flex gap-2">
          {walk.status === "scheduled" && (
            <>
              <button
                onClick={() => updateStatus("in_progress")}
                className="bg-amber-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-amber-600 transition-colors"
              >
                Start Walk
              </button>
              <button
                onClick={() => updateStatus("cancelled")}
                className="bg-warm-300 text-warm-700 px-4 py-2 rounded-lg text-sm hover:bg-warm-400 transition-colors"
              >
                Cancel
              </button>
            </>
          )}
          {walk.status === "in_progress" && (
            <button
              onClick={() => updateStatus("completed")}
              className="bg-sage-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-sage-700 transition-colors"
            >
              Complete Walk
            </button>
          )}
        </div>

        {walk.completed_at && (
          <p className="mt-2 text-xs text-warm-400">
            Completed at:{" "}
            {new Date(walk.completed_at).toLocaleString()}
          </p>
        )}
      </div>

      {/* Walk details form */}
      {(walk.status === "in_progress" || walk.status === "completed") && (
        <form
          onSubmit={updateWalkDetails}
          className="mt-4 bg-white p-4 rounded-xl border border-warm-200"
        >
          <h2 className="text-sm font-semibold text-warm-700 mb-3">
            Walk Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-warm-500 mb-1">
                Distance (miles)
              </label>
              <input
                name="distance_miles"
                type="number"
                step="0.1"
                defaultValue={walk.distance_miles ?? ""}
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-warm-500 mb-1">
                Duration (minutes)
              </label>
              <input
                name="duration_minutes"
                type="number"
                defaultValue={walk.duration_minutes ?? ""}
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-warm-500 mb-1">
                Route Notes
              </label>
              <input
                name="route_notes"
                defaultValue={walk.route_notes ?? ""}
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="mt-3 bg-amber-600 text-white px-4 py-1.5 rounded-lg text-sm hover:bg-amber-700 transition-colors"
          >
            Save Details
          </button>
        </form>
      )}

      {/* Walk Events */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-warm-900">Walk Events</h2>
          {(walk.status === "in_progress" || walk.status === "completed") && (
            <button
              onClick={() => setShowEventForm(!showEventForm)}
              className="bg-amber-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-amber-700 transition-colors"
            >
              {showEventForm ? "Cancel" : "+ Add Event"}
            </button>
          )}
        </div>

        {showEventForm && (
          <form
            onSubmit={handleEventSubmit}
            className="bg-white p-4 rounded-xl border border-warm-200 mb-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1">
                  Event Type *
                </label>
                <select
                  name="event_type"
                  required
                  className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="pee">Pee</option>
                  <option value="poo">Poo</option>
                  <option value="drink">Drink</option>
                  <option value="rest">Rest</option>
                  <option value="incident">Incident</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-warm-700 mb-1">
                  Notes
                </label>
                <input
                  name="notes"
                  className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="bg-sage-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-sage-700 transition-colors"
            >
              Log Event
            </button>
          </form>
        )}

        {events.length === 0 ? (
          <p className="text-sm text-warm-500">No events logged yet.</p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => (
              <div
                key={event.id}
                className="bg-white p-3 rounded-xl border border-warm-200 flex items-center gap-3"
              >
                <span className="text-xl">
                  {eventIcons[event.event_type] || "📝"}
                </span>
                <div className="flex-1">
                  <span className="text-sm font-medium text-warm-900 capitalize">
                    {event.event_type}
                  </span>
                  {event.notes && (
                    <p className="text-xs text-warm-500">{event.notes}</p>
                  )}
                </div>
                <span className="text-xs text-warm-400">
                  {new Date(event.noted_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
