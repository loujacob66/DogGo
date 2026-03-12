import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Verify the caller is the system superadmin (email matches ADMIN_EMAIL env var).
 * Returns the caller's user object or a NextResponse error.
 */
async function verifyAdmin(request: NextRequest) {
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

  // Check if the caller's email matches the superadmin email
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail || caller.email?.toLowerCase() !== adminEmail.toLowerCase()) {
    return NextResponse.json(
      { error: "Forbidden: not a system admin" },
      { status: 403 }
    );
  }

  return caller;
}

/**
 * GET /api/admin/invites
 * List all invites across the system with household and inviter details.
 */
export async function GET(request: NextRequest) {
  const result = await verifyAdmin(request);
  if (result instanceof NextResponse) return result;

  const supabaseAdmin = getSupabaseAdmin();

  const { data: invites, error } = await supabaseAdmin
    .from("household_invites")
    .select(
      "*, household:households(name), inviter:profiles!invited_by(display_name, email)"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ invites: invites ?? [] });
}

/**
 * DELETE /api/admin/invites
 * Cancel a specific invite by setting its status to 'declined'.
 */
export async function DELETE(request: NextRequest) {
  const result = await verifyAdmin(request);
  if (result instanceof NextResponse) return result;

  const body = await request.json();
  const { inviteId } = body;

  if (!inviteId || typeof inviteId !== "string") {
    return NextResponse.json({ error: "Missing inviteId" }, { status: 400 });
  }

  const supabaseAdmin = getSupabaseAdmin();

  const { error } = await supabaseAdmin
    .from("household_invites")
    .update({ status: "declined" })
    .eq("id", inviteId)
    .eq("status", "pending");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
