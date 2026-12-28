# ReleaseReady

**Make UAT feedback easy to give and easy to act on, with a human approving every decision.**

ReleaseReady follows a bug all the way through user acceptance testing (UAT): from the test script, to a tester's comment, to duplicate checks, to a clear ticket, to the fix, and back to the tester with a message saying what happened.

---

## What it does

**Many test cycles.** The app opens on *Hi UAT manager*, with three tabs: **Test Cycles In Progress**, **Completed Test Cycles** and **Add a new test cycle**. Open any test cycle to work on it, and use *← All test cycles* to switch. **End test cycle** moves it to Completed, where it can be viewed (read only) or reopened. In the Tester interface, a tester picks their name from everyone in every test cycle, then sees *Hi tester (name)* with their **Test Cycles In Progress** and **Completed Test Cycles**.

Inside a test cycle, the tester's **Inbox** drop-down lists only the comments the UAT manager has written about, each with its chat. **My updates** is a button on the "Logged in as" line, so both roles can read notifications from every test cycle wherever they are. The UAT manager has a **Chats** drop-down at the top of every section of a test cycle: every chat in that test cycle, newest first, with the ones waiting for a reply marked. Merged comments share one **group chat** with the UAT manager and every tester who reported the problem.

**My updates is on the first screen**, for the UAT manager and for each tester: notifications from every test cycle, with one drop-down per test cycle. Clicking one opens that test cycle at the comment or chat it is about.

**Log in.** Everyone logs in with an email and password (Supabase Auth). Roles belong to each test cycle: whoever adds a test cycle is its UAT manager, and invites the other people from **People** inside it, each as a UAT manager or as one of the cycle's testers. An invited person gets an email with a link to choose a password; if they already have an account, the test cycle simply appears when they next log in. **Forgot your password?** sends a reset link. The server checks who you are on every request, and a tester can only add or change their own results, comments, chat messages and notifications, whatever the browser sends.

**Try the demo.** The login screen has a *Try the demo* button: no account or email needed. Each visitor gets their own private copy of three sample test cycles, so one judge's clicks never land in another judge's data. A demo visitor is UAT manager of their copy and can switch to the Tester interface to see it as any tester. Demo copies are deleted after 7 days, and **Reset demo** gives a fresh copy at once.

**One home for everyone.** After logging in you see *Hi* and your email, with every test cycle you are in and your role in each, for example *(Manager)* or *(Tester)*. The same email can manage one test cycle and test in another, but never both in the same one, so nobody approves their own reports. **My updates** groups notifications by test cycle, also with your role. Opening a test cycle shows the interface for your role there.

**Company emails only.** Set `ALLOWED_DOMAINS` (for example `pfizer.com`) and only those email addresses can sign up and add test cycles. People from other emails can still be invited as testers or managers of a test cycle, but cannot add their own.

ReleaseReady has two interfaces. In the demo, and with login off, you switch between them at the top of the page.

### Tester interface
- **Log in** with the email you were invited with. You see the test cycles you are a tester in, under your tester name. (With login off, you pick your name instead.)
- **My test script:** only your steps, one at a time, with a progress stepper.
- **Pass or Fail** for every step. A Pass needs no comment: just click Save result. A Fail needs a short reason in your own words. The step, screen, browser and system are filled in automatically.
- **AI comment check (guided tester app), on one button:** clicking Save runs the check. A helpful comment saves at once. If something is missing, the AI asks one kind question. **It never writes or changes your words.**
- **Catches mix-ups:** a Fail whose comment says it worked asks "Did you mean Pass?"; a bug comment on a passed step offers to change the step to Fail.
- **Save anyway:** not sure what to add? After the AI's question, the main button becomes *Save anyway*. The comment is marked *Needs more detail*, and the manager sees the flag with the question box already open.
- **Attach a screenshot** to any step. The UAT manager sees it with the comment in Bugs and comments and Unique problems, and can click it to see it full size.
- **Photos in chats:** both sides can send a photo in any chat.
- **Edit your own comments** at any time, to fix them or add detail. The edit goes through the same AI check, and the UAT manager is told and sees an *Edited* tag.
- **Extra comments** on any step, marked *bug feedback* or *non-bug feedback* (ideas and suggestions).
- **One chat per comment, in a side panel:** the tester can open it from their test script or My updates, and the manager sees the same chat in Bugs and comments and in Unique problems. When comments are merged into one problem, their chats join, so the manager and every tester who reported it talk in one place. The comment and its step are pinned at the top of the chat.
- **My updates:** questions from the manager (you can reply), decisions about your feedback, thank-you messages, and the chat about each of your comments. Every comment shows its status: Received → Checked → Ticket or idea → Fixed.

