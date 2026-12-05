# Watch History
A responsive, local-first progressive web app. No build step, npm or server required.

## Try it first
Open index.html in a desktop browser, or serve this folder with `python -m http.server 8000` and visit http://localhost:8000. Manual titles, progress, search, viewing dates, export and import work locally. Browser file-mode storage varies; use the hosted site for your permanent library. TVmaze search requires Internet; movie search requires a TMDB API credential. No real history is preloaded.

## Publish on GitHub Pages
1. Application files are already uploaded to this repository. Do not publish your exported history or credentials.
2. Repository Settings > Pages > Build and deployment > Deploy from a branch > main > /(root) > Save. Once Pages shows the URL, open it. Use that same URL on all devices.
3. On Android Chrome, open the published URL, tap the three-dot menu and choose Install app or Add to Home screen. The service worker caches the app shell after the first successful visit. Remote search, posters and sync need Internet; manually saved records remain accessible locally.

## Optional cloud synchronization (required for automatic cross-device access)
1. At https://console.firebase.google.com create a personal project. Register a Web app (</>); copy its Firebase configuration object. Paste only the object as strict JSON (double-quoted keys and values, no `const firebaseConfig =`, comments, or trailing commas) into Settings > Cloud synchronization. The web configuration is public project configuration, not an admin credential. Never paste service account keys.
2. Firebase Authentication > Sign-in method > Google > Enable; supply the project support email. Authentication > Settings > Authorized domains: add your GitHub Pages host, e.g. `YOUR_USERNAME.github.io` (no path). Use the HTTPS site, not file://, for sign-in.
3. Firestore Database > Create database, choose a region and production mode. In Rules, replace the rules with the contents of `firestore.rules` and Publish. These rules limit each account to its own titles. Do not use public/test-mode rules. Review Firebase quotas and pricing before enabling any billing.
4. Open the published site, go to Settings, paste the configuration JSON and save. Sign in with Google. Repeat the configuration and sign-in on each browser/device. Existing local records merge into the signed-in account. Use only your own account and devices. Signing out leaves a local copy; export and clear the site's browser data if using a shared device.
5. Test by adding a title on one device and opening the app on another. Keep JSON backups. Individual titles sync with last-modified-wins conflict resolution; avoid editing the same title simultaneously on multiple devices. If sync fails, records are still stored locally; reconnect/sign in again and confirm the other device has the changes. Cloud configuration, Google sign-in, and deployment must be completed by the account owner; they were not provisioned with this package.

## Optional movie catalogue
Create an account at https://www.themoviedb.org and obtain an API key or API Read Access Token through account settings. Enter it under Settings > Movie catalogue. No key is needed for TVmaze TV search. Movie and TV records may always be added manually. API credentials are saved in the browser, not your repository or cloud records; do not use an administrative key. TV data comes from TVmaze (CC BY-SA); movie data from TMDB. Catalogue data may be incomplete or change. Refresh a catalogue-linked TV show to obtain new episodes; future-dated episodes are shown but cannot be marked watched until released. Specials without normal episode numbers are excluded.

## Using the app
- Library: search titles, alternate titles or release years. Open a title to see completion, next unwatched released episode, personal notes and rating.
- Search: matching existing titles appear above remote catalogue results. Choose Add or enter manually. For manual TV shows, enter a comma-separated count for each season (e.g. `10, 8, 12`). Add/edit season counts later.
- Seasons: expand the season to see all episodes; mark one episode or the entire released season. One-tap marks record the current timestamp. Past date supports a chosen timestamp or unknown date. Season marking preserves previously recorded dates. The season list is collapsed by default.
- History: latest known viewing time per watched episode/movie, not a repeat-viewing journal. Unknown dates remain unknown. Times display in the current device time zone; exact timestamps are stored in UTC.
- Settings: export/import JSON for backups or manual device transfer. Clearing browser data deletes local-only records. Import merges by title ID, not by spelling. Deletion records are retained to avoid reappearing after sync. The included Google Sheet is separate; there is no automatic spreadsheet migration.
