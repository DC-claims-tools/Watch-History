# Watch History
A responsive, local-first progressive web app. No build step, npm or server required.

## Try it first
Open index.html in a desktop browser, or serve this folder with `python -m http.server 8000` and visit http://localhost:8000. Manual titles, progress, search, viewing dates, export and import work locally. Browser file-mode storage varies; use the hosted site for your permanent library. TVmaze search requires Internet; movie search requires a TMDB API credential. No real history is preloaded.

## Publish on GitHub Pages
1. Application files are already uploaded to this repository. Do not publish your exported history or credentials.
2. Repository Settings > Pages > Build and deployment > Deploy from a branch > main > /(root) > Save. Once Pages shows the URL, open it. Use that same URL on all devices.
3. On Android Chrome, open the published URL, tap the three-dot menu and choose Install app or Add to Home screen. The service worker caches the app shell after the first successful visit. Remote search, posters and sync need Internet; manually saved records remain accessible locally.

## Shared public library (no login)
Publish the included firestore.rules in Firebase Console > Firestore Database > Rules. The shared collection publicWatchHistory is readable and writable without authentication. Anyone can view or alter its records, including viewing notes and timestamps. Keep backups and avoid private information. Previous authenticated records are retained separately; existing local records merge automatically when the app opens. Edits save locally and sync automatically; offline or failed writes retry on reconnect or when the app is reopened. Open the same URL on all devices. No account or password required. If a previously signed-in library exists only in the old private collection, restore its JSON backup on the updated app.

## Optional movie catalogue
Create an account at https://www.themoviedb.org and obtain an API key or API Read Access Token through account settings. Enter it under Settings > Movie catalogue. No key is needed for TVmaze TV search. Movie and TV records may always be added manually. API credentials are saved in the browser, not your repository or cloud records; do not use an administrative key. TV data comes from TVmaze (CC BY-SA); movie data from TMDB. Catalogue data may be incomplete or change. Refresh a catalogue-linked TV show to obtain new episodes; future-dated episodes are shown but cannot be marked watched until released. Specials without normal episode numbers are excluded.

## Using the app
- Library: search titles, alternate titles or release years. Open a title to see completion, next unwatched released episode, personal notes and rating.
- Search: matching existing titles appear above remote catalogue results. Choose Add or enter manually. For manual TV shows, enter a comma-separated count for each season (e.g. `10, 8, 12`). Add/edit season counts later.
- Seasons: expand the season to see all episodes; mark one episode or the entire released season. One-tap marks record the current timestamp. Past date supports a chosen timestamp or unknown date. Season marking preserves previously recorded dates. The season list is collapsed by default.
- History: latest known viewing time per watched episode/movie, not a repeat-viewing journal. Unknown dates remain unknown. Times display in the current device time zone; exact timestamps are stored in UTC.
- Settings: export/import JSON for backups or manual device transfer. Clearing browser data deletes local-only records. Import merges by title ID, not by spelling. Deletion records are retained to avoid reappearing after sync. The included Google Sheet is separate; there is no automatic spreadsheet migration.

## Automatic TV catalogue updates
Saved TVmaze-linked shows are checked when the app opens, after cloud data arrives, on reconnect, and periodically while visible. Successful checks are cached per device for one hour, with paced requests and automatic retries. Existing viewing timestamps are preserved by episode ID, including watched episodes removed from the source. The library distinguishes ongoing caught-up shows from ended completed series, highlights available new releases, and displays known upcoming premieres and episode dates. Manually entered shows still require manual season edits. Catalogue updates depend on TVmaze's data and the app being open online.

## Notepad
The Notepad tab supports multiple plain-text notes, optional titles, editing, search, deletion and explicit saving with confirmation. Notes sync via the existing shared public collection and are included in JSON backups; they are excluded from movie and TV statistics and catalogue search. Notes are public, not suitable for confidential data. Closing an editor without saving discards unsaved edits. If an open note was edited on another device, the editor offers to save a separate copy rather than silently overwriting it.