### UAT manager interface
| Section | What you do there |
|---|---|
| **My updates** | Notifications: new feedback, answers to your questions, testers who finished. |
| **1 · Test script** | Add scenarios and steps, add testers, assign testers to steps. |
| **2 · Testing progress** | Each tester's progress, results, comments and screenshots. Ask a question under any comment. **End test cycle** sends every tester one thank-you summary. |
| **3 · Bugs and comments** | Every comment waits here until you decide. Big tabs at the top filter by status (All comments, Need your decision, Resolved), and small chips under them filter by kind (possible duplicates, already known, good ideas, unique), and each scenario can be shown or hidden. The **duplicate finder** groups comments about the same bug (with a score and reasons). The **already-known check** compares comments with tickets already made in this test cycle. **Good ideas** are flagged. Merging makes one **merged comment** that you then approve; unticked comments become separate comments. You decide each one: Merge / Don't merge, Link / New problem, Approve / Don't approve, Add to Good ideas / Not for now / It's a bug. Approving a comment marked *Needs more detail* asks you to confirm, or to ask the tester first. The tester gets a kind message either way. |
| **4 · Unique problems** | Approved problems and good ideas. The **chat** of each problem is the same chat as its comments' chats, so nothing asked earlier is lost. **Make a ticket** asks the AI **ticket drafter** to write the ticket from every linked comment, the testers' answers and the chat. A **clarity check** blocks vague tickets. |
| **5 · Existing tickets** | Every ticket made in this test cycle. **Send to Jira** creates real Jira issues, with the testers' own words and screenshots, and **Update statuses from Jira** brings their status back. Change a status (In progress, Done), here or in Jira, and the testers who reported it are told. CSV export and import still work without a Jira connection. |
| **6 · Trends** | Patterns across the whole test cycle, not just counts. **What stands out** lists plain-English findings: the screen with the most reports, steps that fail for every tester, one problem reported on several steps, a tester who fails far more often than the others (check their setup), steps that got vague comments (the step may be unclear) and steps nobody has tested yet. **Where reports come from** ranks screens by bug reports, with testers affected, fail rate and open tickets. **Every step, for every tester** is a grid of pass and fail: a row of ✗ points to the app, a column of ✗ to one tester's setup. Click a cell to open that result. |

### Human control and trust
- No "approve all" and no automatic tickets: every decision is one click by a person, one at a time.
- Every suggestion shows **how sure it is** (a % and High / Medium / Low) and **why** (ticks and crosses).
- Every decision sends the tester a kind, specific message, with a 10-second **Undo** before it is sent and a polite correction if a decision changes later.

---

## Where AI is used

| Function | How it works |
|---|---|
| Guided comment check | **AI (Google Gemini).** Judges if a comment is helpful and asks one question. Never rewrites the tester's words. Ideas (non-bug feedback) are judged as ideas for the manager, not against the step's expected result, and only the step's own reason is checked against its Pass or Fail. Testers can edit or delete their own extra comments. |
| Ticket drafter | **AI (Google Gemini).** Writes one ticket from all linked comments and the problem chat, using only reported facts. Thinking is set low, so drafts come back in seconds. Idea tickets use "Current behaviour" and "Suggested change" instead of Actual and Expected. If the clarity check is not all ✓, the manager can still choose "Make a ticket anyway"; the ticket is then marked "Created with gaps". If Gemini is overloaded or takes over 22 s, it tries again with the faster Flash-Lite model before giving up. |
| Duplicate finder and already-known check | **AI (Google Gemini).** The AI compares what each comment means together with the facts (same step, same screen) and against the tickets already made, so the same bug is found even when testers describe it in different words. Every match shows the AI's confidence and a one-line reason, and the app checks the facts (same step, same screen) exactly. The AI never merges or links anything, and never changes a group the manager has already decided. **Quick rules** (same step 35 + same screen 20 + wording up to 30 + error or screenshot 15) are used only as a labelled estimate until the AI has read a new comment, and when the AI is off. |
| Already-known check | **Rules:** similar words, same area, ticket status. |
| Clarity check | **Rules that read the meaning, not the word count:** the summary says what goes wrong and where, the actual result matches what testers reported, the expected result comes from the test script. Every cross says why and what would fix it. |

The prompts are in [`server/prompts.js`](server/prompts.js). Tester text is always passed as data inside `"""` quotes, and the model is told not to follow instructions inside it.

