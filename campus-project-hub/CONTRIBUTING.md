# Working agreement (team of two)

## Branches and commits
- `main` is always working. Nobody commits to it directly: open a pull request from a branch.
- Branch name: `feature/US-05-duplicate-check`, `fix/login-error`, `docs/phase1`.
- Commit message starts with the story id: `US-05: block near-identical project ideas`.
- **Both members commit** (this is evidence of fair contribution). The author of a branch never merges their own pull request.

## Pull request rules (Definition of Done)
1. The other member has reviewed and approved it.
2. `npm test` passes and the GitHub Actions run is green.
3. New behaviour has a test. Business rules live in `src/services/` as small functions.
4. No secrets: `.env` and `seed-credentials.csv` are never committed.
5. The acceptance criteria of the story are met and shown on the running app.
6. README or docs are updated if behaviour changed.

## Definition of Ready (before a story enters a sprint)
Written as an INVEST story, has acceptance criteria, has a story-point estimate, dependencies are known.

## Rituals
Sprint planning (start), daily stand-up (15 minutes, or a short written update in the board), sprint review and retrospective (end). Roles (Product Owner, Scrum Master) swap every sprint.

## Board
Columns: Backlog, Ready, In progress (max 2 items per person), Review, Done.
Labels: `must` `should` `could`, `sprint-1` `sprint-2` `sprint-3`, `story` `bug` `task`.
