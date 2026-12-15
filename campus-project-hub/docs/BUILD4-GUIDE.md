# Build 4: new interface, 4 reviews, forgot password, photos, admin tools

## What is new
| Feature | Where |
|---|---|
| New design with dark mode (button in the sidebar; follows your device until you choose) | everywhere |
| 4 reviews: Review 1, 2, 3 are 10 marks each, Review 4 (final) is 20. Total 50. Admin can change each maximum in Settings until the first marks exist | Settings, Marks |
| Marking rubric per review. The guide enters marks per criterion and the total is added up | Guide: Marks desk |
| Marks desk: type a team id (for example CH-A-001) to open its four reviews | Guide: Marks desk |
| Admin sees every team's marks and can open any team by id | Admin: Marks |
| Forgot password: link by email (30 minutes, one use). Without SMTP the link is visible in Admin: Email outbox. Admin can also set a temporary password | Login page, Admin: People |
| Photos for students and guides, uploaded by the admin only (resized to 256 px in the browser) | Admin: People |
| Add guides, add students in bulk (up to 60 lines), disable or enable accounts | Admin: People, Add people |
| 50 students per class (150 accounts) on first start. SEED_PER_CLASS=48 keeps ids 49 and 50 free | .env |

## Start and check (Windows, MySQL or XAMPP)
1. `npm install`, copy `.env.example` to `.env`, set DB_PASSWORD and TOKEN_SECRET.
2. `npm start`. Passwords for the admin, guides and a few students are printed and saved in `seed-credentials.csv` (never commit it).
3. Open http://localhost:3000. An older database upgrades itself (new tables and columns are added, FINAL becomes R4).
4. `npm test` (31 tests) must pass.

## Quick tour for the demo (about 6 minutes)
1. Log in as a student (26mcaa45): see the journey, the team id plate, the four-stop review rail. Save Git details.
2. Press the moon icon: dark mode. Resize the window: the menu moves to the bottom on phones.
3. Log in as admin: Overview, People (add a photo), Projects (approve), Guides (auto-balance), Settings (set review weeks).
4. Log in as the guide: Marks desk, type the team id, record evidence, verify, enter marks per criterion.
5. Back as student: marks appear per criterion. Admin: Marks table and CSV.
6. Login page: Forgot password, then read the link in Admin: Email outbox.

## Check list
- [ ] Every role can log in and sees only its own menu
- [ ] Dark and light mode both readable, including forms and tables
- [ ] Phone width (390 px): no sideways scrolling on the main pages
- [ ] Marks above a criterion maximum are refused; total equals the sum
- [ ] Marks cannot be entered before verifying, or outside the review week
- [ ] A student cannot upload a photo (only admin); a text file renamed .png is refused
- [ ] Reset link works once and expires after 30 minutes
- [ ] After restart the data and photos are still there

## Honest limits
- Real photos are not included: people show initials until the admin uploads one.
- Real email needs SMTP settings; without them emails are only saved in the outbox.
- Docker start-up and the live URL are still to be verified on your machine.