If no AI key is set, or the AI is busy, the app uses a basic rule check instead and says so on screen.

---

## Run it on your computer

You need **[Node.js](https://nodejs.org) 18 or newer**. There are no other packages to install.

1. Download or clone this repository.
2. Copy `.env.example` to a new file called `.env`.
3. *(Optional, for AI)* Get a free Gemini API key at [Google AI Studio](https://aistudio.google.com/apikey) and paste it after `GEMINI_API_KEY=`.
4. *(Optional, for a shared database)* Create a free [Supabase](https://supabase.com) project, run [`supabase/schema.sql`](supabase/schema.sql) in its SQL editor, then paste the project URL and publishable key into `SUPABASE_URL` and `SUPABASE_KEY`.
5. Open a terminal in the project folder and run:
   ```
   npm start
   ```
6. Open **http://localhost:3000**.

The terminal tells you which database and AI are being used.

| You set | What happens |
|---|---|
| Nothing | Works fully. Data is saved in `data/local-db.json`. Basic checks instead of AI. |
| `GEMINI_API_KEY` | The comment check and ticket drafter use AI. |
| `SUPABASE_URL` + `SUPABASE_KEY` | Data is saved in Supabase, so several computers can use the same test cycle. |
| also `SUPABASE_SERVICE_ROLE_KEY` | **Login is on**: email + password, roles, invites and *Try the demo*. See [Set up login](#set-up-login). |

**First run (login off):** the app shows *Hi UAT manager*. Add a new test cycle: its name, the app being tested, the number of testers and their names. **Reset demo** deletes every test cycle. Login off is meant for trying the app on your own computer.

---

## Run it on Render

A live version runs at **https://releaseready-0yvz.onrender.com**. To host your own copy for free:

1. **Set up the database first.** On [Render](https://render.com), the computer that runs the app is reset at every deploy, so the local `data/local-db.json` file would be lost. Create a free [Supabase](https://supabase.com) project and run [`supabase/schema.sql`](supabase/schema.sql) in its SQL editor.
2. **Put the code on GitHub.** Fork this repository, or upload the files to your own repository.
3. **Create the web service.** In Render, click **New → Web Service** and connect your GitHub repository.
4. **Fill in the settings:**

   | Setting | Value |
   |---|---|
   | Language | Node |
   | Branch | `main` |
   | Build command | `npm install` (there are no packages, so this takes a second) |
   | Start command | `npm start` |
   | Instance type | Free |

5. **Add the environment variables.** Under **Environment**, add these. They take the place of the `.env` file, which never goes to GitHub.

   | Key | Value |
   |---|---|
   | `SUPABASE_URL` | Your Supabase project URL |
   | `SUPABASE_KEY` | Your Supabase publishable key |
   | `GEMINI_API_KEY` | Your Gemini key (optional: without it, the basic checks are used) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase secret key (turns login on: see below) |
   | `OWNER_EMAIL` | Your email: you become UAT manager of the test cycles made before login (optional) |
   | `JIRA_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_PROJECT` | Send tickets straight to Jira (optional: see [Connect Jira](#connect-jira)) |
   | `ALLOWED_DOMAINS` | Company email domains that may sign up and add test cycles, comma separated, e.g. `pfizer.com` (optional: empty means anyone) |

   Do not set `PORT`. Render sets it, and the app reads it.
6. Click **Create Web Service**. After a minute or two the app is live at `https://<your-service>.onrender.com`.

**Good to know**

- **Updates deploy themselves.** Every commit to `main` on GitHub makes Render build and restart the app, which takes about 2 minutes.
- **The free plan sleeps.** After 15 minutes with no visits, the first page load can take up to a minute while Render wakes the app. Open it a few minutes before a demo.
- **Logs.** Render's **Logs** tab shows which database and AI are in use, and how long each AI call took (for example `AI ticket draft (gemini-…): 6.2 s`).
- **Keys stay secret.** The keys live only in Render's environment variables. The browser never sees them.

---

## Set up login

Do these in order, so the live app keeps working at every step.

1. **Add the login tables.** In Supabase, open **SQL Editor** and run [`supabase/login-tables.sql`](supabase/login-tables.sql). It only adds two tables (`members` and `invites`); nothing changes yet.
2. **Set up Supabase Auth.** In **Authentication → Sign In / Providers**, keep **Email** on and **Confirm email** on (invites are matched by email, so the email must be proven). In **Authentication → URL Configuration**, set **Site URL** to your app's address (for example `https://releaseready-0yvz.onrender.com`) and add it under **Redirect URLs**, so the links in emails come back to the app.
3. **Add the keys on Render.** In **Project Settings → API Keys**, copy the **secret** key (`sb_secret_…`; on older projects, the `service_role` key). In Render, add it as `SUPABASE_SERVICE_ROLE_KEY`, and add `OWNER_EMAIL` with your email. Keep `SUPABASE_KEY` (the publishable key): it is used for logging in. Render restarts the app, and its log says `Login: on`.
4. **Log in.** Open the app, click **New here? Create an account** with your `OWNER_EMAIL`, confirm the email, then log in. The test cycles made before login are now yours. Try **People** in a test cycle to invite a tester.
5. *(Optional)* **Company emails only.** Add `ALLOWED_DOMAINS` in Render, for example `pfizer.com`. The app then refuses other sign-ups and only lets those accounts add test cycles. For invite-only, also turn off **Allow new users to sign up** in Supabase (**Authentication → Sign In / Providers**): invites still work.
6. **Close the database to the public key.** Only when step 4 works, run [`supabase/lock-down.sql`](supabase/lock-down.sql). From then on only the server, with the secret key, can read or write the data, so the publishable key on its own opens nothing.

**Emails.** Supabase's built-in email sender only sends a few emails an hour, and is meant for testing. For real use, add your own email provider in **Authentication → Emails → SMTP Settings** (Resend, Brevo and others have free plans). *Try the demo* sends no emails, so it always works.

---

## Connect Jira

ReleaseReady can create issues straight in Jira Cloud, read their status back, and check new tester comments against the issues already in Jira. The Jira token stays on the server: the browser never sees it.

1. **A Jira space** (Jira now calls projects *spaces*). On your Jira Cloud site (`https://yoursite.atlassian.net`; Atlassian has a free plan for up to 10 users), open the project the tickets should go to and note its **key**: the letters at the start of every issue, like **UAT** in `UAT-12`.
2. **An API token.** Log in to Atlassian as the account that will create the issues, go to **id.atlassian.com/manage-profile/security/api-tokens**, click **Create API token**, give it a name such as *ReleaseReady*, and copy it. The account needs permission to create issues and attachments in the project.
3. **Add the settings in Render** (**Environment**), then **Save Changes**:

   | Key | Value |
   |---|---|
   | `JIRA_URL` | `https://yoursite.atlassian.net` |
   | `JIRA_EMAIL` | the email of that Atlassian account |
   | `JIRA_API_TOKEN` | the token you copied (keep it secret) |
   | `JIRA_PROJECT` | the project key, e.g. `UAT` (optional: each test cycle can set its own) |

4. **Check the logs.** Render's log says `Jira: on (yoursite.atlassian.net, project UAT)`.
5. **Send tickets.** Open a test cycle → **Existing tickets** → **Send to Jira**. Check the project key and click **Send … new tickets to Jira**. Each ticket gets a link to its Jira issue, and is never sent twice. 
6. **Your Jira space is checked automatically.** When the UAT manager opens **Bugs and comments** or **Existing tickets** (at most every 3 minutes), or clicks **Check Jira now**, ReleaseReady reads the space's open issues (up to 200, newest first; tick *Include Done issues* for all of them):
   - Issues sent from ReleaseReady are recognised by their saved key and never copied.
   - Issues from an older CSV export are matched by their summary and linked to the ticket made here, with a **Not the same** button in case the match is wrong.
   - Everything else is imported (or updated) under *Imported from Jira*, so **Bugs and comments** links new tester comments to bugs the team already has, instead of making a second ticket.
   - The status of every linked ticket is read too. Changed ones are updated here, and their testers are told.
   - **Bugs and comments checks against the tickets shown in Existing tickets**: every ticket made here, plus the issues imported from the space in the project key box. Change the key to another space and the old space's issues are hidden and left out of the check (unless a comment is already linked to one); change it back and they return.
   - A ticket that was sent stays linked to its Jira issue, whatever the key says, so it is never sent twice by accident. To send it to another space, click **Unlink** next to it first. The old Jira issue stays in Jira: delete or move it there.

   ReleaseReady keeps a copy of the issues rather than asking Jira on every check, so the duplicate check stays instant, keeps working if Jira is down, and the test cycle's history stays as it was. The CSV import is still there for teams without a Jira connection.

What goes to Jira: the summary; the issue type (Bug, or Improvement / Story / Task for ideas, whichever the project has); the description with steps, expected and actual result, environment and why this priority; the testers' own words; up to 5 screenshots as attachments; the labels plus `uat` and `releaseready`; and the priority, if the project's screen has that field (otherwise it is left out). Only a UAT manager can send, and it is switched off in the demo.

---

## How it is built

No frameworks and no build step: the server is plain Node.js with no npm packages, and the page is plain HTML, CSS and JavaScript. Each file does one job.

**Server**

```
server.js                 Starts the server: reads settings, serves the page, sends /api/... requests to the routes
server/http.js            Answering requests: JSON replies, reading a body, rate limits
server/people.js          Who is asking: checks the login token, their role in each test cycle, invites, sign-up rules
server/access.js          What a tester's save may contain (only their own rows)
server/routes/login.js    Log in, sign up, password reset, Try the demo
server/routes/cycles.js   Test cycles and their data: list, open, save, notifications
server/routes/people.js   Who can open a test cycle: invites, removing people
server/routes/jira.js     Send tickets to Jira, check the Jira space, read statuses
server/routes/ai.js       Comment check, duplicate check, ticket drafts
server/db.js              The database: Supabase (REST API), or a local JSON file
server/auth.js            Supabase Auth (REST API): log in, sign up, reset password, invite, demo accounts
server/jira.js            Jira Cloud (REST API): create issues, attach screenshots, search a space, statuses
server/ai.js              Gemini (picks the newest Flash-Lite / Flash models)
server/prompts.js         The AI prompts
server/demo.js            Demo copies: make one per visitor, delete them after 7 days
server/demo-seed.json     The sample test cycles copied for each demo visitor
```

**Page** (`public/`, loaded in this order by `index.html`)

```
js/util.js            Small helpers: escaping text, dates, ids, Jira key order
js/state.js           The open test cycle's state (S) and the list of test cycles (CY)
js/save.js            Saving: state to rows, and only the rows that changed to the server
js/api.js             Every request to the server, with the login token (renewed when it expires)
js/cycles.js          Test cycles: list, open, leave, notifications, checking for changes
js/ui.js              Shared pieces: icons, toast, guides, chat threads, screenshots
js/messages.js        Notifications and messages to testers (with undo)
js/tester.js          What a tester does: results, comments, threads
js/comment-check.js   The comment check before a tester saves
js/triage.js          Bugs and comments: duplicates, known problems
js/tickets.js         Tickets: drafts, clarity check, statuses, CSV, impact numbers
js/jira.js            Jira: send, check the space, match, statuses
js/views/*.js         One file per screen: home, tester, login, people, chats, sections 1 to 6, manager layout
js/render.js          Draws the page from the state
js/actions.js         Everything a click can do (the A map, picked by data-a)
js/events.js          Clicks, typing and keys call the actions
js/main.js            Start: settings, email links, then login or the home screen
styles.css            Styles
```

The page's files are plain scripts that share one scope (no imports), so they must load in the order above; `index.html` lists them. This keeps the code simple to read and needs no build tools.

**Database and tests**

```
supabase/schema.sql                                  Database tables (for a new project)
supabase/login-tables.sql, supabase/lock-down.sql    Adding login to an existing project
tests/                                               npm test: runs the server against a fake Supabase Auth and a fake Jira
```

**Tests.** `npm test` starts the real server with a fake Supabase Auth, a fake Jira and a copy of the sample data, all on your computer, and checks login, roles, what testers may change, invites, demo copies, company-only sign-up, sending to Jira, checking the Jira space and reading statuses. No accounts or keys are needed.

- **Every request is checked.** The browser sends its login token; the server asks Supabase Auth who it belongs to (remembered for a minute), then looks up that person's role in the test cycle. Not logged in: 401. Not allowed: 403. A tester's save is filtered so only their own rows are written.

- **Keys stay on the server.** The browser never sees the Gemini key or the database key.
- **Saving:** the page keeps its state in memory and sends only what changed to the server a moment after each action. The header shows "All changes saved". Other browsers pick up changes every few seconds.

---

## Limits of this prototype
- **Email and password only.** A company version would add single sign-on (Microsoft or Google) through Supabase Auth.
- **Testers can read the whole test cycle** they are in (other testers' comments too, which the chats need), but only change their own.
- **Screenshots** are resized and stored in the database. A real version would use file storage.
- **Free Gemini limits** are small, and the free tier is sometimes overloaded (error 503). The server retries and falls back to Flash-Lite; if it still fails, use "Use basic check" / "Use a basic draft" or wait a minute. The Render logs show how long each AI call took.

---

AI: Google Gemini. Database: Supabase.
