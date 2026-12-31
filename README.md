# KAIROS

**K**eeps **A**n **I**ntelligent **R**ecord **O**f **S**elf

A personal time and expense tracker that fills in a Google Sheet for you. You tap what you are doing on a small web page, and KAIROS fills a 24-hour grid in your own spreadsheet. It also records spending (typed in, or imported from DBS bank alerts and Grab receipts in Gmail), compares the day with your timetable, and shows monthly averages and charts.

It runs on your own Google account and a static page on GitHub Pages. There is no server to run, no database, no build step and nothing to install.

<p>
  <img align="top" src="docs/page.png" width="30%" alt="The KAIROS page: the current activity with a timer and the plan line, ten activity buttons, today's actual and planned hours, and expenses">
  <img align="top" src="docs/dashboard.png" width="66%" alt="The dashboard tab: monthly average hours per activity, efficiency, spending and four charts">
</p>

The web page and the dashboard, with made-up data.

**New here? Start at [Setup](#setup).**

## Contents

- **Start:** [What it does](#what-it-does) · [How it works](#how-it-works) · [Setup](#setup)
- **Use:** [Using it](#using-it) · [Activity codes](#activity-codes) · [Bank alert emails](#bank-alert-emails) · [Timetables](#timetables) · [Dashboard](#dashboard) · [Quests and Penalties](#quests-and-penalties)
- **Look up:** [Spreadsheet reference](#spreadsheet-reference) · [Customising](#customising) · [Upkeep](#upkeep) · [Troubleshooting](#troubleshooting) · [Limits](#limits)
- **Background:** [Why "Kairos"](#why-kairos) · [Privacy and security](#privacy-and-security) · [API](#api) · [Development](#development) · [Licence](#licence)

## Why "Kairos"

- Greek has two words for time: *chronos*, clock time that passes, and *kairos*, the opportune moment, time seized and used well. This project began as a manual CHRONOS tracker; KAIROS is the step from recording time to redeeming it.
- Ephesians 5:16, "redeeming the time, because the days are evil" (KJV). The Greek is *exagorazomenoi ton kairon*, literally "buying back the kairos", which is what the tracker is for: catching wasted hours and watching spending.
- In Greek art Kairos has a forelock and a bald back of the head: the moment can be seized as it approaches, never once it has passed. The focus check catches the distraction in the moment.

## What it does

- **One-tap logging.** Tap an activity and it counts until you tap another.
- **Now at a glance.** See what you are doing and for how long, what your timetable says now and next, and switch to it in one tap.
- **Hours filled for you.** Each hour in the sheet gets the activity that took most of it.
- **Expenses with undo.** Add an amount on the page, and take it back if it was wrong.
- **Email import.** DBS alerts and Grab receipts in Gmail become expenses (optional).
- **Plan against actual.** See your timetable next to what really happened (optional).
- **Focus check.** Your camera can spot a phone while you are meant to be working.
- **Works offline.** Taps and expenses wait until you have signal.
- **Dashboard.** Monthly averages, spending and charts, all from formulas (optional).

## How it works

```mermaid
flowchart LR
  page["Web page<br>on GitHub Pages"] -->|"taps, expenses, focus check"| script["Apps Script<br>in your Google account"]
  script -->|"today's hours, plan, spending"| page
  mail["Gmail<br>bank alert emails"] -->|"every 15 minutes"| script
  timer["Hourly timer"] --> script
  script <--> sheet["Google Sheet<br>your data"]
```

- Every change of activity, whether from a tap or the focus check, is a row in the `LOG` tab.
- Each hour gets the code with the most minutes in it.
- The script refills yesterday and today every hour, so hours fill in without further taps.
- All your devices share one current activity. The last tap wins, and a page that is open on another device shows it within a minute.
- An activity runs on until the next tap. With no tap for 12 hours it stops filling hours, and they stay blank. Tapping it again renews it.
- Two forgotten taps are [put in for you](#when-you-forget-to-tap): starting School/Work and going to sleep.
- A value you type into an hour cell wins. The cell gets a `manual` note and is left alone until you clear it.

## Setup

You need a Google account, a GitHub account and a recent browser. Do the setup on a computer. Your phone comes in at the end.

### 1. Fork the repository

1. Open https://github.com/hoxuki/kairos.
2. Choose **Fork**.
3. Choose **Create fork**.

The fork is public, which free GitHub Pages needs. Nothing private ever goes into it.

It worked if you now have your own copy, for example at `https://github.com/ada/kairos`.

### 2. Create the spreadsheet

1. Create a blank spreadsheet at https://sheets.new and give it a name.
2. Choose **File > Settings**.
3. Set **Locale** to one that writes decimals with a point, such as United Kingdom or United States. The dashboard formulas need it.
4. Set **Time zone** to where you live, and save.

Leave sharing on **Restricted**. The script runs as you, so nobody else needs access.

It worked if **File > Settings** still shows your locale and time zone when you open it again.

### 3. Add the script

1. In the spreadsheet, choose **Extensions > Apps Script**.
2. Delete everything in `Code.gs`.
3. In your fork, open [`apps-script/Code.gs`](apps-script/Code.gs) and choose **Copy raw file**.
4. Paste into the Apps Script editor.
5. If you don't use DBS, follow [Without bank emails](#without-bank-emails) now, so that Google never asks for Gmail access.
6. Save, and give the project a name.
7. Open **Project Settings** (the gear on the left).
8. Set **Time zone** to the same zone as the spreadsheet. If the two differ, dates land on the wrong day.

It worked if the editor saves without an error and `setupYear` is in the function list in the toolbar.

### 4. Set a token

The token is the password between your page and your script.

1. In a password manager, generate 32 or more characters, letters and digits only.
2. In Apps Script, open **Project Settings > Script Properties**.
3. Choose **Add script property**.
4. Enter `TOKEN` as the property and your token as the value.
5. Choose **Save script properties**.

Keep the token. Each device needs it once.

It worked if `TOKEN` is listed under **Script Properties**.

### 5. Create the tabs

1. Go back to the **Editor** (`< >` on the left) and choose `setupYear` in the function list in the toolbar.
2. Choose **Run**, then **Review permissions**, then your account.
3. On "Google hasn't verified this app", choose **Advanced**, then **Go to (project name) (unsafe)**. The warning appears because this is your own private script, not a published app.
4. If there are tick boxes, tick every permission. Then continue.

The script asks for these permissions:

| Permission | Why the script needs it |
|---|---|
| Google Sheets | to read and write the tracker |
| Gmail | to find bank alerts and Grab receipts, and label the imported ones |
| Running when you are not present | the hourly fill and the email import |

It worked if the execution log says the run completed, and the spreadsheet has tabs named `TIME TRACKER` and `EXPENDATURE TRACKER` with a row for each day of the year. The spelling `EXPENDATURE` is deliberate: the script looks for exactly that name. You can delete the empty first tab.

**Warning:** only run `setupYear` again at the start of a new year. It moves your current data to archive tabs and starts empty ones.

### 6. Start the timers

1. Choose `installTriggers` in the function list.
2. Choose **Run**.

It worked if the **Triggers** page (the clock icon) lists `tick` and `importDbsEmails`. If you removed the bank import, only `tick` is listed.

### 7. Deploy the web app

1. Choose **Deploy > New deployment**.
2. Choose the gear next to **Select type**, then **Web app**.
3. Set **Execute as** to **Me**.
4. Set **Who has access** to **Anyone**.
5. Choose **Deploy**. If Google asks for permission again, allow it as in step 5.
6. Copy the web app URL. It ends in `/exec`.

"Anyone" lets your page reach the script without a Google sign-in. The script refuses every request without the token. Some work and school accounts don't offer "Anyone". Use a personal account in that case.

To check it, open `<your /exec URL>?token=<your token>` in a private window, so that the token doesn't stay in your browser history.

It worked if the reply starts with `{"ok":true`. `unauthorized` means the token doesn't match. A Google sign-in page means access isn't "Anyone".

### 8. Publish the page

1. In your fork, open **Settings > Pages**.
2. Set **Source** to **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`.
4. Choose **Save**.

Your page appears at `https://ada.github.io/kairos/web/`, with your GitHub name in place of `ada`, and your repository's name if you changed it. The `/web/` matters: the address without it shows this README.

If it is still a 404 after about ten minutes, make any small commit to `main` in your fork, for example by editing the README on GitHub. GitHub may not publish a fork until its owner has pushed something. The **Actions** tab shows the publishing run and any error. If it says that workflows are disabled, enable them there.

It worked if the page shows boxes for the URL and the token.

### 9. Connect

1. Open your page.
2. Enter the `/exec` URL.
3. Enter the token.
4. Choose **Save**. The activity buttons appear once the script has answered.
5. Tap what you are doing.
6. On your phone, open the same page.
7. Enter the same two values and choose **Save**.
8. In the phone browser, choose **Add to Home screen**. If the browser offers **Install**, choose that: the page then opens like an app, without the address bar.

If the Home screen icon asks for the two values again, enter them there too.

It worked if the top of the page shows the activity you tapped, today's row in `TIME TRACKER` has the code in the current hour, and a `LOG` tab has appeared. If the page shows an error instead, see [Troubleshooting](#troubleshooting).

### Optional extras

- [Import DBS bank alerts](#bank-alert-emails).
- [Add a timetable](#timetables).
- [Add the dashboard](#dashboard).
- [Set up daily quests and penalties](#quests-and-penalties).

## Using it

### Now

The top of the page shows your current activity, how long it has run and when it began.

- **Started earlier?** is for a tap that came late. Tap it, then **5 min**, **15 min**, **30 min** or **1 h**. Presses add up, up to 48 hours back, and nothing changes until you choose **Save start**. The hours are then refilled. **Cancel** leaves everything as it was. If you tapped something else inside the time you move back over, those minutes stay with that other activity.
- The **Plan:** line shows what your [timetable](#timetables) says now, and what comes next. **Switch** logs it. **On plan** means you are already doing it.
- While the current activity is Sleep, the page shows **I'm awake**, which logs Essentials.

After 12 hours without a tap, the page asks what you are doing now.

While the page talks to your sheet, a line moves across the top. It opens with the last figures it knew, or grey shapes if it has none yet, and fills in the new ones when they arrive. You can keep tapping meanwhile.

### Activities

Tap a button to say what you are doing now. It highlights at once and shows a spinner until the server confirms it, which takes a few seconds because Google runs the script. A correction within a minute replaces a tap that has not been sent yet. The small figure under a name is today's hours in that activity.

On a computer, hold Alt and press an activity's digit to tap it. That is for Chrome and Edge on Windows. Other browsers use other keys.

Messages about saving appear at the bottom of the screen.

To fix an older hour, or a single one, type the right code into its cell in `TIME TRACKER`. Clear the cell to hand it back to KAIROS.

### Today

Two strips show the day from midnight to midnight: **Actual** is the hours logged, and **Plan** is your timetable in half-hours. A line marks the time now. Under them are four figures:

| Figure | Meaning |
|---|---|
| Productive | logged hours in codes 1-4, out of the hours your plan gives to those codes |
| Wasted | logged hours in code 9 |
| Efficiency | logged hours in codes 1-4, divided by logged waking hours |
| Plan match | of the logged hours that have a plan, the share where the code equals either half-hour of the plan |

**Plan for today** lists the day's blocks with their start times.

The **Plan** strip, **Plan for today** and plan match appear once you choose a [timetable](#timetables).

### Expenses

Enter an amount such as `12.50`, `12,50` or `1,234.50`, add a note if you like, and choose **Add expense**. With **Auto category**, KAIROS picks the category from keywords in the note.

The page shows today's total in S$ and the last five expenses, each with **Undo** or **Restore** and a category dropdown to recategorise it. When you recategorise an expense, KAIROS remembers that merchant's category for future entries. Amounts you type into `EXPENDATURE TRACKER` yourself are kept. KAIROS adds to them.

### Focus check

Tick **Focus check (camera)** and allow the camera. About every five seconds the page looks for a phone in the picture and shows the result below it. This happens in the browser itself. No picture leaves your device, only yes or no.

While your activity is 1, 2 or 3, a visible phone counts the time as Wasted until it is gone. Two checks have to see the phone, so that usually takes about 15 seconds. It ends within half a minute after the phone is gone. Tick **Drift alerts** to get a banner and, if the browser allows it, a notification. The page must stay open, though it can be in the background. If the computer sleeps or the camera is unplugged, the check goes on once the camera is back. Tick the camera box again after reloading the page.

### Offline

With no signal, taps and expenses wait in the browser and are sent later with their original time.

- Taps older than 48 hours are dropped, and the page tells you.
- Expenses keep their date for up to 31 days. Older ones are dated the day they arrive.
- The focus check is never queued.

The page opens from the browser's own copy and fetches the newest version in the background, so an update to the page shows the second time you open it.

## Activity codes

| Code | Label | Notes |
|---|---|---|
| 0 | Sleep | |
| 1 | School/Work | lectures, labs, internship (focus) |
| 2 | Study/Learning | self-study, assignments, learning new skills (focus) |
| 3 | Projects | passion projects/building (focus) |
| 4 | Exercise | |
| 5 | Faith | Bible study, quiet time, church |
| 6 | Social | relationships, texting, calls |
| 7 | Essentials | eating, chores, hygiene, commute, admin |
| 8 | Rest | intentional leisure, holiday/travel |
| 9 | Wasted | unplanned scrolling/procrastination |

Some meanings are fixed in the code: 0 is sleep, 1 is what a timetable can start, 1-3 are focus work, 1-4 count as productive, 7 is what **I'm awake** logs, and 9 is what the focus check sets.

## Bank alert emails

This part is optional and is for DBS and POSB in Singapore. The alerts must arrive in the Gmail account that owns the script.

1. Turn on **email** alerts for cards and transfers, and set the threshold to S$0. The defaults are S$500 for cards and S$100 for transfers, so smaller payments would be missed (make sure email alerts are enabled for the specific card linked to Google Wallet / PayWave too). See [DBS notification alerts](https://www.dbs.com.sg/personal/support/bank-ibanking-notification-alerts.html).
2. For PayLah!, turn on its own switch for outgoing payments. See [PayLah! notifications](https://www.dbs.com.sg/personal/support/bank-ssb-paylah-manage-notifications.html).
3. Open a real alert and check that its sender is in `DBS_SENDERS` near the top of `Code.gs`. If it isn't, add it and save.

It worked if your next payment appears in the `EXPENSE LOG` tab at the next import, and on the page soon after.

How the import behaves:

- Every 15 minutes, new alerts become rows in `EXPENSE LOG` and are added to the day's totals.
- Money coming in is ignored.
- Imported threads get the Gmail label `kairos-logged`.
- A failed alert is retried for up to 7 days. The first import looks back 7 days.
- The category comes from past merchant history (merchant memory), then keywords, then your active timetable context (e.g. an unknown payment during a `Dinner` block), otherwise `MISCALLENEOUS` (a deliberate spelling, as with the tab name).
- Foreign currencies are converted to SGD with `GOOGLEFINANCE`, falling back to the last known rate. The original amount is kept.

### Grab receipts

Grab's e-receipts in the same Gmail account are imported too. Rides go to `TRANSPORT`, GrabFood and GrabMart to `FOOD`, and shops paid with GrabPay by keyword. If you pay Grab by card, the bank alert and the receipt count once.

### Payments that aren't spending

A top-up of your own wallet is not spending: what you buy from the wallet is counted separately. To leave such payments out, open **Project Settings > Script Properties** in Apps Script and add `SKIP_PAYEES` with the payee names exactly as they appear in `EXPENSE LOG`, separated by commas. It works from the next import on.

### What is not imported

DBS sends no alerts for recurring payments such as subscriptions and bills. Add those, and cash, on the page. Don't also type in what was imported, or it counts twice.

## Timetables

This part is optional. A timetable is any tab with `MONDAY` in cell B1.

| | A | B | C | ... | H |
|---|---|---|---|---|---|
| 1 | | MONDAY | TUESDAY | ... | SUNDAY |
| 2 | 07:00 | Gym | Breakfast | ... | Rest |
| 3 | 07:30 | Gym | Travel | ... | Rest |
| 4 | 08:00 | CS101 lec | Study | ... | Church |

- B1 to H1 are Monday to Sunday.
- Column A, from row 2, holds start times every half hour, written like `07:00` or `7:00 AM`.
- Leave no gaps in column A. Reading stops at the first cell that isn't a time.
- Put labels in the other cells. Merged cells are fine.
- Times outside the listed rows count as sleep. An empty or unknown label means nothing is planned.

A label becomes a code when it contains one of these as a whole word. So `lec` matches, but `lecture` does not. The rows are checked from top to bottom and the first match wins, so "Work lunch" counts as work.

| Code | Words |
|---|---|
| 0 Sleep | `lights out`, `sleep`, `taps` |
| 4 Exercise | `exercise`, `stretch`, `gym`, `judo`, `mma`, `run` |
| 5 Faith | `qt`, `church`, `svc` |
| 1 School/Work | `work`, `lec`, `tut`, `lab`, `sec`, `supp`, `obs` |
| 6 Social | `relationship`, `social`, `astronomy` |
| 3 Projects | `project`, `projects`, `calibur` |
| 2 Study/Learning | `study`, `read`, `review`, `revision`, `homework`, `preread`, `prereading`, `pre-reading` |
| 7 Essentials | `reveille`, `wash`, `breakfast`, `brunch`, `lunch`, `dinner`, `tea`, `travel`, `laundry`, `chores`, `grocery`, `groceries`, `errands`, `admin`, `journal`, `plan`, `planning` |
| 8 Rest | `rest`, `break`, `leisure` |

Choose the timetable on the page under **Today**. The **Plan:** line and **Plan for today** show your own words from the timetable. The words in the table above only decide the code, which sets the colour, what **Switch** logs and plan match. Changes to the tab show within about 15 minutes. You can have several timetable tabs. To bring one in from another spreadsheet, right-click its tab and choose **Copy to > Existing spreadsheet**.

It worked if your timetable is in the list and a **Plan** strip appears when you choose it.

### When you forget to tap

KAIROS puts in two taps for you, within the hour:

- **School/Work** from the time your timetable starts it, if you haven't tapped since. It lasts until your next tap.
- **Sleep** from midnight, if you didn't tap anything between midnight and 5 am. This works without a timetable too. It is left out if your timetable has something else on at midnight.

Nothing else is logged for you, so study or projects only count when you tap them.

On a day off, choose another timetable or **No timetable**. Otherwise School/Work is logged that day too.

## Dashboard

This part is optional and uses formulas only. It shows:

- average hours per day for each activity, by month, with efficiency and days logged;
- spending per category by month, with total, per day and change from the month before;
- the latest month's spending mix.

Tap at least one activity first, so that the `LOG` tab exists.

1. Add a tab named exactly `DASHBOARD`.
2. In your fork, open [`docs/dashboard.tsv`](docs/dashboard.tsv) and choose **Copy raw file**.
3. Click cell A1 and paste.
4. Set the number formats below with **Format > Number > Custom number format**.

| Range | Format |
|---|---|
| `A7:A18` and `A38:A50` | `mmm yyyy` |
| `B7:K18` | `0.0` |
| `L7:L18` and `J38:J49` | `0.0%` |
| `B50:G50` | `0%` |
| `B38:I49` | `#,##0.00` |

5. Add four charts with **Insert > Chart**, typing each range in the **Data range** box.

| Data range | Chart | Shows |
|---|---|---|
| `A6:K18` | stacked column | average hours by activity |
| `A6:A18,L6:L18` | line | efficiency |
| `A37:A49,H37:H49` | column | spending |
| `B37:G37,B50:G50` | pie, with **Switch rows/columns** ticked | latest month |

Rows 20 to 35, and from row 52 down, are free for the charts. Colours and borders are up to you: the picture at the top has some, the pasted tab has none.

It worked if `A7:A18` shows the twelve months of the year and no cell shows an error. If the pasted formulas show errors, check the **Locale** from [step 2](#2-create-the-spreadsheet).

## Quests and Penalties

1. Run `setupGoals` in the Apps Script toolbar (or `setupYear`, which calls it automatically) to create the `GOALS` tab with the default daily quests. It never overwrites an existing `GOALS` tab. To replace an existing `GOALS` tab with the latest defaults, run `resetGoals`.
2. Edit the rows in `GOALS` freely to match your targets (`TYPE`: `hours`, `max_hours`, `spend`, `count`, or `check`; `CODES`: comma-separated activity codes `0`–`9`; `DAILY` and `ANNUAL` targets). Daily `count` quests (like Water Consumption and Daily Reading) are logged straight from the **Today** tab and saved to the `HABITS` tab.

The web app shows a single **Quests** card with **Today** (daily checklist with 1-tap `Mark`/`Done` check-ins and `+1`/`−` counters) and **Year** (annual progress bars with an expected-pace marker and expandable per-quest 28-day consistency strip and 12-month consistency bars).

### Hardcore Penalty & Real-Life App Blocking

A **Penalty** activates when:
- **Wasted hours** today exceed `PENALTY_WASTE_H` (default `1`, i.e. 2+ h of code `9`), or
- **Yesterday's Daily Quest** was missed (checked once the local hour is 6 am or later).

To clear a Penalty, log **60 minutes** of focus work (codes `1`, `2`, or `3`) after it triggers (`PENALTY_RECOVERY_MIN`).

To enforce real-life consequences, add any of these optional properties under **Project Settings > Script Properties** in Apps Script:

| Property | Effect |
|---|---|
| `PENALTY_WEBHOOK` | URL `POST`ed with JSON (`event: "penalty_start"` / `"penalty_clear"`) when Penalty starts or clears |
| `PENALTY_CLEAR_WEBHOOK` | Optional separate URL `POST`ed when Recovery completes |
| `PENALTY_EMAIL` | Optional email address notified when a Penalty triggers |

**Android (MacroDroid) setup for automatic app blocking:**
1. Create a macro with trigger **Webhook (URL)** and copy its URL into `PENALTY_WEBHOOK`.
2. Add actions to launch your home screen or block/force-stop your distracting apps (and set a variable `kairos_penalty = true`).
3. Create a second macro for `PENALTY_CLEAR_WEBHOOK` that sets `kairos_penalty = false`.
4. Add an **Application Launched** trigger for distracting apps constrained by `kairos_penalty == true` → **Press Home** / show block screen.

## Spreadsheet reference

| Tab | Written by | Contents |
|---|---|---|
| `TIME TRACKER` | the script, and you | A date, B to Y hours 12am to 11pm, Z notes, AA to AB legend |
| `EXPENDATURE TRACKER` | the script, and you | A date, B to G `FOOD`, `TRANSPORT`, `EDUCATION`, `HEALTH`, `SHOPPING`, `MISCALLENEOUS`, H total (formula), I merchant notes |
| `LOG` | the script | time, effective, base, override, type, note |
| `EXPENSE LOG` | the script | id, time, amount, category, merchant, source, status (`ok`, `undone`, `failed`), original (foreign amount). L1 is a scratch cell for exchange rates |
| `GOALS` | you (created by `setupGoals` / `resetGoals`) | QUEST, TYPE (`hours`/`max_hours`/`spend`/`count`/`check`), CODES, DAILY, ANNUAL, UNIT, DONE |
| `HABITS` | the script | date, quest, value (daily counts/check-ins for `count` quests) |
| `DASHBOARD` | you (formulas) | see [Dashboard](#dashboard) |
| timetable tabs | you | see [Timetables](#timetables) |

`LOG`, `EXPENSE LOG` and `HABITS` create themselves on first use. Don't rename the tabs or move the columns unless you change the constants at the top of `Code.gs`. The dashboard formulas use the tab names too.

In `LOG`, base is what you tapped, override is 9 while the focus check sees a phone, and effective is the one that counts. The note `offline` marks a tap that arrived late, or whose start you moved back. The note `auto` marks one that KAIROS put in for you.

The script keeps its own state under **Project Settings > Script Properties**: `STATE` (current activity), `TIMETABLE` (the chosen one), `MAIL_SEEN` (recently processed email IDs), `PENALTY` (active penalty state) and `FX_...` (last known exchange rates). Leave those alone. `TOKEN`, `SKIP_PAYEES`, `PENALTY_WEBHOOK`, `PENALTY_CLEAR_WEBHOOK`, and `PENALTY_EMAIL` are yours to set.

## Customising

| To change | Edit |
|---|---|
| Activity names | `LEGEND` in `Code.gs`: exactly ten, and the order gives the code. Then edit the labels in `AA2:AB11` by hand rather than running `setupYear` |
| Colours | `COLORS` in `web/index.html` and `Code.gs`, then run `applyColours` in Apps Script (colours `TIME TRACKER` and any timetable tabs without resetting the year) |
| Expense keywords | `EXPENSE_KEYWORDS` in `Code.gs` |
| Timetable words | `PLAN_WORDS` in `Code.gs` |
| The 12-hour limit | `STALE_H` in `Code.gs`. The page also says 12 hours in one of its messages |
| The hour by which a night without a tap counts as Sleep | `NIGHT_END` in `Code.gs` |
| Tab names | `TIME_SHEET`, `EXP_SHEET`, `LOG_SHEET`, `LEDGER_SHEET`, `DASH_SHEET`, `GOALS_SHEET`, `HABITS_SHEET` in `Code.gs` |
| Penalty thresholds | `PENALTY_WASTE_H` and `PENALTY_RECOVERY_MIN` in `Code.gs` |
| Another bank | `DBS_SENDERS` and `parseDbsAlert` in `Code.gs` |
| Grab receipts | `GRAB_SENDER` and `parseGrabReceipt` in `Code.gs` |
| Another currency | SGD is assumed in `parseMoney`, in `_toSgd` and in the `S$` texts in `web/index.html` |

`parseDbsAlert` gets the email text and returns `{amount, currency, merchant}`, or `null` to skip it. As shipped, it reads the text after `Amount:` and `To:`. Without an `Amount:` line, it takes an amount from anywhere in the email.

### Without bank emails

Delete these from `Code.gs`. Don't just comment them out, because Google scans comments too when it works out permissions.

1. The whole `importDbsEmails` function.
2. The line in `setupYear` that calls it.
3. The line in `installTriggers` that creates its trigger.

### After changing the script

Do this after any change to `Code.gs` once you have deployed. The timers use the saved code straight away, but the page gets the last deployed version until you do.

1. Save.
2. Choose **Deploy > Manage deployments**.
3. Choose **Edit** (the pencil).
4. Set **Version** to **New version**.
5. Choose **Deploy**.

The URL stays the same.

## Upkeep

### New year

Run `setupYear` on 1 January, or by 2 January at the latest, because only yesterday and today are filled in afterwards. It does this:

1. Imports any pending bank emails.
2. Copies both tracker tabs, and the dashboard as plain values, to `<tab> <year>`. It never overwrites an earlier copy.
3. Ensures the `GOALS` tab exists, clears the tracker tabs, writes the new dates, clears any prior-year `PENALTY`, and re-applies colours.

### Updating

1. In your fork, choose **Sync fork > Update branch**. This updates the page.
2. If `Code.gs` changed, paste it into Apps Script again and redo your own changes.
3. Run `installTriggers`.
4. [Deploy a new version](#after-changing-the-script).

The page also works with an older script. What that script doesn't send, such as the timer, stays hidden until you deploy.

### Changing the token

Change the `TOKEN` script property, then enter the new token on each device under **Settings** at the top of the page. It works at once, with no new deployment.

### Switching it off

Archive the deployment under **Deploy > Manage deployments**, delete the triggers on the **Triggers** page, and remove the script's access at https://myaccount.google.com/permissions. The spreadsheet and everything in it stays yours.

## Privacy and security

- Your data lives in your Google Sheet. The script address and token are kept in each browser's local storage, along with unsent taps and expenses and a copy of today's summary. Nothing personal goes into the repository.
- The URL and token together are the only key. Whoever has both can log and undo entries, choose the timetable, and read today's summary (with the words in today's timetable), the last five expenses and the timetable names. They cannot read your mailbox or the rest of the sheet.
- Never commit the URL or the token.
- Keep the spreadsheet and its Drive folder **Restricted**.
- The Gmail permission that Google shows covers your whole mailbox. The script only searches for the senders in `DBS_SENDERS` and `GRAB_SENDER`, and adds one label.
- Local storage is shared by every page under the same `github.io` address, so don't host pages you don't trust there.
- Camera pictures stay in the browser. The detection library and model are downloaded from jsDelivr and Google when the check is first switched on.
- Merchant text from outside can't turn into a spreadsheet formula.

## API

Send a GET to your `/exec` URL with `token` in the query to read the current activity. Add `today=1` for today's summary. Send changes as a POST with a JSON body, as `text/plain`, containing `token`, `type` and these fields:

| `type` | Fields |
|---|---|
| `set` | `code`: whole number 0 to 9. Optional `t`: time in milliseconds, used if it is in the past 48 hours. The current activity with a `t` before its start moves the start back |
| `camera` | `phone`: `true` or `false` |
| `expense` | `amount`: above 0, a number or text such as `"USD20"` (in text, commas separate thousands), up to 1,000,000 for SGD. Optional `category`, `merchant` (80 characters), `id` (64 characters, a repeat is not counted twice), `t` (used up to 31 days back) |
| `undo`, `restore` | `id`: an expense among the last 500 |
| `recat` | `id`: an expense among the last 500, `category`: one of the six categories |
| `timetable` | `name`: a timetable tab, or empty for none |
| `goal` | `name`: a `check` or `count` quest in `GOALS`, `delta`: change (e.g. `1`/`-1`, or `0.5`/`-0.5` for decimal `count` quests; whole numbers only for `check`) |

Add `"today": true` to any of them to get today's summary in the reply.

A successful reply has `ok`, `base`, `override`, `effective`, `label`, `legend`, `since` and `stale`. `since` is when the current activity began, in milliseconds. An `expense` reply adds `expense`, and asking for today's summary adds `today`. In `today`, `plan` is 48 half-hour codes and `labels` is the timetable's own words for the same half-hours. An error looks like `{"ok":false,"error":"bad code"}`. If it also has `"retry":true`, sending the same request again may work.

```sh
curl -L "$KAIROS_URL" -H 'Content-Type: text/plain' \
  -d "{\"token\":\"$KAIROS_TOKEN\",\"type\":\"set\",\"code\":2}"
```

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `unauthorized` | the token doesn't match the `TOKEN` script property | enter it again under **Settings** |
| `no connection` or `unreadable reply from server`, although the internet works | not the `/exec` address, or access isn't "Anyone" | open the address in a private window. It should answer `{"ok":false,"error":"unauthorized"}` |
| `No tab named ...` | a tab is missing or renamed | restore the name, or change the constant in `Code.gs` |
| `date not found in expense sheet; run setupYear()` | the expense's date is not in column A of `EXPENDATURE TRACKER` | in a new year, run `setupYear`. Otherwise put the dates back and do not run it |
| hours stay blank or don't update | no tap for 12 hours, the `tick` trigger is missing, or the cell has a `manual` note | tap again, run `installTriggers`, or clear the cell |
| an expense stays `failed` in `EXPENSE LOG` | it is not counted yet: its date row is missing, or there was no exchange rate | it is retried by itself, by the import for up to 7 days and by the page until it goes through |
| hours or dates on the wrong day | the two time zones differ | make the spreadsheet and script time zones match |
| bank emails not imported | wrong sender, alert threshold too high, or alerts go to another Google account | check [Bank alert emails](#bank-alert-emails), then look in **Executions** in Apps Script |
| the focus check misses a phone | the activity isn't 1, 2 or 3, or the phone is hard to see | read the line below the camera picture. If it says `no phone`, bring the phone closer or add light |
| the focus check stays on `Looking for a phone...` for a minute or more | the browser works without the graphics chip | turn on graphics acceleration in the browser's system settings |
| page shows 404 | Pages is not published yet, or the address is wrong | see [Publish the page](#8-publish-the-page) |
| School/Work is logged on a day off | the chosen timetable has it on that day | choose another timetable, and correct the hours in `TIME TRACKER` |
| timetable missing from the list | B1 does not say `MONDAY` | fix B1 and wait 10 minutes |
| `setupYear` run by mistake | the data was moved | it is in the `<tab> <year>` copies. **File > Version history** can restore the whole spreadsheet |

## Limits

- One user.
- One code per hour. Exact times stay in `LOG`.
- Days are assumed to have 24 hours, so daylight-saving days are off by an hour.
- SGD only.
- Undo reaches the last 500 expenses.
- Other forgotten taps can't be guessed: the last activity runs on until the next tap, for up to 12 hours.
- The page can't see which apps you use, only a phone in the picture. Leaving the desk isn't noticed.
- The focus check can miss a phone that is dark, far away or mostly hidden by a hand. It can also take a similar object, such as a microphone or a game controller, for a phone.
- Google gives scheduled scripts on free accounts 90 minutes of running time a day.

## Development

```text
apps-script/Code.gs       the whole backend, pasted into Apps Script
web/index.html            the whole web page
web/sw.js                 opens the page at once, also offline, and handles notification clicks
web/manifest.webmanifest  lets the page be installed like an app
web/icon.png              the app icon
docs/                     the dashboard formulas and the pictures in this README
test/logic.test.js        tests for the pure logic
test/glue.test.js         tests for the sheet, email and request handling
test/page.test.js         tests for the pure logic in the page
```

Run the tests with Node. There is nothing to install. The first two run `Code.gs` outside Google, with small in-memory stand-ins for the Google services where needed.

```sh
node test/logic.test.js
node test/glue.test.js
node test/page.test.js
```

To try the page locally, run this and open `http://localhost:8000`:

```sh
python3 -m http.server 8000 -d web
```

Comments starting `ponytail:` mark deliberate shortcuts and when to revisit them.

## Licence

[MIT](LICENSE). You can use, change and share this code as long as you keep the copyright and licence notice. It comes with no warranty.
