---
name: gg-epic
description: Keeps the epics of the PM repo in step with their tickets - takes the estimate and status of each epic from its tickets and proposes epics for tickets that have none, for the Product Owner to accept, change or reject. Use when the user says "/gg-epic", wants epics derived from the tickets, or a ticket changed its status or estimate.
---

# /gg-epic

Read the sections "Derive the epics from the tickets" and "Keep each
epic in step with its tickets" of
[pm-repo-guide.md](../../../doc/en/guides/pm-repo-guide.md), and work by
them.

## @important Important

- Never estimate an epic and never set its status by hand: both follow
  its tickets, every run, without being asked
- The Product Owner writes the epics: propose them from the tickets,
  one at a time, and write only what they accepted

## @steps Steps

1. Bring every epic of the current quarter in step with its tickets:
   the estimate is the sum of its tickets, the status follows them once
   one has started. Write it into every language copy and show what
   changed, epic by epic
2. List the open tickets no epic links. If there are any, propose
   epics for them and ask the user about each proposal: accept,
   change or reject; split an epic that does not fit into one sprint.
   Write the accepted ones in every language with a preliminary number
3. Commit the changes the way the repo commits
