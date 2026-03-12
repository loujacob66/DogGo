"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import type { Profile, Household, HouseholdMember } from "@/lib/types";

type ProfileContextType = {
  profile: Profile | null;
  household: Household | null;
  members: HouseholdMember[];
  loading: boolean;
  refresh: () => Promise<void>;
};

const ProfileContext = createContext<ProfileContextType>({
  profile: null,
  household: null,
  members: [],
  loading: true,
  refresh: async () => {},
});

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [loading, setLoading] = useState(true);

  // Prevent redundant reloads when user object reference changes but ID hasn't
  const lastLoadedUserId = useRef<string | null>(null);
  // Prevent concurrent loads
  const loadingRef = useRef(false);

  const loadProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setHousehold(null);
      setMembers([]);
      lastLoadedUserId.current = null;
      setLoading(false);
      return;
    }

    // Skip if we already loaded for this exact user
    if (lastLoadedUserId.current === user.id) {
      setLoading(false);
      return;
    }

    // Prevent concurrent loads
    if (loadingRef.current) return;
    loadingRef.current = true;

    try {
      // Fetch profile
      const { data: profileData } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      setProfile(profileData);

      if (profileData?.onboarding_completed) {
        if (profileData.role === "owner") {
          // Fetch household via membership — use maybeSingle() since
          // an invited user may not have a membership yet
          const { data: membershipData } = await supabase
            .from("household_members")
            .select("*, household:households(*)")
            .eq("profile_id", user.id)
            .limit(1)
            .maybeSingle();

          if (membershipData) {
            setHousehold(
              (membershipData as HouseholdMember & { household: Household })
                .household
            );

            // Fetch all members of this household
            const { data: membersData } = await supabase
              .from("household_members")
              .select("*, profile:profiles(*)")
              .eq("household_id", membershipData.household_id);

            setMembers((membersData as HouseholdMember[]) ?? []);
          } else {
            setHousehold(null);
            setMembers([]);
          }
        } else {
          // Walker: load first approved household (if any) — use maybeSingle()
          // since a walker may not have any approved households yet
          const { data: walkerHousehold } = await supabase
            .from("walker_households")
            .select("*, household:households(*)")
            .eq("walker_profile_id", user.id)
            .eq("status", "approved")
            .limit(1)
            .maybeSingle();

          if (walkerHousehold) {
            setHousehold(
              (walkerHousehold as { household: Household }).household
            );
          } else {
            setHousehold(null);
          }
        }
      }

      lastLoadedUserId.current = user.id;
    } catch (err) {
      console.error("Error loading profile:", err);
      setProfile(null);
      setHousehold(null);
      setMembers([]);
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      loadProfile();
    }
  }, [authLoading, loadProfile]);

  return (
    <ProfileContext.Provider
      value={{ profile, household, members, loading, refresh: loadProfile }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
