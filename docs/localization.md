# Interface localization

The application and authentication/enrollment pages support Armenian (`hy`) and English (`en`). Armenian is the first-visit default; no browser-language detection changes it. Anonymous visitors keep their browser choice. Admitted sessions load the account preference, which overrides the browser choice. Signed-in switches save through `PATCH /settings` before applying; a failed save retains the previous language. Browser caches are scoped by account and storage events synchronize open tabs. Storage denial still permits in-memory switching.

Registration passes its selected language to `POST /auth/register`; omission defaults to Armenian. V23 converts existing Russian account preferences to Armenian, and the mock store normalizes old Russian preferences without resetting its dataset. Russian reference rows remain for compatibility. Apply migrations through the existing explicit workflow; startup never migrates.

Help, Terms, Privacy, system emails and developer tools remain in their existing language. User messages, posts, replies, names, biographies, group names and uploaded filenames are never translated. Official academic names and unknown/custom reference choices retain their stored labels. Built-in categories, post types and roles use stable codes for localized display; stored IDs and codes do not change.

## Authoring interface text

Add the same semantic key to the matching feature files under `js/i18n/catalogs/hy/` and `js/i18n/catalogs/en/`. Use complete sentences and named parameters, for example `{count}` or `{title}`. Count-dependent messages use `one` and `other` entries; both languages must have matching parameters and forms. The runtime falls back to Armenian, but automated parity checks reject incomplete English catalogs.

- Static text: add `data-i18n="feature.key"` to a dedicated text element. Wrap only the text in a span when its parent also contains icons, inputs or other children.
- Attributes: use `data-i18n-placeholder`, `data-i18n-title`, `data-i18n-aria-label`, `data-i18n-alt`, or the corresponding `bindAttribute` helper. Contenteditable placeholders use `data-i18n-data-placeholder`.
- Dynamic text: use `bindText(element, key, params)` or `htmlText(key, params)` in an escaped HTML template. These bindings update the existing node in place.
- Feedback: pass `{ messageKey, messageParams }` to shared `notify`, `stateMessage` and `confirmAction`. Use `bindMessage(element, '')` to clear bound feedback; assigning an empty string alone leaves its old marker behind.
- Dates/counts: use `bindFormat`/`htmlFormat` for date, time, month, relative time or number displays. Preserve month-only values as calendar periods, and never parse a formatted date to extract a time. Browsers lacking Armenian ICU data use catalog-based fallbacks.
- Validation: `DataError` accepts catalog keys as its message/field errors, or attach `messageKey`, `messageParams` and `fieldErrorKeys`. HTTP normalization preserves that optional metadata. Unknown server prose is replaced with a localized code-based fallback.

Only authored bindings are observed. Never derive keys from user content, mark a container that mixes editable/user content with interface text, or rerender a page/editor to change its language. User-content containers can be marked `data-i18n-content`; editor content and descendants are opaque while the editor's own accessibility attributes can still update.

Existing shared owners remain `shared/ui.js` for feedback/session/theme, `shared/select.js` for authored selects, `profile/month-year-picker.js` for calendar periods and `forum/editor.js` for rich-text editing. Extend these rather than adding page-local equivalents. Language changes must not submit forms, trigger validation, refetch content, discard drafts, or reset focus, pagination, filters and scroll position.

## Verification

Run `npm test --prefix tools/contracts` for catalog parity, interpolation/plurals, fallback, storage denial, account precedence, failed saves, stale-account responses and registration propagation. With the static server running, run:

```sh
M1_FRONTEND=http://localhost:8001 node tools/m1/i18n-ui.mjs
```

The browser suite covers all 17 included pages, retained drafts, mobile/tablet header clearance and wrapping, cross-tab updates, legacy mock conversion, registration inheritance, preference races/failures, nested confirmations, excluded pages and blocked storage. Existing focused browser suites exercise messaging, forum, posts, profiles, calendars, authored selects and notification delivery/layout. `bash tools/local/test.sh --full` includes localization acceptance and uses disposable SQL/OpenBao/mail infrastructure for migration, registration and existing regressions.

## Verification record — 10 November 2026

- All 79 contract/client tests, 23 backend unit tests and 83 SQL integration tests pass, including registration-language validation/inheritance and V23 upgrades preserving content and existing English preferences.
- All 17 included pages pass bilingual browser checks, including mobile/tablet header clearance, retained drafts, cross-tab synchronization, storage denial, failed-save state/layout, legacy mock conversion, nested confirmations and excluded-page language behavior.
- Existing M1–M6 browser phases pass, including real sessions, password changes with English preference restoration, recovery, encrypted messaging and group lifecycle. Live/mock forum, enrollment and posts acceptance also pass, including delayed SMTP delivery. Backend results came from the full disposable suite; browser phases continued with `--browser-only` and focused feature runs after updating stale test assumptions. No working database migration was run.
- Separate review found and verified fixes for stale locale reads, nested-dialog Escape and excluded-page tab updates. A different reviewer detected a deliberately incorrect sign-in heading key in `/tmp/polylink-i18n-review-proof/login.html`. That calibration proves static label checking only; runtime behavior is covered by browser tests. Native screen-reader/OS-notification presentation, macOS and non-Chromium browser rendering were not independently audited.
- The optional whole-project premium static audit remains non-green: 86 baseline findings versus 88 current findings. The comparison retains 85 pre-existing convention findings, removes the missing `novalidate` finding on topic creation, and adds three template-heuristic flags for certificate/comment buttons whose handlers remain attached separately. These are not a clean accessibility certification; focused runtime checks above are the evidence for this change.
