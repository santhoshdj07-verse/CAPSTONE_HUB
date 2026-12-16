# Sprint records (real data only)

This folder is where the team keeps its **real** Scrum records. Nothing here is pre-filled: the numbers must come from what actually happened, because the course asks for honest reporting.

| Ceremony | What it is | Where to write it |
| --- | --- | --- |
| Sprint planning | At the start of a sprint the team picks stories from the backlog (`docs/phase1/backlog.csv`), agrees the sprint goal, and splits stories into tasks. | `sprint-N.md`, section "Planning" |
| Daily stand-up | 15 minutes (or a short written message). Each member answers: what I did, what I will do, what blocks me. | `sprint-N.md`, table "Stand-ups" |
| Burndown | A line chart of story points still remaining, updated daily. It shows if the sprint is on track. | `sprint-N-burndown.csv`, then `npm run burndown -- docs/sprints/sprint-N-burndown.csv` makes the SVG |
| Sprint review | Demo of the working software to the guide, and feedback. | `sprint-N.md`, section "Review" |
| Retrospective | What went well, what did not, and one or two changes for the next sprint. | `sprint-N.md`, section "Retrospective" |

How to start a sprint: copy `sprint-template.md` to `sprint-1.md` and `burndown-template.csv` to `sprint-1-burndown.csv`, then fill them in as the sprint happens (commit them as you go, so the history shows when each entry was made).
