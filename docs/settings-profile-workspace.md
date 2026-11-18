# Settings and profile workspace

Settings (`/settings`) and Profile (`/profile`) now share `frontend/src/components/SettingsWorkspace`: a page heading, left section navigation, content cards, vertical forms, save/cancel footer and theme-token-based styling. Navigation becomes horizontal on small screens. Stable `?tab=` keys support direct links, including `/profile?tab=security`.

Settings sections cover company/language, branding, client configuration and the existing backup/schedule manager. Profile separates personal information from password/current-session actions. Profile editing submits only the name, surname, email and optional photo accepted by the existing API; username and role remain administrative fields. Existing API authorization is preserved.

Draft state controls the save/reset controls, prompts before changing workspace sections, and warns on browser reload/close. It is not a global router navigation blocker. Backup schedule drafts participate in the same workspace state when embedded. Cancel restores the latest loaded settings. Failed saves keep the editor and draft visible. Password confirmation is validated locally and the dialog closes only after success.

Image selection uses one queued file with client-side type/size checks (profile PNG/JPEG up to 2 MB; company logo PNG/JPEG/SVG up to 5 MB). Upload occurs on save. These checks complement the existing upload endpoint and are not a substitute for server validation. Client/device password fields are masked and their values are not trimmed when saving.

The header account menu now shares the same styling, supports keyboard focus and links to profile/security/application settings. Avatars use image-load fallback directly and react to updated profile state.

The profile Redux thunk now returns its request outcome, merges returned fields into the current session, and retains the existing full auth-cache structure. Settings update/upload thunks return success after refreshed settings load and clear loading on unexpected errors. The settings bulk controller accepts modern MongoDB `matchedCount`, including unchanged-value saves, and reports zero matches as failure. Endpoint paths and setting keys remain unchanged.

Validation: six focused frontend action tests in `profileActions.test.mjs`, a backend settings-save test, scoped ESLint and the frontend production build. Backend manifest tests remain the regression check. These checks do not perform live browser or deployment-database validation.
