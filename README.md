# DogGo

A dog walking tracker built with Next.js 14, Supabase (Postgres), and Tailwind CSS. Manage your household's dogs, coordinate with walkers, schedule and log walks, and track health events — all from a clean, mobile-friendly interface.

## Features

### Authentication & Onboarding
- **Google OAuth** and **email/password** sign-in via Supabase Auth
- Guided onboarding flow — choose your role (owner or walker), create a household, and add your first dog
- Invited users are detected during onboarding and can accept a household invite directly

### Households
- Create a household and invite family members by email
- **Email invites** sent via SMTP2Go with 30-day expiration and duplicate prevention
- Household admins can manage members, approve/decline walker requests, and cancel pending invites
- Regular members see the household but can't perform admin actions
- Members can be removed from a household without deleting their account

### Dogs
- Add dogs to your household with breed, weight, birthday, photo, and notes
- Edit dog profiles at any time
- Each dog belongs to a household, visible to all members and approved walkers

### Walks
- Schedule walks for any dog in the household
- Track walk status: scheduled → in progress → completed
- Log distance, duration, and route notes
- Record walk events: pee, poo, drink, rest, incident (with timestamps and notes)

### Walker Role
- Walkers sign up separately and request access to a household
- Household admins approve or decline walker requests
- Approved walkers see the household's dogs and walks on their dashboard

### System Admin
- A single superadmin (configured via `ADMIN_EMAIL` env var) has access to:
  - **User Management** — view all registered users, delete accounts
  - **Invite Management** — view all invites system-wide, filter by status (pending/expired/accepted/declined), cancel pending invites
- Admin pages are completely hidden from non-superadmin users

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 14](https://nextjs.org/) (App Router) |
| Database | [Supabase](https://supabase.com/) (hosted Postgres) |
| Auth | Supabase Auth (Google OAuth + email/password, PKCE flow) |
| Styling | [Tailwind CSS](https://tailwindcss.com/) with custom warm/sage color palette |
| Email | [SMTP2Go](https://www.smtp2go.com/) REST API for transactional invite emails |
| Language | TypeScript |

## Project Structure

```
src/
├── app/
│   ├── admin/              # Superadmin pages (users, invites)
│   ├── api/
│   │   ├── admin/          # Admin API routes (users, invites, superadmin check)
│   │   └── household/      # Household API routes (invite, member removal)
│   ├── auth/callback/      # OAuth callback handler
│   ├── dogs/               # Dog list and detail pages
│   ├── household/          # Household management + join page
│   ├── login/              # Sign in / sign up
│   ├── onboarding/         # Guided setup flow
│   ├── profile/            # User profile page
│   ├── walks/              # Walk list and detail pages
│   ├── layout.tsx          # Root layout with providers
│   └── page.tsx            # Dashboard
├── components/
│   └── app-shell.tsx       # Nav bar + auth gating
├── lib/
│   ├── auth-context.tsx    # Auth provider (session, user, signOut)
│   ├── profile-context.tsx # Profile provider (profile, household, members)
│   ├── supabase.ts         # Browser Supabase client
│   ├── supabase-admin.ts   # Server-side admin client (service role key)
│   └── types.ts            # Shared TypeScript types
supabase/
└── migrations/
    ├── 001_init.sql        # Original schema + seed data
    ├── 002_households.sql  # Household-based ownership model
    └── 003_invite_cleanup.sql  # Invite expiration + duplicate prevention
```

## Database Schema

The database is organized around households:

- **profiles** — linked to `auth.users`, stores role (owner/walker), display name, avatar
- **households** — a named group (family) that owns dogs
- **household_members** — join table linking profiles to households with a role (admin/member)
- **household_invites** — email-based invites with status tracking and expiration
- **walker_households** — walker access requests with approval workflow
- **dogs** — belong to a household
- **walks** — scheduled/tracked walks linking a dog to a walker
- **walk_events** — timestamped events during a walk (pee, poo, drink, rest, incident)
- **health_logs** — weight, vet visits, medications, notes per dog
- **fi_activity_logs** — pre-wired for Fi smart collar integration (Phase 2)

Auto-created triggers handle profile creation on signup and `completed_at` timestamps on walks.

## Getting Started

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com/) project (free tier works)
- (Optional) [SMTP2Go](https://www.smtp2go.com/) account for invite emails
- (Optional) Google OAuth credentials for Google sign-in

### 1. Clone and install

```bash
git clone https://github.com/loujacob66/DogGo.git
cd DogGo
npm install
```

### 2. Configure environment

Copy the example env file and fill in your values:

```bash
cp .env.local.example .env.local
```

```env
# Required — from your Supabase project settings
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Required — email of the system admin user
ADMIN_EMAIL=your-email@example.com

# Optional — for sending invite emails
SMTP2GO_API_KEY=your-smtp2go-api-key-here
SMTP2GO_SENDER=noreply@yourdomain.com
```

### 3. Set up the database

Run the SQL migrations in order in your Supabase SQL Editor:

1. `supabase/migrations/001_init.sql` — base schema and seed data
2. `supabase/migrations/002_households.sql` — household-based ownership model (replaces the original schema)
3. `supabase/migrations/003_invite_cleanup.sql` — invite expiration and duplicate prevention

### 4. Configure Supabase Auth

In your Supabase dashboard under **Authentication > Providers**:

- **Email**: Enabled by default
- **Google** (optional): Add your Google OAuth client ID and secret

Set the **Site URL** to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the **Redirect URLs**.

### 5. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Create production build |
| `npm run start` | Run production server |
| `npm run lint` | Run ESLint |

## License

This is a personal learning project. Feel free to use it as a reference for building Next.js + Supabase applications.
