"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useProfile } from "@/lib/profile-context";
import { supabase } from "@/lib/supabase";
import type { Dog } from "@/lib/types";

export default function DogsPage() {
  const { household } = useProfile();
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (household) loadData();
    else setLoading(false);
  }, [household]);

  async function loadData() {
    if (!household) return;
    const { data } = await supabase
      .from("dogs")
      .select("*")
      .eq("household_id", household.id)
      .order("name");
    if (data) setDogs(data);
    setLoading(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!household) return;
    const form = e.currentTarget;
    const formData = new FormData(form);

    const { error } = await supabase.from("dogs").insert({
      household_id: household.id,
      name: formData.get("name"),
      breed: formData.get("breed") || null,
      gender: formData.get("gender") || null,
      weight_lbs: formData.get("weight_lbs")
        ? Number(formData.get("weight_lbs"))
        : null,
      birthday: formData.get("birthday") || null,
      home_city_state: formData.get("home_city_state") || null,
      notes: formData.get("notes") || null,
    });

    if (!error) {
      form.reset();
      setShowForm(false);
      loadData();
    } else {
      alert("Error adding dog: " + error.message);
    }
  }

  if (loading) return <p className="text-warm-500">Loading...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-warm-900">Dogs</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-amber-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-amber-700 transition-colors"
        >
          {showForm ? "Cancel" : "+ New Dog"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 rounded-xl border border-warm-200 mb-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Name *
              </label>
              <input
                name="name"
                required
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Breed
              </label>
              <input
                name="breed"
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Gender
              </label>
              <select
                name="gender"
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Weight (lbs)
              </label>
              <input
                name="weight_lbs"
                type="number"
                step="0.1"
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Birthday
              </label>
              <input
                name="birthday"
                type="date"
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Home City/State
              </label>
              <input
                name="home_city_state"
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
            Add Dog
          </button>
        </form>
      )}

      <div className="grid gap-4">
        {dogs.map((dog) => (
          <Link
            key={dog.id}
            href={`/dogs/${dog.id}`}
            className="bg-white p-4 rounded-xl border border-warm-200 hover:border-amber-300 transition-colors flex items-center justify-between"
          >
            <div>
              <h2 className="font-semibold text-warm-900">{dog.name}</h2>
              <p className="text-sm text-warm-500">
                {dog.breed || "Unknown breed"}
                {dog.gender && ` · ${dog.gender}`}
                {dog.weight_lbs ? ` · ${dog.weight_lbs} lbs` : ""}
              </p>
            </div>
            {dog.is_lost && (
              <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded-full font-medium">
                LOST
              </span>
            )}
          </Link>
        ))}
        {dogs.length === 0 && (
          <div className="bg-white p-8 rounded-xl border border-warm-200 text-center">
            <div className="text-4xl mb-3">🐕</div>
            <p className="text-warm-500 text-sm">
              No dogs yet. Add one to get started!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
