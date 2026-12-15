# Final checklist: what is verified, what is not, what needs you

Build 4, 13 December 2026. Dummy data only.

## A. Verified by me (with how)
| Item | How it was checked | Result |
|---|---|---|
| Automated tests | `npm test` | 31 passed, 0 failed |
| Same API tests on a real database | MariaDB 10.11, including upgrading an old database | 24 passed, 0 failed |
| Test coverage | `npm run coverage` | 97.0% of lines, 87.6% of branches (mailer 56%: real SMTP not covered) |
| Package security | `npm audit --omit=dev` | 0 vulnerabilities |
| Every role in a real browser (Chromium) | Scripted walk: login, request, approve, allocate, Git details, viva, verify, rubric marks, admin pages, photo upload, forgot and reset password | No errors in the browser console |
| Light, dark and phone width (390 px) | Screenshots reviewed (see `docs/ui-ux/`) | Readable, no sideways scrolling on main pages |
| Colour contrast | Computed from the real colours | All 17 pairs pass WCAG AA (4.5 : 1) |
| Container start-up, without Docker | The exact files the Dockerfile copies, `npm ci --omit=dev`, non-root user, production mode, MySQL-compatible server | Started, created 156 accounts, `/api/health` answered, HSTS header sent with `TRUST_PROXY=1`, all passwords printed in the log |
| `docker-compose.yml` | `docker compose config` | File is valid (only warns that your `.env` is missing) |
| Email sending code | `npm run mail:test` against a local mail receiver | Message arrived with the right text |
| Data survives restart | Earlier real-server test: same password after restart, no new accounts | Passed |
| **All 38 test cases** (`npm run testcases`, results in `docs/phase4/test-results.csv`) | Scripted against the real code on a MySQL-compatible server; TC-30 and TC-38 in a real browser | 38 passed, 0 failed |
| Speed (one laptop, 144 students, 40 teams) | Benchmark script | Lists about 2 ms median; login about 31 ms (hashing is slow on purpose) |

## B. NOT verified, and why
| Item | Why not | How you check it (about 10 minutes) |
|---|---|---|
| **Docker image build and `docker compose up`** | This environment cannot reach Docker Hub (the network blocks it), so the base images cannot download. Section A shows the same files and start-up work without Docker. | On your laptop: install Docker Desktop, copy `.env.example` to `.env`, set `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `TOKEN_SECRET`, run `docker compose up -d --build`, then `docker compose logs app` (passwords are printed there), open http://localhost:3000. Details: Phase 4 section 6. |
| **Live URL (required deliverable 9)** | Needs your account on a hosting service and a Docker host. I cannot create accounts. | Follow Phase 4 section 6.2 (options A, B, C). After deploy run test cases TC-01, 08, 15, 23, 25, 26, 29 on the live address and write the URL and date in your report. |
| **Real email delivery** | Needs your SMTP login. | `docs/SMTP-SETUP.md`, then `npm run mail:test -- your@email`. |
| **Live GitHub commit counts** | GitHub's API answers 403 from this environment's network. The tests use fake commit data. | Make a public repository, commit as two usernames, save both in the app (class A student), then guide: Refresh from GitHub. Counts per member must appear. |
| **GitHub Actions** | The repository does not exist yet. | Push the project, open the Actions tab, a green run of `ci.yml` is your evidence. |
| Other browsers, real phone, screen reader | Only Chromium was available. | Open the site in Firefox and on your phone; try NVDA (free) on the login and marks screens. |
| Usability test with real people | Cannot be done by me. | Phase 4 section 5 (three classmates). |

## C. Needs your input (only you can supply these)
1. **Partner: Vinay Kumar** is now on every cover page. Still needed: his student id and class. **The portal only allows a pair from the same class** (Jarvis is class A, the roster shows Vinay in class B). Decide: change his id/class, or ask me to let a pair from two classes register (the team would follow the first student's class).
2. **GitHub repository**, project board, and commits from every member.
3. **Real sprint records:** planning, stand-ups, burndown, review and retrospective notes, and your real velocity. Templates are in Phase 3. I did not invent any numbers.
4. **SMTP details** (`docs/SMTP-SETUP.md`), put them in `.env` only.
5. **Hosting account** for the live URL, and a strong `TOKEN_SECRET`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`.
6. **Photos** of students and guides (Admin, People, Add photo). Only the admin can upload.
7. **Real names and ids** if you want them instead of the made-up roster (`src/services/seed.js`, before the first start). Ids other than 26mcaa45 are made up.
8. **Teacher decisions:** grade scale (O 90%, A+ 80, A 70, B+ 60, B 50, C 40, F), viva pass mark (3 of 5), Git rule (at least one commit per member per period), review marks split (10/10/10/20) and review weeks.
9. **Review dates** in Admin, Settings.
10. **Final report:** `docs/final-report/` has a full draft. Fill the yellow boxes (sprint numbers, commits, live URL, contributions, peer review) with true values and rewrite in your own words. Demo rehearsal and viva practice: Phase 4 sections 8 and 9.
11. **Your own run of the 38 test cases** by hand on Docker and the live URL (the scripted run is already filled in Phase 4), with date and initials.
12. **Signatures** and the teacher's approval of the proposal.

## D. How to check each thing (run in this order)
1. `npm install`, copy `.env.example` to `.env`, set `DB_PASSWORD` and `TOKEN_SECRET`.
2. `npm test` shows 31 passed. (Optional on MySQL: `TEST_MYSQL_HOST=127.0.0.1 TEST_MYSQL_PASSWORD=... npm test`.)
3. `npm start`, open http://localhost:3000, log in as `projectadmin@kristujayanti.com` with the printed password.
4. Student (26mcaa45): Journey, register a project alone or with a partner, Registered projects, Dashboard, dark mode button.
5. Admin: Requests, Projects (approve), Guides (auto-balance), People (add a photo, add a student, reset a password), Settings (set review dates and class methods).
6. Guide: Marks desk, type a team id (CH-A-001). Class A: Refresh from GitHub. Class B: viva record. Class C: checklist. Verify and lock, then enter marks per criterion.
7. Student sees marks per criterion; Admin: Marks table, open a team by id, download CSV.
8. Login page: Forgot password; read the link in Admin, Email outbox; use it once.
9. Stop and start the server: everything is still there.
10. Run the browser checks in `docs/ui-ux/` section 8 and the 38 test cases in Phase 4.
11. Docker and live URL (section B), then the final checklist in Phase 4 section 10.

## E. Review readiness
| Review | What the folder gives you | What you must add |
|---|---|---|
| Review 1 (week 7, 10 marks) | Phase 1 and Phase 2 packs, wireframes, working MVP, backlog | Partner name, repo link, board screenshot, teacher feedback notes |
| Review 2 (week 12, 10 marks) | Phase 3 pack, CI file, tests, defect log | Real sprint notes, commits by both, green CI run |
| Review 3 | Complete features, tests, Docker files | Test results, Docker verified, defect log updated |
| Review 4 / Final (week 15) | Phase 4 pack, demo script, viva answers, report outline | Live URL, final report, contributions, demo rehearsal |
