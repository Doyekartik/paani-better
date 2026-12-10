# Paani 2.0 — personal hydration companion

Paani is an offline-first, white-and-blue hydration journal designed for a 2,200 ml jug. The upgrade deliberately retains the original `localStorage` key (`paani-v1`) and the existing day/entry structure, so an existing browser profile can continue using its current hydration history.

## What's included

- Premium white-and-blue responsive interface with animated water vessel.
- One-tap full jug (2,200 ml), half jug (1,100 ml), large glass (300 ml), small glass (200 ml), and custom logging.
- Undo last entry, animated feedback, optional haptics, and reduced-motion setting.
- Weekly average, goal-day count, best day, streaks, weekly chart, and monthly consistency view.
- Month calendar with per-day totals and logged entries.
- Export/import JSON backup. Import merges into the same Paani state shape; keep a backup before moving devices.
- Offline app shell and Web Push service-worker handlers.
- Real push subscription, test push, and scheduled reminder delivery endpoints.

## Deploy the app and API to Vercel

1. Upload the **contents** of this folder to the root of your GitHub repository. Do not nest the folder inside another project folder.
2. Import the repository into Vercel.
3. Framework Preset: **Other**. Build Command: leave blank. Output Directory: leave blank. Install Command: leave blank. Vercel will install the `web-push` dependency from `package.json` and deploy the `/api` functions.
4. Add the environment variables described below, then redeploy.
5. The static PWA works without push environment variables, but real background push won't be enabled until the push setup is complete.

There is no `PAANI_PASSWORD` requirement and no password-protected app gate in this project.

## Configure real Web Push (one-time setup)

Real background push needs a VAPID key pair, a small persistent subscription table, and a scheduled caller for the reminder endpoint. The test-push endpoint can be used independently to verify delivery as soon as the VAPID keys and database are configured.

### 1. Create a Supabase project and table

1. Create a project at https://supabase.com.
2. Open **SQL Editor** and run the complete contents of `supabase/schema.sql`.
3. In Supabase project settings, copy the Project URL and the `service_role` secret key. Keep the service-role key private; it belongs only in Vercel server environment variables, never in frontend code or GitHub.

### 2. Generate VAPID keys

On a computer with Node.js/npm and internet access, run:

```bash
npx web-push generate-vapid-keys
```

Copy the generated public and private keys. Do not commit the private key.

### 3. Add these Vercel environment variables

Add them to **Production** (and Preview if you want to test preview deployments), then redeploy:

| Variable | Value |
|---|---|
| `VAPID_PUBLIC_KEY` | Generated VAPID public key |
| `VAPID_PRIVATE_KEY` | Generated VAPID private key — secret |
| `VAPID_SUBJECT` | A contact URI, e.g. `mailto:your-real-email@example.com` |
| `SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role secret — secret |
| `CRON_SECRET` | A long random secret used to protect the reminder scheduler |

Use a real email address in `VAPID_SUBJECT`. Generate `CRON_SECRET` with a password manager or a cryptographically secure random generator.

### 4. Install Paani on iPhone and test

1. Use the deployed HTTPS URL in Safari on iOS/iPadOS 16.4 or newer.
2. Tap Share → Add to Home Screen.
3. Open Paani from its Home Screen icon.
4. Open Settings → Enable reminders and allow notifications.
5. Tap **Send test notification**. The API sends a real Web Push message to the subscribed device; it is not merely an in-page preview.

If the app is not installed on the iPhone Home Screen, iOS Web Push may not be available. Browser/device notification settings must also allow Paani.

## Schedule recurring reminders

`/api/push/reminders` is a protected job endpoint. It checks each stored subscription's enabled state, local timezone, active-hours window, interval, and remaining daily goal before sending a push. It removes expired subscriptions automatically.

Configure an external cron/scheduler to make an HTTPS **GET** request every 15 minutes:

```text
https://YOUR-VERCEL-DOMAIN/api/push/reminders
```

Include this request header:

```text
Authorization: Bearer YOUR_CRON_SECRET
```

Use a scheduler such as a hosted cron service that supports custom HTTP headers. Vercel Hobby's built-in Cron schedule limits can prevent a 15-minute schedule, so this project does not silently rely on a Vercel Cron schedule that may not run on the Hobby plan. The test notification does not require the scheduler; the scheduler is only for automatic recurring reminders.

## Data and privacy notes

- Hydration entries remain in the browser's local storage on the device. Push subscriptions and reminder preferences are stored in your Supabase table so the server can deliver background notifications.
- The server stores the push endpoint and browser subscription keys; it does not upload your water-entry history.
- Export a JSON backup before changing browsers/devices. Browser local storage is not automatically shared between devices.
- The daily 3,000 ml beverage target is an editable tracking preference, not a medical prescription. Hydration needs vary.

## Local checks

- Static PWA files are at the project root.
- Serverless API routes are under `/api/push/`.
- `web-push` is installed by Vercel from `package.json`.
- No build command is required.
