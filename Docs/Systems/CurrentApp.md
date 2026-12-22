# Current Application

This document describes the current app shell and data ownership. Study behavior is specified in
[Study Experience](../Design/StudyExperience.md).

## App shell and routes

The project uses Expo SDK 58, React Native, TypeScript, and Expo Router. The root layout in
[`src/app/_layout.tsx`](../../src/app/_layout.tsx) imports the global stylesheet and wraps the route
stack with the Expo Router theme provider, gluestack provider, safe-area provider, quiz-session
provider, question-check provider, and daily study provider. It retains the configured animated
splash overlay.

[`StartupUpdatePrompt`](../../src/features/updates/startup-update-prompt.tsx) checks for updates once
when a release build starts on Android. It compares the installed native version with the public
GitHub [latest release](https://github.com/joaopedromago/DailyTechQuestions/releases/latest) and
offers its downloadable APK when the stable version is newer. The check runs in the background and
times out after eight seconds. **Download update** hands the APK link to Android so the learner can
complete installation. **Later** or Android Back dismisses the prompt for the current launch.

[`app.json`](../../app.json) sets the Daily Tech Questions display name and the
`dailytechquestions://` link scheme. The native application IDs preserve access to installed-app
data and updates. The Expo slug identifies the linked build project. The web document title is set
in [`src/app/+html.tsx`](../../src/app/+html.tsx).

The Prompt Card with `<?>` is the iOS app icon, Android launcher icon, and browser favicon.
Android adaptive icons have a lavender background, a separate foreground, and a monochrome layer
for themed launchers. The native splash and animated overlay share the Prompt Card artwork.

[`src/app/index.tsx`](../../src/app/index.tsx) displays the Daily Tech Questions heading, the Daily
Challenge card, and the study menu actions Start Random Quiz, View Questions, Continue, and History.
Continue becomes enabled
after history hydration when a quiz
record exists and opens the newest-created record by ID so another tab cannot switch the active quiz. The menu also toggles between light and dark
appearance and uses a Material Icon to identify the target mode. Native platforms use the React
Native appearance setting; web records the current selection on the document root so it remains
consistent when navigating between routes.

`/questions` lists catalog questions with category filters and normalized search, owned by
[`question-browsing-screen.tsx`](../../src/features/questions/question-browsing-screen.tsx) and
[`question-utils.ts`](../../src/features/questions/question-utils.ts). Selecting a result pushes
`/questions/[questionIndex]`, which uses
[`question-detail-view.tsx`](../../src/features/questions/question-detail-view.tsx) and preserves
list state underneath. `/quiz/setup` selects categories, a question check-status filter, and a
question count, then creates a shuffled sample. `/quiz/history` lists saved records and category
badges. `/quiz/play` loads the newest-created record for Continue or a selected record by ID for
History. Its question counter shares a row with a persisted checked/unchecked toggle.
[`quiz-session.tsx`](../../src/features/quiz/quiz-session.tsx) owns app-wide history state, while
[`session-storage.ts`](../../src/features/quiz/session-storage.ts) persists all records in AsyncStorage.
New quizzes append records, navigation updates each record's position, and completion marks rather
than clears the record. [`question-checks.tsx`](../../src/features/questions/question-checks.tsx)
owns the checked-question set, and
[`question-check-storage.ts`](../../src/features/questions/question-check-storage.ts) persists it
separately in AsyncStorage.

`/daily` displays today's challenge, an opt-in native reminder toggle, and the streak calendar.
`/daily/play` reuses the shared question view with the five-choice retry queue.
`/daily/settings` edits the category selection and question count for new challenges.
[`daily-study.tsx`](../../src/features/daily/daily-study.tsx) owns local date refresh and durable
progress updates. [`daily-storage.ts`](../../src/features/daily/daily-storage.ts) stores the
active question snapshot and practice progress, completed local dates, challenge settings, and reminder preference
separately from quiz history. Version 1 records load with all categories and a daily count of five.
[`daily-reminders.native.ts`](../../src/features/daily/daily-reminders.native.ts)
reconciles date-based notification requests with the device's pending queue using stable
identifiers and handles reminder taps locally. On Android it records whether each future alarm was
scheduled with exact-alarm access so changes to that access rebuild the queue at the right precision.
The provider saves an Android opt-in even when notification permission is denied and checks access
again when the app returns to the foreground. Reconciliation creates a missing Android study
channel before scheduling and honors app and channel notification settings.
It restores future Android alarms when the app starts. In the last minute, a replacement uses a
short relative trigger so the native scheduling call can finish even if it crosses 10 p.m. Timing
changes leave a matching queued reminder in place in its final five seconds or once it is delayed
past 10 p.m. Future reminders use the current alarm access.

Gluestack-generated components and provider configuration live in `src/components/ui/`. Shared
application controls live in `src/components/shared/`; the button, input, checkbox, and dropdown
controls are used by the study screens. The shared dropdown wraps Expo UI's Picker in a Host sized
to its vertical content for native layout. Screens use component primitives with NativeWind
`className` utility classes, without styled components. The root Gluestack provider supplies the
selected semantic palette as NativeWind variables on native platforms; route roots also set native
flex sizing so pushed screens fill the stack. Input placeholder text uses the muted foreground
palette. Material Icons come from `@react-native-vector-icons/material-icons`. NativeWind v5 is
configured through
`metro.config.js`, `postcss.config.mjs`, and `src/global.css`; semantic tokens map the system light
and dark palettes. The package is a NativeWind v5 release candidate and is being used with Expo
SDK 58 / React Native 0.88, beyond the SDK 57 / React Native 0.86.3 target listed in its installation
guide. JavaScript bundles export for Android, iOS, and web; the shell has been smoke-tested on web
and an iOS simulator in light and dark appearance. The Android native debug build compiles, but its
runtime screen check remains pending because no Android emulator or device is configured.

## Question catalog

[`src/data/db.json`](../../src/data/db.json) is a static JSON array of question records. Each record
has these fields:

- `question`: the prompt shown to the learner, or the raw JavaScript snippet for `JavascriptCode`.
- `shortAnswer`: the quick answer.
- `longAnswer`: the full answer.
- `category`: the source category value.
- `referenceUrls`: external reference links.
- Optional `javascriptSnippet` stores raw JavaScript shown beneath a written prompt.
- Optional `multipleChoice` contains a correct answer and four distinct distractors.

The current category values are `Node`, `NestJS`, `Python`, `Typescript`, `Javascript`, `React`,
`ComputerScience`, `AI`, `SystemDesign`, `Backend`, and `JavascriptCode`.
[`src/data/questions.ts`](../../src/data/questions.ts)
types the records and supplies display labels such as “Computer Science”, “AI Tools”, “System
Design”, and “JavaScript Code” without changing catalog values.

For `JavascriptCode`, `question` stores a raw JavaScript snippet, including line breaks. The shared
question detail view displays “What this code do?” above a syntax-colored JavaScript block that
follows the selected light or dark appearance and wraps long lines to the available width. Browse
rows retain their one-line plain-text preview. These records have no reference URLs; their answers
describe the Node.js output and why it occurs.
Computer Science complexity questions use a written prompt and an explicit `javascriptSnippet`.
The shared view uses the same code block and copy action for both code formats. The copy icon
copies the raw snippet whenever one is present and the stored prompt on text-only questions.
It follows the selected page theme and switches to an error icon if clipboard writing fails.

## Current feature boundary

The catalog is local and read-only. Browse filters and answer-disclosure state are screen-local. Quiz
history and checked-question status persist separately on the device; check keys combine the question
category and prompt. Quiz setup can include all questions, only checked questions, or only unchecked
questions after applying category selection. Answer disclosure resets on each question change or
resume. The shared practice reducer owns the pending question indices, active feedback, and attempt number. Quiz history v3 and daily storage v4 persist this state. Legacy unfinished quizzes match their snapshots to the catalog by category and prompt. Older daily challenges retain eligible questions and fill vacancies from eligible categories where possible. Previously reviewed positions grant no correctness credit. Completed dates and quiz timestamps survive migration. Malformed stored records are discarded,
and Continue is unavailable when history is empty.

[Practice](../../src/features/questions/practice.ts) tracks distinct missed indices in the saved
queue state and derives errors from attempts and queue length. Both play screens use the shared
[completion summary](../../src/features/questions/practice-summary.tsx). Quiz History derives
results from each completed practice record. Daily Finish saves the latest dated summary alongside
the streak before clearing the session. Daily play and overview only display a matching local date.
Older saves and invalid summaries leave the streak intact.

## Answer history and daily selection

Each mode stores lifetime correct and incorrect totals by category and raw question text. Editing
either starts a new history for that item. Quiz and daily records include these counts alongside
progress. Browse uses a separate version 1 record. Older records start with empty counts.
[Study writes](../../src/features/questions/study-writes.ts) queues quiz and Browse saves per mode,
uses Web Locks when available, and retries failed writes on the next flush.

[Answer statistics](../../src/features/questions/answer-stats.ts) combines the latest five distinct
local practice dates per question across modes, retaining any miss on a date. This covers the
highest mastery tier. [Daily selection](../../src/features/daily/daily-selection.ts) applies
the [selection rules](../Design/StudyExperience.md#question-selection) after pending writes settle. If another mode cannot save, the draw uses the last saved history. A failed read skips that mode for this draw.
Active daily snapshots keep their original selection.
