# Capstone Hub

A web platform for project teams, guides and reviews (Agile Software Development Project 25MCC7P221).
**Build 4 (13 December 2026), the complete project:** one folder with the software, the Phase 1 to 4 documents and the UI/UX pack. Start with `docs/README.md`, and read `docs/FINAL-CHECKLIST.md` for what is verified, what is not, and what needs your input.

## Run it (Windows, MySQL or XAMPP)

1. Install **Node.js 22 LTS** and make sure **MySQL** is running (MySQL Server or XAMPP).
2. In the project folder, run `npm install`.
3. Run `copy .env.example .env` (Mac/Linux: `cp .env.example .env`), then open `.env` and set:
   - `DB_PASSWORD` = your MySQL root password (`DB_USER=root`; XAMPP's root password is usually empty)
   - `TOKEN_SECRET` = a long random string (command is in the file)
4. Run `npm start` and open http://localhost:3000

The database `capstone_hub` and its tables are created automatically. **Data is kept** when you stop and start again.
Quick try without MySQL: `npm run dev` (data resets on every restart).

Docker alternative: `docker compose up --build` (set `MYSQL_ROOT_PASSWORD` and `DB_PASSWORD` in `.env`).

**Tests**
```
npm test                                                   # unit + API tests (in-memory)
TEST_MYSQL_HOST=127.0.0.1 TEST_MYSQL_PASSWORD=... npm test # same API tests on a real MySQL
```

## Starting accounts (dummy data)

Created only on the very first start (when the users table is empty). Each account gets its **own random password**.
They are printed in the terminal and saved in `seed-credentials.csv` (never commit that file).
To make everyone choose a new password at first login, set `SEED_FORCE_CHANGE=1` in `.env` before the first start.
To get new starting accounts, delete the database `capstone_hub` (or empty its tables) and start again.

| Role | Accounts (email = id + @kristujayanti.com) |
| --- | --- |
| Admin | projectadmin |
| Faculty (guides) | aishwarya, karthik, shankar, ebenezer.faculty, maithili |
| Students | 3 classes (a, b, c) of 50 students each: 26mcaa01 to 26mcaa50, 26mcab01 to 26mcab50, 26mcac01 to 26mcac50 (150 accounts; `SEED_PER_CLASS=48` leaves ids 49 and 50 free). Named: Jarvis 26mcaa45, Santosh a41, Prem a42, Divya a40, Ebenezer b43, Vinay Kumar b44, Ananya b48, Arvind c46, Yoanika c47, Rohan c39. Others get made-up names. |

To show "Request access" with a real-looking id, set `SEED_PER_CLASS=48` in `.env` before the first start (ids 49 and 50 stay free), or use the admin's Add people page to create students.
Edit names and ids in `src/services/seed.js` before the first start. Ids other than 26mcaa45 are made up.
**Upgrading from Build 1:** the database is upgraded automatically (new columns and tables are added, nothing is deleted). Old teams get no team id; since the data is dummy, the simplest way is to drop the database once and start again.

## Built-in demo projects and keeping your data

- On the very first start the server also creates **12 approved demo projects per class (36 in total)**, already allocated to the five guides (team ids CH-A-001 to CH-A-012, CH-B-..., CH-C-...). They use students 01 to 14 of each class; the real accounts (Jarvis, Vinay Kumar, ...) stay free to register their real project. Set `SEED_DEMO_PROJECTS=0` to start empty. Database created earlier? Run `npm run seed:demo` (adds them only if there are no teams yet).
- **Data and passwords are permanent only when `MEMORY_DB` is NOT set.** With `MEMORY_DB=1` everything lives in memory and every restart creates new data and new passwords. Remove that line, set `DB_PASSWORD`, make sure MySQL/XAMPP is running, and start again. The starting accounts are created once and never changed by a restart.

## How it behaves

- **Login** works only for accounts that exist in the database and are active. Unknown emails get the same "Invalid email or password" message.
- **Request access** is for students only and needs an email ending `@kristujayanti.com`. It creates a pending account. The student cannot log in until the admin approves, and the portal then creates an email to the student (see Email outbox; real delivery needs SMTP settings).
- **Faculty** never self-register. The admin creates each login in the Faculty accounts tab. A temporary password is shown once; at the first login the guide must choose a permanent password.
- **Class of 50.** A student id looks like 26mca**a**45: the letter is the class (a, b or c) and the number is 01 to 50. Requests with any other id are refused.
- **Teams**: one student registers alone, or with exactly one partner of the same class who already has an approved account. Every team gets a unique team id (CH-A-001) that is never reused.
  While typing, the student sees similar projects. A near-identical idea is refused.
  New projects are *pending*. They appear on the dashboard only after the admin approves them.
- **Passwords**: stored as salted scrypt hashes. Login is limited to 5 wrong tries per email and address per 15 minutes.

## Reviews: how progress is checked

Each class is checked in its own way (admin can change the mapping in Settings; a team keeps the method it got at registration):

| Class | Method | A team is ready to be verified when |
| --- | --- | --- |
| a | Git commits | every member has saved a GitHub username and has at least one commit in the team repository for the review period |
| b | Viva voce | every member attended and got a rating of 3 or more (out of 5) |
| c | Guide checklist | every item of the review checklist is ticked |

Flow per review: guide records the evidence, then presses Verify (evidence locks), then enters marks **per criterion** on the Marks desk. There are four reviews: Review 1, 2 and 3 are 10 marks each and Review 4 (final) is 20, total 50. The admin can change each maximum in Settings until the first marks exist.
Marks are refused before verification, above the limit, or outside the review week (set in Settings, 7 days from the start date). The admin sees the Marks report and downloads a CSV. The guide types a team id (CH-A-001) to open any of their teams.
Guide allocation: Admin, Guide allocation tab, "Auto-balance" spreads approved teams evenly over the guides, or the admin picks a guide by hand.
Reading commits from GitHub needs internet and works for public repositories; set `GITHUB_TOKEN` in `.env` for private repositories or higher limits. The tests use fake commit data.

## New in Build 4

- New interface with **dark mode**, a four-stop review rail, phone layout (see `docs/ui-ux/`).
- **Forgot password** (one-time link, 30 minutes) and admin-set temporary passwords.
- **Photos** for students and guides, uploaded by the admin only (Admin, People).
- Admin can **add guides and students** (single or up to 60 at once), disable or enable accounts.
- **Email**: see `docs/SMTP-SETUP.md`. Test your settings with `npm run mail:test -- you@example.com`.
- `TRUST_PROXY=1` when the site runs behind HTTPS (adds the HSTS header).

## Limits to know

- The portal cannot check a student's real college password, because it has no access to the college's login system. Each student sets a password in this portal.
- Grades (O, A+, A, B+, B, C, F by percentage of 50) and the viva threshold are proposals: confirm them with the course teacher.
- The duplicate check compares keywords. It helps the admin and is not a replacement for the admin's judgement.

## Layout

```
src/app.js          routes and role checks
src/services/       validation, similarity check, review rules (reviews.js), seed data, mailer, rate limiter
src/repo/           memoryRepo (tests, dev) and mysqlRepo (live) with the same interface
db/schema.sql       MySQL schema
public/             the web pages (plain JavaScript, style.css, bundled fonts)
scripts/mail-test.js  sends one real test email
tests/              unit and API tests (31)
docs/               Phase 1 to 4 PDFs, UI/UX pack, checklists (start with docs/README.md)
Dockerfile, docker-compose.yml, .github/workflows/ci.yml
```
