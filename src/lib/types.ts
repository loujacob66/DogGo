// ============================================================
// Auth & Profiles
// ============================================================

export interface Profile {
  id: string;
  role: "owner" | "walker";
  display_name: string | null;
  email: string | null;
  avatar_url: string | null;
  bio: string | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Households
// ============================================================

export interface Household {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

export interface HouseholdMember {
  household_id: string;
  profile_id: string;
  role: "admin" | "member";
  joined_at: string;
  profile?: Profile;
  household?: Household;
}

export interface HouseholdInvite {
  id: string;
  household_id: string;
  invited_email: string;
  invited_by: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  accepted_at: string | null;
  expires_at: string;
  household?: Household;
}

export interface WalkerHousehold {
  id: string;
  walker_profile_id: string;
  household_id: string;
  status: "pending" | "approved" | "removed";
  requested_at: string;
  approved_at: string | null;
  profile?: Profile;
  household?: Household;
}

// ============================================================
// Dogs
// ============================================================

export interface Dog {
  id: string;
  household_id: string;
  name: string;
  breed: string | null;
  gender: string | null;
  weight_lbs: number | null;
  birthday: string | null;
  photo_url: string | null;
  home_city_state: string | null;
  is_lost: boolean;
  notes: string | null;
  fi_pet_id: string | null;
  fi_device_id: string | null;
  fi_last_synced_at: string | null;
  fi_metadata: Record<string, unknown> | null;
  created_at: string;
  // Joined fields
  household?: Household;
}

// ============================================================
// Walks
// ============================================================

export interface Walk {
  id: string;
  dog_id: string;
  walker_id: string;
  scheduled_at: string;
  started_at: string | null;
  completed_at: string | null;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  distance_miles: number | null;
  duration_minutes: number | null;
  route_notes: string | null;
  created_at: string;
  // Joined fields
  dog?: Dog;
  walker?: Profile;
}

export interface WalkEvent {
  id: string;
  walk_id: string;
  event_type: "pee" | "poo" | "drink" | "rest" | "incident";
  noted_at: string;
  notes: string | null;
}

// ============================================================
// Health & Activity
// ============================================================

export interface HealthLog {
  id: string;
  dog_id: string;
  log_type: "weight" | "vet_visit" | "medication" | "note";
  value: string | null;
  unit: string | null;
  logged_at: string;
  notes: string | null;
}

export interface FiActivityLog {
  id: string;
  dog_id: string;
  log_date: string;
  period: "daily" | "weekly" | "monthly";
  total_steps: number | null;
  step_goal: number | null;
  total_distance: number | null;
  sleep_minutes: number | null;
  nap_minutes: number | null;
  last_latitude: number | null;
  last_longitude: number | null;
  area_name: string | null;
  place_name: string | null;
  synced_at: string;
}

// ============================================================
// Views & Functions
// ============================================================

export interface WalkSummary {
  walk_id: string;
  scheduled_at: string;
  started_at: string | null;
  completed_at: string | null;
  status: string;
  distance_miles: number | null;
  duration_minutes: number | null;
  route_notes: string | null;
  dog_id: string;
  dog_name: string;
  dog_breed: string | null;
  household_id: string;
  walker_id: string;
  walker_name: string;
}

export interface DogStats {
  total_walks: number;
  total_distance: number;
  avg_duration: number;
}
