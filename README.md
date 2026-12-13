# Watch History — cloud-only

Firebase is the only permanent library. There is no device chooser, persistent local library, offline mode, automatic backup or reload/close confirmation. Firestore and optional Google sign-in use memory-only persistence. Ordinary browser HTTP caches, clipboard contents, explicit downloads and device/OS traces are outside the app's control.

## Private access and permanent document deletion
The existing public rules (firestore.rules) remain until the owner configures access. They allow public reads and updates but prohibit document deletion. The app first tries actual deletion; if legacy rules deny it, the item's entire content is erased, leaving only an empty deletion marker. Never enable public hard deletion.

1. Firebase Console, project watch-history-31e22: Authentication > Sign-in method > enable Google. Add dc-claims-tools.github.io under Authentication > Settings > Authorized domains.
2. Website Settings > Account and privacy > Sign in with Google. Use your own account; copy the displayed Firebase UID. Verify sign-in works before changing rules.
3. Replace REPLACE_WITH_YOUR_FIREBASE_UID in firestore.private.rules with that exact UID. Publish the completed rules in Firebase Console > Firestore Database > Rules. Do not publish the placeholder.
4. Reopen, sign in with the same account and verify existing notes and watch history. The same collection is used; no copying of cloud records is required.
5. Settings > Remove old trash and versions clears previously trashed records, stored note versions and obsolete deletion markers after confirmation. Close older app tabs first.

Google sign-in must be repeated after reload. Only deployed database rules enforce privacy. Rotate previously exposed credentials if appropriate. Provider backups/PITR and other independently retained copies are not erased by this app.

## Usage
- Bulk import UTF-8 code/text, then copy individual notes or Copy all parts on another device. Each note contains at most 100,000 characters; cloud operations are capped at 400 records and 5 MiB of serialized changes per transaction. Split larger imports into smaller files.
- Writes wait for Firebase confirmation. Reloading discards unsaved drafts without a warning.
- Active watch library, catalogue search, viewing progress, collections, categories, notifications and appearance controls remain. Preferences reset on reload. Note listings fetch projected metadata using Firestore REST. Full note text is retrieved individually on open/copy, or for the explicitly requested imported group. No note body is cached in the library. Title/category/filename search replaces full-text note search; old notes may show their character count only when opened. Metadata refreshes when entering Notepad, on focus, and every 60 seconds while visible, rather than by an unprojected realtime listener.
- Legacy local copies are inspected after cloud connection and cleared when no record appears newer or missing online. Potentially unsynced copies are not silently uploaded or destroyed. Settings > Clear old browser copies removes them explicitly without affecting Firebase or other GitHub Pages apps.
- New deletes have no recycle bin. Existing trash and old versions remain hidden until the one-time historical cleanup. No automatic note version capture.
- Keep source files until import is confirmed online. No automatic recovery of accidental deletes.

TVmaze (CC BY-SA) and TMDB supply catalogue metadata.

## Session clearing
Default idle timeout: 5 minutes. Settings > Automatic memory clearing offers 1, 5, 10, 15, 30 minutes or never. Only the non-sensitive timeout choice is retained in the URL. The Clear session header button, or an idle timeout, aborts session requests and replaces the page with an empty session screen. Resume requests fresh metadata. Unsaved drafts are discarded without a popup. Timers may be throttled by the browser while hidden; expiry is checked on return. Browser/OS memory traces, clipboard and downloaded files are outside this control. Existing public rules still apply; no backend migration or security-rule deployment is performed.

## Quiet interface
All application-generated confirmation dialogs, native alerts/prompts and floating toast notifications are disabled. Explicit deletion, viewing-history clearing and cleanup actions proceed immediately. Unsaved bulk imports are discarded on close. Save conflicts remain in the editor with inline Save as new note and Discard draft actions. Operation results appear as plain inline status text. User-opened editors, navigation, the browser's file picker, clipboard/download permissions and explicitly requested Google authentication remain available; browser/provider-controlled prompts cannot be suppressed by this app.
