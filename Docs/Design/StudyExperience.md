# Study Experience

Status: Implemented

This contract describes the intended local study experience. Current implementation status and
question catalog ownership are summarized in [Current Application](../Systems/CurrentApp.md).

## Purpose and home menu

Daily Tech Questions is a self-guided study tool for Node, NestJS, Python, TypeScript, JavaScript, React,
Computer Science, AI Tools, System Design, Backend, and JavaScript code-output questions. Learners can practice individually or discuss prompts with another person.
Five-choice questions have one correct answer and four plausible alternatives. Open-ended questions keep their explanations and remain available for discussion.

The home menu shows a **Daily Challenge** card with today's progress and the total streak. It also
offers **Start Random Quiz**, **View Questions**, **Continue**, and **History**. Continue remains
disabled until history hydration completes and opens the newest-created quiz record. History is
always available and lists saved records.

The menu also offers a light/dark appearance toggle that switches to the other appearance. Use a
Material Icon to identify the mode action and expose its target appearance in the accessible
label.

## Daily challenge and streak

The overview opens from the home card and shows today's status, the total streak, and a monthly
calendar. The first finished challenge starts the streak at one. Each later finished local date adds
one. A missed date after the first completion freezes the streak automatically and does not reduce
the total. The calendar marks completed dates and frozen dates, with earlier dates neutral.

The settings gear opens **Daily Settings**. All question categories start selected, and the daily
count defaults to five. Choose at least one category and a whole number from one through the
number of five-choice questions in the selected categories. An empty eligible pool prompts the learner to change categories. Saved settings apply to the next challenge started.

Each challenge samples distinct eligible questions. Progress counts correct answers. A miss moves the question to the end of the pending queue. **Finish** awards the streak day after every question has a correct submission. Leaving the challenge
pauses it, and the same set resumes during that date even if settings change. At local midnight,
unfinished progress expires and a new challenge becomes available. Only the daily challenge awards
a streak day.

### Question selection

A new challenge draws one question at a time in proportion to its weight and removes it from the pool.
Daily Challenge, Random Quiz and Browse count every submitted answer, including retries. Viewing or
revealing an answer does not count. Random Quiz still shuffles uniformly.

| Most recent practice history | Weight |
| --- | ---: |
| No recorded attempts | 100 |
| Miss on the most recent practice date | 125 |
| Misses on the last two or more practice dates | 150 |
| One successful practice date since the last miss or first attempt | 40 |
| Two consecutive successful practice dates | 25 |
| Three or four | 15 |
| Five or more | 5 |

A miss resets mastery. Any miss on a local date overrides successes that day, even across modes.
A correct first attempt on a later date starts a new run, including in a resumed quiz.
Days without attempts do not change the run.

After success, multiply the weight by 10% today and tomorrow, 25% after two days, 50% after three,
75% after four to six, and 100% from day seven. Misses bypass this cooldown. Every eligible question
keeps a chance to appear. When the count covers the whole pool, all appear.

### Reminders

The optional native **10 p.m. study reminder** starts off and requests device notification
permission when turned on. It can remind the learner even on a day when they have yet to start.
Finishing cancels the reminder for that date, and tapping a reminder opens today's overview. The
app keeps a rolling queue of up to 30 local reminders. They can arrive offline, and reopening the
app refreshes the window and adjusts it to the current time zone. On Android, **Allow on-time
reminders** opens the system's alarm settings when precise timing is unavailable. Reminders stay
enabled with approximate timing if the user leaves that access off. Android may still defer
delivery under battery restrictions. Android keeps the reminder preference if notification
permission is denied, and schedules reminders when the learner returns after enabling notifications
in device settings. The web app supports the challenge and calendar.

## Random quiz

Quiz setup derives its categories from the distinct `category` values in `src/data/db.json` and
selects all of them by default. `NestJS` is displayed as “NestJS”, `ComputerScience` is displayed
as “Computer Science”, `AI` as “AI Tools”, `SystemDesign` as “System Design”, and `JavascriptCode`
as “JavaScript Code”; source values remain unchanged.

