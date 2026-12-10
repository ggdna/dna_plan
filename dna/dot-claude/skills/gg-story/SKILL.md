---
name: gg-story
description: Keeps the user stories of the PM repo in step with their tickets and with Jira - takes the estimate and status of each story from its tickets, proposes stories for tickets that have none, then syncs with Jira in both directions - shows what is new or changed on each side, works the Jira changes into every language copy of the stories, lets the Product Owner approve what goes to Jira, then pushes it with gg jira. Only stories go to Jira, tickets stay in the repo. Use when the user says "/gg-story", "Sync Jira", wants stories in Jira, wants to bring Jira changes into the repo, or wants stories derived from the tickets.
---

# /gg-story

Read [jira-sync-guide.md](../../../doc/en/guides/jira-sync-guide.md) and
the sections "Derive the stories from the tickets" and "Keep each story
in step with its tickets" of
[pm-repo-guide.md](../../../doc/en/guides/pm-repo-guide.md), and work by
them.

## @important Important

- Only stories go to Jira, never tickets
- Never estimate a story and never set its status by hand: both follow
  its tickets, every run, without being asked
- The Product Owner writes the stories: propose them from the tickets,
  one at a time, and write only what they accepted
- The Product Owner or the project lead of `team/roles.md` runs the sync.
  When the user is a developer, stop and point them to them; ask who the
  user is when it is not clear
- `gg jira` needs gg; without it, point the user to the install guide
- Without `jira.jsonc`, set it up with the user first, as the guide says;
  read the IDs from a Jira connection if one is available, else ask
- Without `JIRA_TOKEN`, or when Jira rejects it, run `gg jira token` and
  show its guide; never ask for the token in the chat and never print it

## @steps Steps

1. Bring every story of the current quarter in step with its tickets:
   the estimate is the sum of its tickets, the status follows them once
   one has started. Write it into every language copy and show what
   changed, story by story
2. List the open tickets no story links. If there are any, propose
   stories for them and ask the user about each proposal: accept,
   change or reject; split a story that does not fit into one sprint.
   Write the accepted ones in every language with a preliminary number
3. Run `gg jira status` and show the list
4. Run `gg jira pull`. Show the changes from Jira; with the user's consent
   run `gg jira pull --write` to take over sprint and lead
5. Work every other change from Jira into the story, in every language
   copy: turn the Markdown drafts of `pull` into the sections of the
   story, links to repo files back into relative links. On a conflict,
   ask the user point by point which side wins. For a story that is new in
   Jira, write a story file in every language, named `<key>-<title>.md`
6. Run `gg jira push` and show what would go to Jira. Ask the user to
   approve it, story by story; a new story reaches Jira only when the user
   approved it. A story whose only change is the estimate or status of
   step 1 goes without asking
7. Run `gg jira push <files> --resolved <file> --write` with the approved
   stories and those of step 1, and `--resolved` for each story of step 5
8. Run `gg jira status` again; every approved story is `in sync`. Commit
   the changes the way the repo commits
