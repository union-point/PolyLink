# PolyLink interface conventions

PolyLink is a university networking application for graduates and lecturers. Preserve its existing blue navigation, neutral card surfaces, typography, layouts and light/dark/automatic themes. Localization extends that interface without redesigning it.

## Runtime owners

The existing CSS custom properties in `css/style.css` own member-interface colors and themes; `css/auth.css` owns the authentication presentation. Feature styles extend those owners. Do not copy a new set of theme values for language controls. `css/language.css` adds compact controls using the existing theme properties and preserves responsive messenger navigation.

Shared feedback, session guards and theme handling live in `js/shared/ui.js`. Authored selects use `js/shared/select.js`, month/year input uses `js/profile/month-year-picker.js`, and rich-text editing uses `js/forum/editor.js`. Preserve their keyboard, focus, pending and recovery behavior when changing labels.

## Languages and content

The default interface is Armenian, with English available throughout application and authentication/enrollment pages. Use `js/i18n/runtime.js` and the mirrored feature catalogs for all interface copy and accessibility names. `js/i18n/preferences.js` owns language controls and account/browser precedence. Keep both selectors and Settings consistent. Both languages read left to right.

Translate only explicit interface bindings. Preserve user content and academic reference names; keep controls wide enough for either language and allow descriptive text to wrap. A language change updates labels and formatting in place while retaining drafts, editor selection, open dialogs, focus, filters, pagination and scroll position. Dates preserve existing timezone semantics; partial dates remain calendar periods.

Use native semantic buttons, links and labeled controls, with visible keyboard focus. Language selectors display the autonyms **Հայերեն** and **English**. Errors, loading, empty states and confirmations use the shared localized owners. Confirmations inside native dialogs stay in that dialog's interactive layer, and Escape dismisses only the confirmation.

Product behavior is maintained in [frontend context](docs/frontend_context.md), [settings decisions](docs/settings_decisions.md) and feature contracts linked from [the documentation index](docs/README.md). Translation authoring and verification are documented in [localization](docs/localization.md).
