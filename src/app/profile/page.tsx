"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useProfile } from "@/lib/profile-context";
import { supabase } from "@/lib/supabase";

export default function ProfilePage() {
  const { user } = useAuth();
  const { profile, refresh } = useProfile();

  const [displayName, setDisplayName] = useState(profile?.display_name || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || !profile) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);

    const { error: updateErr } = await supabase
      .from("profiles")
      .update({
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
      })
      .eq("id", user!.id);

    if (updateErr) {
      setError(updateErr.message);
    } else {
      await refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }
    setSaving(false);
  }

  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-2xl font-bold text-warm-900 mb-6">Your Profile</h1>

      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 rounded-xl border border-warm-200 space-y-4"
      >
        {/* Avatar */}
        <div className="flex items-center gap-4 pb-4 border-b border-warm-200">
          {(profile.avatar_url || user.user_metadata?.avatar_url) && (
            <img
              src={profile.avatar_url || user.user_metadata?.avatar_url}
              alt=""
              className="w-16 h-16 rounded-full"
            />
          )}
          <div>
            <p className="text-sm text-warm-500">{user.email}</p>
            <span
              className={`text-xs px-2 py-0.5 rounded-full mt-1 inline-block ${
                profile.role === "owner"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-sage-100 text-sage-800"
              }`}
            >
              {profile.role}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-warm-700 mb-1">
            Display Name
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="How should we call you?"
            className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-warm-700 mb-1">
            Bio
          </label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            placeholder="Tell others about yourself..."
            className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
          />
        </div>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg">
            {error}
          </p>
        )}

        {saved && (
          <p className="text-sm text-sage-700 bg-sage-50 p-3 rounded-lg">
            Profile saved!
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="bg-amber-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>

      {/* Account info */}
      <div className="mt-6 bg-white p-6 rounded-xl border border-warm-200">
        <h2 className="text-sm font-semibold text-warm-700 mb-3">
          Account Details
        </h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-warm-500">Email</dt>
            <dd className="text-warm-900">{user.email}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-warm-500">Role</dt>
            <dd className="text-warm-900 capitalize">{profile.role}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-warm-500">Member Since</dt>
            <dd className="text-warm-900">
              {new Date(profile.created_at).toLocaleDateString()}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