A bulk selection action selects all categories when none are selected, selects the remaining
categories for a partial selection, and clears all when every category is selected. At least one
category must be selected to start.

The Question status dropdown defaults to **All** and offers **Only checked** and **Only unchecked**.
The Max questions field defaults to the number of questions available across selected categories
and the selected status. Its integer value is clamped to the range from 1 through that maximum;
category or status changes recalculate the maximum and clamp the edited value. If no questions match,
show an empty-pool message and disable quiz start.

Starting a quiz takes the requested number of questions from the selected-category pool after
applying the question status filter and shuffling. No question appears more than once, and the source
catalog is never mutated.

The shared question view displays the question first. For `JavascriptCode`, it displays the fixed
prompt “What this code do?” and the raw `question` value in a syntax-colored JavaScript code block.
Computer Science complexity questions show a written time or auxiliary space prompt above a
JavaScript code block, with five Big O choices. The block follows the selected light or dark
appearance and wraps long lines to the available width. **See answer** and **See full answer**
independently reveal the quick answer or the full explanation and reference links at any point.

Eligible questions show five shuffled choices. Select one, then tap **Proceed** to submit. A correct submission locks and highlights the choice in green with a checkmark. A miss displays **Incorrect** and moves the question to the back of the queue. The feedback stays until **Continue** or **Finish**. Each new attempt shuffles the choices. Open-ended cards allow **Continue** immediately. **Finish** becomes available as soon as every eligible question has been answered correctly, including sessions consisting entirely of optional cards.

The quiz counter shows correct answers out of the eligible total. Previous-question navigation allows review without changing the active attempt. Returning to the menu saves the session.

A copy icon beside the prompt copies the raw snippet on code questions and the prompt on text-only
questions. It follows the selected theme and reports clipboard failures with an error icon.

In quiz mode, a check toggle appears to the right of the question counter. It displays separate
checked and unchecked icons, and its status persists across question navigation, quiz resume, and
future quizzes. Check status is keyed by the question category and prompt and is available to the
quiz setup status filter; browse mode does not show the toggle.

After the learner selects Finish, show a completion state with a return-to-menu action and mark the history
record completed while preserving it and its latest question position.

## Completion summary

After **Finish**, Random Quiz and Daily Challenge show solved questions out of the scored total,
questions answered correctly on the first try in green, and every incorrect submission in red.
Repeated misses on one question count as separate errors. Open-ended cards are excluded and
an entirely open-ended quiz skips the summary. Older sessions with misses and no record of which
questions were missed show a dash for first-try credit.

Completed quiz rows show these results directly in History. The Daily Challenge overview shows
today’s saved results until the local date changes, even after an app restart. Completions saved
without scoring data keep their completion status alone.

## Browse questions

View Questions starts with all catalog categories included. Learners can include multiple categories
and search with a case-insensitive, accent-insensitive substring query over the stored question,
quick answer, and JavaScript snippet. The category selection and text query combine. An empty
query shows all questions in the selected categories.

Selecting a result opens the shared question view. Eligible questions offer standalone practice,
including **Try again** after a miss. Browse submissions influence future daily selection without advancing quiz or daily progress.
Code rows show the prompt and a one-line code preview. Browse detail
routes use the question's source catalog index. In this mode, the navigation action is **Return to
list** instead of quiz controls. Returning to the list preserves its category and search filters.
Browser history and mobile system back return to the list; a right swipe also returns from detail to
the list.

## Continue and history

Persist every quiz record on the device in AsyncStorage with its creation time, selected categories,
exact ordered question data, pending queue, submitted feedback and option order, current position, and optional completion time. Continue always opens
the newest-created record. Starting a quiz appends a record, navigation updates that record's
practice progress, and completion marks it without deleting it. A valid snapshot saved by older versions is
migrated into history. Checked-question status is persisted separately in AsyncStorage. Answer-reveal
state is not stored and starts collapsed after a question change or resume.

The History page lists records newest first. Each row shows its creation time and correct count out of the eligible total or its completed status. Expanding a row shows every selected category as a badge. Opening a row
loads that record at its saved question; it does not change which record Continue opens.
