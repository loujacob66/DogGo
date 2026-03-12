"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useProfile } from "@/lib/profile-context";
import { supabase } from "@/lib/supabase";

type Step = "role" | "accept-invite" | "household" | "first-dog" | "walker-bio" | "done";

interface PendingInvite {
  id: string;
  household_id: string;
  household: { id: string; name: string };
}

export default function OnboardingPage() {
  const { user } = useAuth();
  const { refresh } = useProfile();
  const router = useRouter();

  const [step, setStep] = useState<Step>("role");
  const [role, setRole] = useState<"owner" | "walker" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pending invites for this user
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>([]);

  // Owner fields
  const [householdName, setHouseholdName] = useState("");
  const [dogName, setDogName] = useState("");
  const [dogBreed, setDogBreed] = useState("");

  // Walker fields
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");

  if (!user) return null;

  async function ensureProfile() {
    // Upsert profile in case the trigger didn't fire (e.g. user created before migration)
    const { error } = await supabase.from("profiles").upsert(
      {
        id: user!.id,
        email: user!.email,
        display_name:
          user!.user_metadata?.full_name ||
          user!.user_metadata?.name ||
          user!.email?.split("@")[0] ||
          null,
        avatar_url: user!.user_metadata?.avatar_url || null,
      },
      { onConflict: "id" }
    );
    return error;
  }

  async function handleRoleSelect(selectedRole: "owner" | "walker") {
    setRole(selectedRole);
    setError(null);

    // Pre-fill display name from auth metadata
    const name =
      user!.user_metadata?.full_name ||
      user!.user_metadata?.name ||
      user!.email?.split("@")[0] ||
      "";
    setDisplayName(name);

    if (selectedRole === "owner") {
      // Check if this user has pending invites
      if (user!.email) {
        const { data } = await supabase
          .from("household_invites")
          .select("id, household_id, household:households(id, name)")
          .eq("invited_email", user!.email.toLowerCase())
          .eq("status", "pending")
          .gt("expires_at", new Date().toISOString());

        if (data && data.length > 0) {
          setPendingInvites(data as unknown as PendingInvite[]);
          setStep("accept-invite");
          return;
        }
      }
      setStep("household");
    } else {
      setStep("walker-bio");
    }
  }

  async function handleAcceptInvite(invite: PendingInvite) {
    setSaving(true);
    setError(null);

    try {
      // 1. Ensure profile exists
      const profileErr = await ensureProfile();
      if (profileErr) throw new Error(profileErr.message);

      // 2. Update profile role + display name
      const { error: roleErr } = await supabase
        .from("profiles")
        .update({ role: "owner", display_name: displayName || null })
        .eq("id", user!.id);
      if (roleErr) throw new Error(roleErr.message);

      // 3. Accept the invite
      const { error: inviteErr } = await supabase
        .from("household_invites")
        .update({ status: "accepted", accepted_at: new Date().toISOString() })
        .eq("id", invite.id);
      if (inviteErr) throw new Error(inviteErr.message);

      // 4. Add user as household member
      const { error: memberErr } = await supabase
        .from("household_members")
        .insert({
          household_id: invite.household_id,
          profile_id: user!.id,
          role: "member",
        });
      if (memberErr) throw new Error(memberErr.message);

      // 5. Mark onboarding completed
      const { error: completeErr } = await supabase
        .from("profiles")
        .update({ onboarding_completed: true })
        .eq("id", user!.id);
      if (completeErr) throw new Error(completeErr.message);

      // 6. Refresh & redirect
      await refresh();
      setStep("done");
      setTimeout(() => router.replace("/"), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  async function handleHouseholdSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStep("first-dog");
  }

  async function handleFirstDogSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      // 1. Ensure profile exists
      const profileErr = await ensureProfile();
      if (profileErr) throw new Error(profileErr.message);

      // 2. Update profile role
      const { error: roleErr } = await supabase
        .from("profiles")
        .update({ role: "owner", display_name: displayName || null })
        .eq("id", user!.id);
      if (roleErr) throw new Error(roleErr.message);

      // 3. Create household
      const { data: household, error: hhErr } = await supabase
        .from("households")
        .insert({ name: householdName, created_by: user!.id })
        .select()
        .single();
      if (hhErr) throw new Error(hhErr.message);

      // 4. Add user as admin member
      const { error: memberErr } = await supabase
        .from("household_members")
        .insert({
          household_id: household.id,
          profile_id: user!.id,
          role: "admin",
        });
      if (memberErr) throw new Error(memberErr.message);

      // 5. Add first dog
      const { error: dogErr } = await supabase.from("dogs").insert({
        household_id: household.id,
        name: dogName,
        breed: dogBreed || null,
      });
      if (dogErr) throw new Error(dogErr.message);

      // 6. Mark onboarding completed
      const { error: completeErr } = await supabase
        .from("profiles")
        .update({ onboarding_completed: true })
        .eq("id", user!.id);
      if (completeErr) throw new Error(completeErr.message);

      // 7. Refresh profile context & redirect
      await refresh();
      setStep("done");
      setTimeout(() => router.replace("/"), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  async function handleWalkerSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      // 1. Ensure profile exists
      const profileErr = await ensureProfile();
      if (profileErr) throw new Error(profileErr.message);

      // 2. Update profile as walker
      const { error: updateErr } = await supabase
        .from("profiles")
        .update({
          role: "walker",
          display_name: displayName || null,
          bio: bio || null,
          onboarding_completed: true,
        })
        .eq("id", user!.id);
      if (updateErr) throw new Error(updateErr.message);

      // 3. Refresh profile context & redirect
      await refresh();
      setStep("done");
      setTimeout(() => router.replace("/"), 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-warm-50 px-4">
      <div className="w-full max-w-lg">
        {/* Progress indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {(role === "owner" && pendingInvites.length > 0 && step === "accept-invite"
            ? ["Role", "Join Household"]
            : role === "owner"
              ? ["Role", "Household", "First Dog"]
              : role === "walker"
                ? ["Role", "About You"]
                : ["Role"]
          ).map((label, i, arr) => {
            const stepIndex =
              step === "role"
                ? 0
                : step === "accept-invite"
                  ? 1
                  : step === "household"
                    ? 1
                    : step === "first-dog"
                      ? 2
                      : step === "walker-bio"
                        ? 1
                        : arr.length;
            const isActive = i === stepIndex;
            const isCompleted = i < stepIndex;
            return (
              <div key={label} className="flex items-center gap-2">
                {i > 0 && (
                  <div
                    className={`w-8 h-0.5 ${isCompleted ? "bg-amber-500" : "bg-warm-200"}`}
                  />
                )}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-amber-600 text-white"
                        : isCompleted
                          ? "bg-amber-500 text-white"
                          : "bg-warm-200 text-warm-500"
                    }`}
                  >
                    {isCompleted ? "✓" : i + 1}
                  </div>
                  <span className="text-xs text-warm-500 mt-1">{label}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Step: Role Selection */}
        {step === "role" && (
          <div>
            <h1 className="text-2xl font-bold text-warm-900 text-center mb-2">
              Welcome to DogGo!
            </h1>
            <p className="text-warm-500 text-center mb-8">
              How will you be using the app?
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => handleRoleSelect("owner")}
                className="bg-white border-2 border-warm-200 rounded-xl p-6 text-left hover:border-amber-400 hover:shadow-md transition-all group"
              >
                <div className="text-4xl mb-3">🏠</div>
                <h2 className="text-lg font-semibold text-warm-900 group-hover:text-amber-700">
                  I&apos;m a Dog Owner
                </h2>
                <p className="text-sm text-warm-500 mt-1">
                  Set up your household, add your dogs, and manage walks
                </p>
              </button>
              <button
                onClick={() => handleRoleSelect("walker")}
                className="bg-white border-2 border-warm-200 rounded-xl p-6 text-left hover:border-sage-400 hover:shadow-md transition-all group"
              >
                <div className="text-4xl mb-3">🚶</div>
                <h2 className="text-lg font-semibold text-warm-900 group-hover:text-sage-700">
                  I&apos;m a Walker
                </h2>
                <p className="text-sm text-warm-500 mt-1">
                  Join households and help walk their dogs
                </p>
              </button>
            </div>
          </div>
        )}

        {/* Step: Accept Invite (Owner with pending invite) */}
        {step === "accept-invite" && (
          <div>
            <h1 className="text-2xl font-bold text-warm-900 text-center mb-2">
              You&apos;ve Been Invited!
            </h1>
            <p className="text-warm-500 text-center mb-8">
              Accept an invitation to join a household
            </p>

            <div className="bg-white rounded-xl border border-warm-200 p-6 mb-4">
              <label className="block text-sm font-medium text-warm-700 mb-1">
                Your Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How should we call you?"
                className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div className="space-y-3 mb-6">
              {pendingInvites.map((invite) => (
                <div
                  key={invite.id}
                  className="bg-white rounded-xl border border-warm-200 p-5 flex items-center justify-between"
                >
                  <div>
                    <p className="font-medium text-warm-900">
                      {invite.household.name}
                    </p>
                    <p className="text-xs text-warm-400 mt-0.5">
                      Household invitation
                    </p>
                  </div>
                  <button
                    onClick={() => handleAcceptInvite(invite)}
                    disabled={saving}
                    className="bg-sage-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-sage-700 transition-colors disabled:opacity-50"
                  >
                    {saving ? "Joining..." : "Accept & Join"}
                  </button>
                </div>
              ))}
            </div>

            {error && (
              <p className="mb-4 text-sm text-red-600 text-center bg-red-50 p-3 rounded-lg">
                {error}
              </p>
            )}

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => {
                  setStep("role");
                  setRole(null);
                }}
                className="text-sm text-warm-500 hover:text-warm-700 transition-colors"
              >
                &larr; Back
              </button>
              <button
                type="button"
                onClick={() => setStep("household")}
                className="text-sm text-warm-500 hover:text-warm-700 transition-colors"
              >
                Create a new household instead &rarr;
              </button>
            </div>
          </div>
        )}

        {/* Step: Household Name (Owner) */}
        {step === "household" && (
          <div>
            <h1 className="text-2xl font-bold text-warm-900 text-center mb-2">
              Name Your Household
            </h1>
            <p className="text-warm-500 text-center mb-8">
              This is how family members and walkers will find you
            </p>
            <form onSubmit={handleHouseholdSubmit}>
              <div className="bg-white rounded-xl border border-warm-200 p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-700 mb-1">
                    Your Name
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
                    Household Name *
                  </label>
                  <input
                    type="text"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    required
                    placeholder="e.g. The Jacobs Family"
                    className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                  />
                </div>
              </div>
              <div className="flex justify-between mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setStep("role");
                    setRole(null);
                  }}
                  className="text-sm text-warm-500 hover:text-warm-700 transition-colors"
                >
                  &larr; Back
                </button>
                <button
                  type="submit"
                  className="bg-amber-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors"
                >
                  Next &rarr;
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step: First Dog (Owner) */}
        {step === "first-dog" && (
          <div>
            <h1 className="text-2xl font-bold text-warm-900 text-center mb-2">
              Add Your First Dog
            </h1>
            <p className="text-warm-500 text-center mb-8">
              You can always add more later
            </p>
            <form onSubmit={handleFirstDogSubmit}>
              <div className="bg-white rounded-xl border border-warm-200 p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-700 mb-1">
                    Dog&apos;s Name *
                  </label>
                  <input
                    type="text"
                    value={dogName}
                    onChange={(e) => setDogName(e.target.value)}
                    required
                    placeholder="e.g. Buddy"
                    className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-warm-700 mb-1">
                    Breed
                  </label>
                  <input
                    type="text"
                    value={dogBreed}
                    onChange={(e) => setDogBreed(e.target.value)}
                    placeholder="e.g. Golden Retriever"
                    className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                  />
                </div>
              </div>

              {error && (
                <p className="mt-4 text-sm text-red-600 text-center bg-red-50 p-3 rounded-lg">
                  {error}
                </p>
              )}

              <div className="flex justify-between mt-6">
                <button
                  type="button"
                  onClick={() => setStep("household")}
                  className="text-sm text-warm-500 hover:text-warm-700 transition-colors"
                >
                  &larr; Back
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-sage-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-sage-700 transition-colors disabled:opacity-50"
                >
                  {saving ? "Setting up..." : "Finish Setup"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step: Walker Bio */}
        {step === "walker-bio" && (
          <div>
            <h1 className="text-2xl font-bold text-warm-900 text-center mb-2">
              Tell Us About You
            </h1>
            <p className="text-warm-500 text-center mb-8">
              Households will see this when you request to walk their dogs
            </p>
            <form onSubmit={handleWalkerSubmit}>
              <div className="bg-white rounded-xl border border-warm-200 p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-warm-700 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    placeholder="How should we call you?"
                    className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sage-500 focus:border-transparent"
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
                    placeholder="Tell dog owners a bit about yourself and your experience with dogs..."
                    className="w-full border border-warm-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sage-500 focus:border-transparent"
                  />
                </div>
              </div>

              {error && (
                <p className="mt-4 text-sm text-red-600 text-center bg-red-50 p-3 rounded-lg">
                  {error}
                </p>
              )}

              <div className="flex justify-between mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setStep("role");
                    setRole(null);
                  }}
                  className="text-sm text-warm-500 hover:text-warm-700 transition-colors"
                >
                  &larr; Back
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-sage-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-sage-700 transition-colors disabled:opacity-50"
                >
                  {saving ? "Setting up..." : "Finish Setup"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Step: Done */}
        {step === "done" && (
          <div className="text-center">
            <div className="text-5xl mb-4">🎉</div>
            <h1 className="text-2xl font-bold text-warm-900 mb-2">
              You&apos;re All Set!
            </h1>
            <p className="text-warm-500">
              Taking you to your dashboard...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
