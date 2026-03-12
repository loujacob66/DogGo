import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Verify the caller is an authenticated household admin.
 * Returns { caller, householdId } or a NextResponse error.
 */
async function verifyHouseholdAdmin(request: NextRequest) {
  const supabaseAdmin = getSupabaseAdmin();

  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "Missing authorization" },
      { status: 401 }
    );
  }

  const token = authHeader.replace("Bearer ", "");

  const {
    data: { user: caller },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);

  if (authError || !caller) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const { data: membership } = await supabaseAdmin
    .from("household_members")
    .select("household_id, role")
    .eq("profile_id", caller.id)
    .eq("role", "admin")
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json(
      { error: "Forbidden: not a household admin" },
      { status: 403 }
    );
  }

  return { caller, householdId: membership.household_id as string };
}

/**
 * DELETE /api/household/members
 * Remove a member from the household (does NOT delete their account).
 */
export async function DELETE(request: NextRequest) {
  const result = await verifyHouseholdAdmin(request);
  if (result instanceof NextResponse) return result;

  const { caller, householdId } = result;

  const body = await request.json();
  const { profileId } = body;

  if (!profileId || typeof profileId !== "string") {
    return NextResponse.json({ error: "Missing profileId" }, { status: 400 });
  }

  // Cannot remove yourself
  if (profileId === caller.id) {
    return NextResponse.json(
      { error: "Cannot remove yourself" },
      { status: 400 }
    );
  }

  const supabaseAdmin = getSupabaseAdmin();

  // Check target is in the same household
  const { data: targetMembership } = await supabaseAdmin
    .from("household_members")
    .select("household_id")
    .eq("household_id", householdId)
    .eq("profile_id", profileId)
    .maybeSingle();

  if (!targetMembership) {
    return NextResponse.json(
      { error: "User is not a member of your household" },
      { status: 404 }
    );
  }

  // Prevent removing the household creator
  const { data: household } = await supabaseAdmin
    .from("households")
    .select("created_by")
    .eq("id", householdId)
    .single();

  if (household?.created_by === profileId) {
    return NextResponse.json(
      { error: "Cannot remove the household creator" },
      { status: 400 }
    );
  }

  // Delete the membership row only — account stays intact
  const { error } = await supabaseAdmin
    .from("household_members")
    .delete()
    .eq("household_id", householdId)
    .eq("profile_id", profileId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
