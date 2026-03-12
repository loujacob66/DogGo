import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * GET /api/admin/is-superadmin
 * Lightweight check: returns { isSuperAdmin: boolean }.
 * Used by the client to show/hide the Admin nav link.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return NextResponse.json({ isSuperAdmin: false });
  }

  const token = authHeader.replace("Bearer ", "");

  const {
    data: { user },
    error,
  } = await getSupabaseAdmin().auth.getUser(token);

  if (error || !user) {
    return NextResponse.json({ isSuperAdmin: false });
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const isSuperAdmin =
    !!adminEmail && user.email?.toLowerCase() === adminEmail.toLowerCase();

  return NextResponse.json({ isSuperAdmin });
}
