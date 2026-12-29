# Watch History

[Open Watch History](https://dc-claims-tools.github.io/Watch-History/) · [Cloudflare mirror](https://watchlog-2m0.pages.dev/) · [Open the controller](https://dc-claims-tools.github.io/Watch-History/control/)

## Password access

On either private sign-in screen, select **Set password**, confirm the Google account that owns the library, and choose a unique password of at least 15 characters. From then on, either site and the controller accept just that password. **More options** includes Google sign-in and password reset. Reset applies to this project's Firebase credential, leaving the Google account password alone.

Firebase Authentication checks the password. Firestore enforces the same verified owner UID for both sign-in methods. To avoid publishing an email address, the client uses a random salt, PBKDF2-SHA256 (600,000 iterations), and HKDF to derive separate document lookup and AES-GCM encryption keys. The public gate contains only the salt for this feature. Only an exact document get is allowed for the active encrypted address. Listing is denied. The old record is removed on reset. Always use a strong, unique password. Keep the Google backup available if setup is interrupted or you forget the password.

## Controller activation

GitHub Pages serves the interface. Only the deployed Firestore rules enforce privacy. A deployment of this repository alone leaves existing Firebase access unchanged. The controller does not claim the library is private while setup is incomplete.

1. Use [Watch History in Firebase](https://console.firebase.google.com/project/watch-history-31e22/overview). Keep the project on Spark for no billing. Enable Google, Email/Password and Anonymous in Authentication. Add `dc-claims-tools.github.io` and any other Watch History hostname you use to Authorized domains.
2. Open the controller in a regular browser and sign in with your verified Google account. Google handles passkeys and other account verification. The controller uses in-memory sign-in only.
3. Copy the personalized rules from the controller. Keep a copy of the deployed rules and preserve rules for any unrelated collections. Publish the prepared rules under Firestore Database → Rules. Never publish an unfilled template. The template in `firestore.rules` matches `control/watch.rules`. The older owner-only file does not support sharing.
4. Return to the controller, check activation, and select **Activate private mode**. It verifies access using empty test paths, checks anonymous sign-in and prepares separate title and viewing-date records. Public access starts off. Refresh older tabs. Verify owner access, a signed-out browser and a paired browser before sharing real information.

On Spark, the free quota is finite. No Cloud Functions, paid authentication, billing setup or paid subscriptions are required. When a quota is exhausted, access or changes can fail until it resets. Use the [Firestore usage dashboard](https://console.firebase.google.com/project/watch-history-31e22/firestore/databases/-default-/usage) to monitor usage.

## Controls

- **Sharing** remembers the selected permissions. Public access permits anyone with the address to use the enabled sections. The default is TV and movie titles and years. Viewing dates, notes, editing, deletion and file controls are separate. A scheduled window runs once. Public permission changes close existing public sessions.
- **Devices** approves a QR request or six digits for three minutes. Match the four-character screen check. A paired full workspace includes your saved library, history and notes but excludes controller access, settings and catalogue credentials. Public mode can stay off. Browser names are self-reported. Last seen indicates a connected page, not a verified person.
- **Links** creates one-time access for a selection or custom permissions. A selection is a snapshot of titles and years. Expiration or revocation blocks future reads. Anyone who has seen information can save it independently. The file controls switch only changes the built-in import and export actions.
- **Lock all** ends public sharing, scheduled sharing, individual approvals and unused links. You stay signed in as the owner. Normal public OFF leaves separately approved access intact. Revoking one public browser while sharing is open does not prevent a fresh public visit.
- **Activity** shows recent approvals and session changes. Closing a browser clears its in-memory session. A grant can remain visible as inactive until its deadline. The controller signs out after 15 minutes of inactivity or on reload.

The public site source and old repository revisions remain visible. Rotate credentials that were exposed by older public rules. Do not publish private data, service account keys or owner credentials in this repository.

## Owner library usage
- Bulk import UTF-8 code/text, then copy individual notes or Copy all parts on another device. Each note contains at most 100,000 characters; cloud operations are capped at 400 records and 5 MiB of serialized changes per transaction. Split larger imports into smaller files.
- Writes wait for Firebase confirmation. Reloading discards unsaved drafts without a warning.
- Active watch library, catalogue search, viewing progress, collections, categories, notifications and appearance controls remain. Preferences reset on reload. Note listings fetch projected metadata using Firestore REST. Full note text is retrieved individually on open/copy, or for the explicitly requested imported group. No note body is cached in the library. Title/category/filename search replaces full-text note search; old notes may show their character count only when opened. Metadata refreshes when entering Notepad, on focus, and every 60 seconds while visible, rather than by an unprojected realtime listener.
- Legacy local copies are inspected after cloud connection and cleared when no record appears newer or missing online. Potentially unsynced copies are not silently uploaded or destroyed. Settings > Clear old browser copies removes them explicitly without affecting Firebase or other GitHub Pages apps.
- New deletes have no recycle bin. Existing trash and old versions remain hidden until the one-time historical cleanup. No automatic note version capture.
- Keep source files until import is confirmed online. No automatic recovery of accidental deletes.

TVmaze (CC BY-SA) and TMDB supply catalogue metadata.

## Owner library session clearing
Default idle timeout: 5 minutes. Settings > Automatic memory clearing offers 1, 5, 10, 15, 30 minutes or never. Only the non-sensitive timeout choice is retained in the URL. The Clear session header button, or an idle timeout, aborts session requests and replaces the page with an empty session screen. Resume requests fresh metadata. Unsaved drafts are discarded without a popup. Timers may be throttled by the browser while hidden; expiry is checked on return. Browser/OS memory traces, clipboard and downloaded files are outside this control. Existing public rules still apply; no backend migration or security-rule deployment is performed.

## Owner library interface
Within the original owner library, application-generated confirmation dialogs, native alerts/prompts and floating toast notifications are disabled. Explicit deletion, viewing-history clearing and cleanup actions proceed immediately. Unsaved bulk imports are discarded on close. Save conflicts remain in the editor with inline Save as new note and Discard draft actions. Operation results appear as plain inline status text. User-opened editors, navigation, the browser's file picker, clipboard/download permissions and explicitly requested Google authentication remain available; browser/provider-controlled prompts cannot be suppressed by this app.
