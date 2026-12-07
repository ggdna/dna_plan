---
name: gg-story
description: Syncs the user stories of the PM repo with Jira in both directions - shows what is new or changed on each side, works the Jira changes into every language copy of the stories, lets the Product Owner approve what goes to Jira, then pushes it with gg jira. Only stories go to Jira, tickets stay in the repo. Use when the user says "/gg-story", "Sync Jira", wants stories in Jira or wants to bring Jira changes into the repo.
---

# /gg-story

Read [jira-sync-guide.md](../../../doc/en/guides/jira-sync-guide.md) and
work by it.

## @important Important

- Only stories go to Jira, never tickets
- The Product Owner or the project lead of `team/roles.md` runs the sync.
  When the user is a developer, stop and point them to them; ask who the
  user is when it is not clear
- `gg jira` needs gg; without it, point the user to the install guide
- Without `jira.jsonc`, set it up with the user first, as the guide says;
  read the IDs from a Jira connection if one is available, else ask
- Without `JIRA_TOKEN`, or when Jira rejects it, run `gg jira token` and
  show its guide; never ask for the token in the chat and never print it

## @steps Steps

1. Run `gg jira status` and show the list
2. Run `gg jira pull`. Show the changes from Jira; with the user's consent
   run `gg jira pull --write` to take over sprint and lead
3. Work every other change from Jira into the story, in every language
   copy: turn the Markdown drafts of `pull` into the sections of the
   story, links to repo files back into relative links. On a conflict,
   ask the user point by point which side wins. For a story that is new in
   Jira, write a story file in every language, named `<key>-<title>.md`
4. Run `gg jira push` and show what would go to Jira. Ask the user to
   approve it, story by story; a new story reaches Jira only when the user
   approved it
5. Run `gg jira push <approved files> --resolved <file> --write`, with
   `--resolved` for each story of step 3
6. Run `gg jira status` again; every approved story is `in sync`. Commit
   the changes the way the repo commits
