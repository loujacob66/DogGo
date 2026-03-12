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
    return NextResponse.json({ error: "Missing authorization" }, { status: 401 });
  }

  const token = authHeader.replace("Bearer ", "");

  // Validate the JWT server-side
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
 * GET /api/admin/users
 * List all auth users merged with their profile data.
 */
export async function GET(request: NextRequest) {
  const result = await verifyAdmin(request);
  if (result instanceof NextResponse) return result;

  // List all auth users
  const {
    data: { users },
    error: listError,
  } = await getSupabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 100 });

  if (listError) {
    return NextResponse.json({ error: listError.message }, { status: 500 });
  }

  // Fetch all profiles to merge
  const { data: profiles } = await getSupabaseAdmin().from("profiles").select("*");

  const profileMap = new Map(
    (profiles ?? []).map((p: { id: string }) => [p.id, p])
  );

  const merged = users.map((u) => ({
    id: u.id,
    email: u.email,
    created_at: u.created_at,
    last_sign_in_at: u.last_sign_in_at,
    provider: u.app_metadata?.provider ?? "email",
    profile: profileMap.get(u.id) ?? null,
  }));

  return NextResponse.json({ users: merged });
}

/**
 * DELETE /api/admin/users
 * Delete an auth user by ID. Cascades to profile + memberships.
 */
export async function DELETE(request: NextRequest) {
  const result = await verifyAdmin(request);
  if (result instanceof NextResponse) return result;
  const caller = result;

  const body = await request.json();
  const { userId } = body;

  if (!userId || typeof userId !== "string") {
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  }

  // Prevent self-deletion
  if (userId === caller.id) {
    return NextResponse.json(
      { error: "Cannot delete yourself" },
      { status: 400 }
    );
  }

  // Delete the auth user (cascades to profiles, memberships, etc.)
  const { error: deleteError } =
    await getSupabaseAdmin().auth.admin.deleteUser(userId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
