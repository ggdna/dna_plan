---
name: gg-story
description: Keeps the user stories of the PM repo in step with their tickets - takes the estimate and status of each story from its tickets and proposes stories for tickets that have none, for the Product Owner to accept, change or reject. Use when the user says "/gg-story", wants stories derived from the tickets, or a ticket changed its status or estimate.
---

# /gg-story

Read the sections "Derive the stories from the tickets" and "Keep each
story in step with its tickets" of
[pm-repo-guide.md](../../../doc/en/guides/pm-repo-guide.md), and work by
them.

## @important Important

- Never estimate a story and never set its status by hand: both follow
  its tickets, every run, without being asked
- The Product Owner writes the stories: propose them from the tickets,
  one at a time, and write only what they accepted

## @steps Steps

1. Bring every story of the current quarter in step with its tickets:
   the estimate is the sum of its tickets, the status follows them once
   one has started. Write it into every language copy and show what
   changed, story by story
2. List the open tickets no story links. If there are any, propose
   stories for them and ask the user about each proposal: accept,
   change or reject; split a story that does not fit into one sprint.
   Write the accepted ones in every language with a preliminary number
3. Commit the changes the way the repo commits
