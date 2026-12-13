---
name: gg-plan-intro
description: Lists the planning skills of the project management repo and says which one comes next. Use when the user says "/gg-plan-intro", asks how to plan the project, or asks what comes before the tickets.
---

# The planning skills

Print the list below, in this order — it is the order in which a project
is planned — and after it the skills that the section on tools below names,
if any.

- `/gg-plan-requirements` — engineers the goals and requirements together
  with the user, one question at a time
- `/gg-plan-schedule` — cuts the requirements into tickets, estimates them
  and draws the time plan as a Gantt chart, optionally against a target
  date
- `/gg-story` — takes the estimate and status of each user story from
  its tickets and proposes stories for tickets that have none
- `/gg-plan-report` — collects what each person needs to hear into their
  quarterly report, as points to tick off

The tickets come after the requirements; the `gg` workflow creates them
(`/gg-ticket`, if the repo has it).

## @skill Say which skill comes next

Read `goals`, `requirements`, `charts/schedule.md`, `team` and `reports` of the
current quarter folder `pm/<lang>/<yyyy>-Q<n>`, the newest one, and name the
next step:

- The calendar is in a quarter that has no folder yet → start it as the
  [PM repo guide](../../../doc/en/guides/pm-repo-guide.md#start-a-quarter)
  says
- No active goal or no accepted requirement → `/gg-plan-requirements`
- Requirements, but the work at hand is not covered by them →
  `/gg-plan-requirements`
- Requirements, no schedule, and the user wants a time plan or names a
  target date → `/gg-plan-schedule`
- Requirements accepted → plan the tickets
- Tickets that changed their status or estimate, or tickets no story
  links → `/gg-story`
- Changes since the newest report point, or no report for the current
  quarter yet → `/gg-plan-report`

## @tools Keep the plan in the repo

- Stories and tickets stay in the repo; no skill sends them to a tool
  outside it

## @important Important

- Only list the skills, never run one of them unasked.
