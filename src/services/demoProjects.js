'use strict';
/**
 * DUMMY built-in projects: 12 approved projects in each class (36 in total), already allocated to the guides,
 * so every page (dashboard, allocation, marks desk, reports) has real-looking content from the first start.
 * They use students 01-14 of each class (10 single teams + 2 pairs). The named students (Jarvis, Vinay Kumar, ...)
 * stay free, so the real project of the team can still be registered. Created once, on the first start.
 */
const R = require('./reviews');

const P = {
  A: [
    ['Library Seat Finder', 'Campus systems', 'Students see which reading-room seats are free right now and reserve one for two hours. Librarians get a simple count of busy hours.'],
    ['Timetable Clash Checker', 'Campus systems', 'Checks a student\'s chosen electives against the class timetable and warns about overlapping periods before registration closes.'],
    ['Bus Route Tracker', 'Campus systems', 'Shows college bus stops, timings and delays reported by the driver, so students do not wait at the gate for a late bus.'],
    ['Peer Code Review Board', 'Agile and DevOps tooling', 'Student teams post pull-request links and classmates leave short review comments with a checklist for naming, tests and security.'],
    ['Bug Bounty Classroom', 'Agile and DevOps tooling', 'A practice site where students report defects found in dummy applications and earn points, with severity and duplicate tracking.'],
    ['Sprint Burndown Chart Maker', 'Agile and DevOps tooling', 'Takes daily remaining-story-point entries from a team and draws the burndown line against the ideal line for a sprint.'],
    ['Lost and Found Desk', 'Community and health', 'Students post photos and descriptions of items found on campus; owners claim them after the security office confirms.'],
    ['Blood Donor Directory', 'Community and health', 'A list of willing campus blood donors by blood group, visible only to verified staff when an urgent request arises.'],
    ['Canteen Pre-Order Queue', 'Business and everyday', 'Students order snacks before the break and get a token number, so the canteen queue shrinks and wastage is reduced.'],
    ['Second-Hand Textbook Exchange', 'Business and everyday', 'Seniors list used textbooks with price and condition, juniors search by subject and reserve a copy for pickup.'],
    ['Exam Revision Flashcards', 'Education tools', 'Learners build question and answer cards per subject and revise them with a spaced-repetition schedule that tracks weak topics.'],
    ['Attendance Shortage Predictor', 'Data and AI', 'Uses past attendance percentages to warn students who are likely to fall below the required limit by the end of the semester.'],
  ],
  B: [
    ['Hostel Room Maintenance Tracker', 'Campus systems', 'Residents report plumbing, electrical and furniture faults with a photo, and the warden updates the repair status until it is closed.'],
    ['Notice Board Digest', 'Campus systems', 'Collects department circulars into one daily list that students filter by course and year instead of searching many groups.'],
    ['Lab Equipment Booking', 'Campus systems', 'Students book microscopes, boards and meters for a time slot; the lab assistant approves and records the return condition.'],
    ['Homework Planner for Schools', 'Education tools', 'A weekly planner where school pupils note assignments and parents tick them off, with reminders the evening before the deadline.'],
    ['Viva Question Bank', 'Education tools', 'Faculty add viva questions by topic and difficulty, and students practise random sets while the system records which answers they skipped.'],
    ['Quiz Duel for Classmates', 'Education tools', 'Two students answer the same ten questions in turn and see who scored better, with topic leaderboards for the whole class.'],
    ['Medicine Reminder for Elders', 'Community and health', 'Large-button reminders for tablet times, with a family member able to see whether the dose was marked as taken.'],
    ['Neighbourhood Volunteer Match', 'Community and health', 'Local clubs post short volunteering tasks and students sign up for the ones that fit their free hours.'],
    ['Campus Tuck Shop Stock Sheet', 'Business and everyday', 'Small shop owners record daily stock and sales, and get a list of items that will run out before the weekend.'],
    ['Freelance Gig Board for Students', 'Business and everyday', 'Local businesses post small design or data-entry jobs and students apply with a short portfolio and expected fee.'],
    ['Handwriting Practice Scorer', 'Data and AI', 'Compares a child\'s practice sheet with a model letter and returns a simple score for spacing and shape using basic image checks.'],
    ['Energy Use Logger', 'Data and AI', 'Hostel blocks enter weekly electricity readings; charts show which blocks use more power and suggest simple saving targets.'],
  ],
  C: [
    ['Scholarship Eligibility Helper', 'Campus systems', 'Students answer a short form and see which scholarships they qualify for, with the documents and last dates listed for each.'],
    ['Fee Receipt Archive', 'Campus systems', 'Keeps every fee payment record per student in one place and lets the accounts office reprint a receipt by reference number.'],
    ['Placement Drive Calendar', 'Campus systems', 'Lists company visits, eligibility rules and registration deadlines, and shows each student only the drives they are eligible for.'],
    ['Lecture Notes Sharing Hub', 'Education tools', 'Students upload class notes by subject and unit, and others rate their usefulness so the best notes appear first.'],
    ['Project Idea Brainstorm Wall', 'Education tools', 'Juniors post rough project ideas on a wall, and seniors and faculty add hints, so duplicates are spotted early.'],
    ['Study Group Finder', 'Education tools', 'Students list subjects they need help with and times they are free, and the site suggests groups of three or four.'],
    ['Campus Clean-Up Drive Planner', 'Community and health', 'Clubs plan clean-up days, assign zones to volunteers and record bags of waste collected for the monthly summary.'],
    ['Mental Wellness Check-In', 'Community and health', 'Students pick a mood each day without writing personal details, and the counsellor sees only anonymous weekly trends.'],
    ['Event Ticket Desk', 'Business and everyday', 'Clubs sell event entries with a numbered ticket, and volunteers scan the number at the door to stop duplicate entry.'],
    ['Split the Bill for Roommates', 'Business and everyday', 'Roommates record shared grocery and rent costs and the site shows who owes whom with the fewest payments.'],
    ['Result Trend Analyser', 'Data and AI', 'Faculty load internal marks and see subject-wise averages, pass percentages and students whose scores dropped between tests.'],
    ['Smart Study Timetable', 'Data and AI', 'Builds a weekly study plan from exam dates and the learner\'s self-rated strength in each subject, then adjusts when tests are missed.'],
  ],
};
// 12 teams use students 01..14: the last two teams are pairs.
const PAIRS = new Set([10, 11]);
const PER_CLASS_NEEDED = 14;

