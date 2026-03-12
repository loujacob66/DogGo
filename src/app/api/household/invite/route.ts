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

  // Check if caller is a household admin and get their household_id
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
 * Send an email via SMTP2Go's REST API.
 */
async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.SMTP2GO_API_KEY;
  const sender = process.env.SMTP2GO_SENDER;

  if (!apiKey || !sender) {
    return { success: false, error: "SMTP2Go not configured" };
  }

  const res = await fetch("https://api.smtp2go.com/v3/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      to: [to],
      sender: sender,
      subject: subject,
      html_body: html,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    return { success: false, error: `SMTP2Go error: ${res.status} ${body}` };
  }

  const data = await res.json();
  if (data.data?.succeeded > 0) {
    return { success: true, error: null };
  }

  return {
    success: false,
    error: data.data?.failures?.[0]?.error || "Email send failed",
  };
}

/**
 * Build the HTML invite email.
 */
function buildInviteEmail(householdName: string, joinUrl: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px;">
      <h1 style="font-size: 24px; color: #3d2f20; margin-bottom: 8px;">
        You&rsquo;re invited!
      </h1>
      <p style="font-size: 16px; color: #8a6f4a; line-height: 1.5; margin-bottom: 24px;">
        You&rsquo;ve been invited to join <strong style="color: #3d2f20;">${householdName}</strong> on DogGo,
        a household dog walking app.
      </p>
      <a
        href="${joinUrl}"
        style="display: inline-block; background-color: #d97706; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600;"
      >
        Accept Invitation
      </a>
      <p style="font-size: 13px; color: #a68960; margin-top: 24px; line-height: 1.4;">
        If you don&rsquo;t have an account yet, you&rsquo;ll be able to create one first.
        Once signed in, your pending invitation will appear automatically.
      </p>
      <hr style="border: none; border-top: 1px solid #f0e6d6; margin: 24px 0;" />
      <p style="font-size: 12px; color: #c4a882;">
        DogGo &mdash; Household Dog Walking
      </p>
    </div>
  `;
}

/**
 * POST /api/household/invite
 * Create an invite and send the email via SMTP2Go.
 */
export async function POST(request: NextRequest) {
  // 1. Auth verification
  const result = await verifyHouseholdAdmin(request);
  if (result instanceof NextResponse) return result;

  const { caller, householdId } = result;

  // 2. Parse and validate body
  const body = await request.json();
  const email = body.email?.toLowerCase().trim();

  if (!email || typeof email !== "string") {
    return NextResponse.json({ error: "Missing email" }, { status: 400 });
  }

  // 3. Check for existing pending (non-expired) invite
  const supabaseAdmin = getSupabaseAdmin();
  const { data: existingInvite } = await supabaseAdmin
    .from("household_invites")
    .select("id")
    .eq("household_id", householdId)
    .eq("invited_email", email)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (existingInvite) {
    return NextResponse.json(
      { error: "This person already has a pending invite." },
      { status: 409 }
    );
  }

  // 4. Look up household name for the email
  const { data: household } = await supabaseAdmin
    .from("households")
    .select("name")
    .eq("id", householdId)
    .single();

  const householdName = household?.name ?? "a household";

  // 5. Insert the invite record
  const { data: invite, error: insertError } = await supabaseAdmin
    .from("household_invites")
    .insert({
      household_id: householdId,
      invited_email: email,
      invited_by: caller.id,
    })
    .select()
    .single();

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  // 6. Build the join URL from the request origin
  const origin = request.headers.get("origin") || request.nextUrl.origin;
  const joinUrl = `${origin}/household/join`;

  // 7. Send the email
  const emailResult = await sendEmail(
    email,
    `You're invited to join ${householdName} on DogGo`,
    buildInviteEmail(householdName, joinUrl)
  );

  // 8. Return success (with warning if email failed)
  if (!emailResult.success) {
    console.error("Email send failed:", emailResult.error);
    return NextResponse.json({
      invite,
      emailSent: false,
      warning:
        "Invite created but email delivery failed. Tell them to sign up and visit the Join page.",
    });
  }

  return NextResponse.json({ invite, emailSent: true });
}
