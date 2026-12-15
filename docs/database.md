# Database design (MySQL, schema in db/schema.sql)

| Table | What it stores | Key rules |
| --- | --- | --- |
| users | name, email, role (student/guide/admin), status, password hash, must-change flag, GitHub username | email unique; GitHub username unique; password only as a salted scrypt hash |
| teams | team id (CH-A-001), class, method, title, abstract, domain, status, repository link, guide, review notes | team id unique and never reused; method fixed at registration |
| team_members | which student is in which team | one row per student (user_id unique), so a student is in one team only; deleted with the team |
| settings | class-to-method mapping, teams per guide, review start dates (JSON values) | edited by the admin only |
| review_evidence | per team and review: evidence (JSON), draft or verified, who verified and when | one row per team and review; locked once verified |
| review_marks | per team and review: marks, remarks, who entered and when | one row per team and review; only after verified evidence |
| outbox | every email the portal creates | visible to the admin; sent for real only if SMTP is set |

Foreign keys connect teams, members, evidence, marks and users. Data lives in the MySQL volume, so it survives restarts and redeploys.
Older databases are upgraded automatically on start (missing columns and tables are added, nothing is deleted).