/** Returns how many projects were created. Safe to call on a database that already has teams: it then does nothing. */
async function seedDemoProjects(repo, { domain, perClass = 50 }) {
  if ((await repo.listTeams({})).length > 0) return 0;
  const admin = (await repo.listUsers({ role: 'admin' }))[0];
  const guides = await repo.listUsers({ role: 'guide', status: 'active' });
  if (!admin || guides.length === 0 || perClass < PER_CLASS_NEEDED) return 0;
  const settings = { ...R.DEFAULT_SETTINGS, ...(await repo.getSettings()) };
  let made = 0;
  let g = 0;
  for (const section of ['A', 'B', 'C']) {
    let next = 1;
    const idOf = (n) => `26mca${section.toLowerCase()}${String(n).padStart(2, '0')}@${domain}`;
    for (let i = 0; i < P[section].length; i++) {
      const [title, dom, abstract] = P[section][i];
      const memberCount = PAIRS.has(i) ? 2 : 1;
      const memberIds = [];
      for (let k = 0; k < memberCount; k++) {
        const u = await repo.findUserByEmail(idOf(next++));
        if (u) memberIds.push(u.id);
      }
      if (memberIds.length === 0) continue;
      const guide = guides[g++ % guides.length];
      const team = await repo.createTeam({ title, abstract, domain: dom, createdBy: memberIds[0], memberIds, similarityNote: null, section, method: settings.sectionMethods[section] });
      await repo.updateTeam(team.id, { status: 'approved', reviewNote: 'Built-in demo project (dummy data)', reviewedBy: admin.id, guideId: guide.id });
      made++;
    }
  }
  return made;
}

module.exports = { seedDemoProjects, DEMO_PROJECTS: P };
