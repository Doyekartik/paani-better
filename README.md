# Paani — personal water journal

A static, offline-first PWA. No account, database, password, API routes, or environment variables are required.

## Deploy to Vercel
1. Upload the **contents** of this folder to the root of your GitHub repository (not the folder as a nested directory).
2. In Vercel, import that repository.
3. Framework Preset: **Other**.
4. Build Command: leave blank. Output Directory: leave blank. Install Command: leave blank.
5. Deploy. The included `vercel.json` supplies only static-site headers; it does not define serverless functions.

## Install on iPhone
1. Open the deployed URL in Safari.
2. Tap Share → Add to Home Screen → Add.
3. Open Paani from the Home Screen.

## Features
- One-tap 2,200 ml jug logging.
- One-tap 200 ml and 300 ml glass logging.
- Custom ml entry with common presets.
- Daily progress, jug-equivalent count, undo, and recent history.
- Editable goal and reminder interval/window.
- Export/import JSON backup.
- Offline shell after first successful load; entries are saved locally on that device.

## Important notification limitation
This no-backend version can show browser notifications while the app is open and active. It cannot reliably wake itself to send scheduled reminders when fully closed or suspended. Reliable background push on iPhone requires the app to be added to the Home Screen on iOS/iPadOS 16.4+ **and** a real Web Push server that stores subscriptions and sends push messages. This starter intentionally avoids a password-protected API/backend so it deploys simply and doesn't reproduce the previous “Set the deployment password first” endpoint error.

## Hydration note
The default 3,000 ml is a practical **beverage** tracking goal, not a medical prescription. The National Academies' adequate intake for adult men is 3.7 L/day of total water, which includes water from food; the cited reference estimates roughly 3.0 L from beverages for men aged 19–30. Individual needs vary with heat, exercise, diet, and health. Creatine does not mean you should force excessive water; drink regularly and respond to thirst. Do not rapidly overdrink.

References:
- National Academies, Dietary Reference Intakes for Water: https://www.nationalacademies.org/read/10925/chapter/6
- Apple, Web Push in Home Screen web apps: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
