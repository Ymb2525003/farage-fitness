# Faraga Fitness

Faraga Fitness is a coach-led meal-plan management app. Coaches invite clients, review intake
forms, build macro-based meal plans, manage subscriptions, and answer meal-change requests.
Clients can review their current recurring meal plan, maintain profile details, submit intake information, and
send feedback to their assigned coach.

## Product Preview

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Faraga Fitness login and registration screen" width="100%">
</p>

| Coach overview | Client management |
| --- | --- |
| ![Faraga Fitness coach dashboard](docs/screenshots/coach-dashboard.png) | ![Faraga Fitness client management](docs/screenshots/client-management.png) |

### Athlete Experience

![Faraga Fitness athlete dashboard](docs/screenshots/athlete-dashboard.png)

## Stack

- Next.js App Router and React
- Tailwind CSS
- MongoDB
- Signed HTTP-only cookie sessions
- Zod request validation
- Vitest
- Vercel cron support

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in:

   ```env
   MONGODB_URI=
   MONGODB_DB=faraga_fitness
   SESSION_SECRET=
   CRON_SECRET=
   APP_URL=http://localhost:3000
   RESEND_API_KEY=
   EMAIL_FROM=
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000`.

The app does not have an offline demo mode. MongoDB and `SESSION_SECRET` must be configured.

`RESEND_API_KEY` and `EMAIL_FROM` are optional during local development. When they are configured,
the app sends intake invitations, plan assignment/update notices, and password-reset emails.

## Admin Bootstrap

All public registrations are created as pending clients. Promote an existing account through the
database-backed admin script:

```bash
npm run admin:promote -- --email coach@example.com
```

For a fresh database containing exactly one account:

```bash
npm run admin:promote -- --only-user
```

The application never accepts an admin role from the browser or registration request.

## Coach-Client Access

- Coaches identify a client by email and send an in-app intake request.
- The client registers or signs in, completes the intake, and submits it.
- Intake submission atomically accepts the coach-client connection.
- Coaches can only view or update clients connected to their own account.
- Meal plans and subscription changes require an accepted connection.
- Assigned plan meals remain visible every day during the client's active coaching period.

## Subscription Expiry

`vercel.json` schedules `/api/cron/subscriptions` daily at 01:00 UTC. Set `CRON_SECRET` in the
deployment environment. Vercel sends it as a bearer token to the protected route.

Admin screens also run one expiry sweep when opened, which is useful during local development.

## Commands

```bash
npm run dev
npm run lint
npm test
npm run build
npm run start
```

## Deployment

1. Create a MongoDB database and restrict its network/database credentials.
2. Configure `MONGODB_URI`, `MONGODB_DB`, `SESSION_SECRET`, `CRON_SECRET`, and `APP_URL` in
   Vercel under Project Settings > Environment Variables.
3. To enable email, verify a sending domain in Resend, then add `RESEND_API_KEY` and `EMAIL_FROM`
   to the same Vercel environment.
4. Apply variables to Production and Preview as needed. Redeploy after changing any variable.
5. Keep `.env.local` private. It is ignored by Git and must never be committed.
6. Deploy to Vercel or another Node.js-compatible platform.
7. Verify `GET /api/health`. `emailConfigured` should be `true` after email setup.
8. Register or promote the first admin.
9. Test the full invite, intake, plan, feedback, password reset, and expiry flow before onboarding
   clients.

## Password Recovery

- The login screen includes a Forgot password flow.
- Reset tokens are random, stored only as signed hashes, single-use, and expire after 30 minutes.
- Completing a reset invalidates older login sessions for that account.
- In local development without Resend, the reset request returns a local test link. Production
  never exposes the reset token in the API response.

## Main Collections

- `users`
- `coachClientRequests`
- `mealPlanRequests`
- `mealPlans`
- `meals`
- `mealChangeFeedback`
- `authRateLimits`
- `passwordResetTokens`

Client profile details are stored inside the relevant `users` document. Older profile data found
in browser storage is migrated to MongoDB the next time that client opens the dashboard.
