---
name: gg-plan-jira-sync
description: Syncs the user stories of the PM repo with Jira in both directions - shows what is new or changed on each side, works the Jira changes into every language copy of the stories, lets the Product Owner approve what goes to Jira, then pushes it with scripts/jira-sync.js. Only stories go to Jira, tickets stay in the repo. Use when the user says "/gg-plan-jira-sync", "Sync Jira", wants stories in Jira or wants to bring Jira changes into the repo.
---

# /gg-plan-jira-sync

Read [jira-sync-guide.md](../../../doc/en/guides/jira-sync-guide.md) and
work by it.

## @important Important

- Only stories go to Jira, never tickets
- The Product Owner or the project lead of `team/roles.md` runs the sync.
  When the user is a developer, stop and point them to them; ask who the
  user is when it is not clear
- Without `jira.jsonc`, set it up with the user first, as the guide says;
  read the IDs from a Jira connection if one is available, else ask
- Without `JIRA_TOKEN`, tell the user how to create and set it; never ask
  for the token in the chat and never print it

## @steps Steps

1. Run `node scripts/jira-sync.js status` and show the list
2. Run `node scripts/jira-sync.js pull`. Show the changes from Jira; with
   the user's consent run `pull --write` to take over sprint and lead
3. Work every other change from Jira into the story, in every language
   copy: turn the Markdown drafts of `pull` into the sections of the
   story, links to repo files back into relative links. On a conflict,
   ask the user point by point which side wins. For a story that is new in
   Jira, write a story file in every language, named `<key>-<title>.md`
4. Run `node scripts/jira-sync.js push` and show what would go to Jira.
   Ask the user to approve it, story by story; a new story reaches Jira
   only when the user approved it
5. Run `node scripts/jira-sync.js push <approved files> --resolved <file>
   --write`, with `--resolved` for each story of step 3
6. Run `status` again; every approved story is `in sync`. Commit the
   changes the way the repo commits
