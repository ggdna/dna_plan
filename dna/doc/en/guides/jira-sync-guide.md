<!--
@license
Copyright (c) dnaCopyrightHolder

Use of this source code is governed by terms that can be
found in the LICENSE file in the root of this package.
-->

# Jira sync guide

How the user stories of a PM repo are kept in step with Jira, in both
directions. The repo stays the source of truth; Jira is where the
stakeholders read the stories and where the sprints are planned.

## @what Know what goes to Jira

- Only user stories go to Jira: the files in
  `pm/<lang>/<quarter>/stories` of the current quarter, without
  `000-index.md`. Tickets stay in the repo; a story links its tickets
- Each story is one issue in Jira. The issue carries the label of the
  repo, which tells the sync which issues belong to it
- The text that goes to Jira comes from one language copy, set in
  `jira.jsonc`; the other copies follow by translation
- The Product Owner or the project lead runs the sync, never a developer.
  They see every new story before it reaches Jira and decide what Jira
  changes go into the repo
- Stories made in Jira come into the repo too: the sync lists them, and
  they get a file in every language
- The estimate and the status of a story come from its tickets: the
  estimate is their sum, and the story is done once all its tickets are
  done. Each sync brings them in step first, so Jira follows the tickets
  without anyone moving the issue by hand

## @setup Set it up

- The sync is the command `gg jira` of gg; install gg as the install
  guide says
- Create a personal access token in Jira and set it as the environment
  variable `JIRA_TOKEN` of the person who runs the sync; never write it
  into the repo. `gg jira token` prints how, with the link to the token
  page of the Jira in `jira.jsonc`. The sync works with Jira Data Center
  and Server
- Write the Jira name of each person into `team/people.md`, as the field
  `Jira`, see the [PM repo guide](pm-repo-guide.md#know-the-team). The sync
  turns the lead of a story into the assignee of the issue and back by it
- Create `jira.jsonc` at the root of the repo:

```jsonc
{
  "baseUrl": "https://jira.example.com",
  "project": "ABC",
  "issueType": "Story",
  "label": "sample_pm",
  "language": "de",
  "sprint": 42,
  "repoUrl": "https://dev.azure.com/org/project/_git/sample_pm",
  "repoBranch": "main",
  "fields": {
    "acceptanceCriteria": "customfield_14800",
    "sprint": "customfield_13800",
    "estimate": null,
  },
  "sections": {
    "status": "Status",
    "acceptanceCriteria": "Akzeptanzkriterien",
    "description": ["Story", "Noch nicht", "Tickets", "Zahlt ein auf", "Fragen"],
  },
  "statusFields": {
    "jira": "Jira",
    "status": "Status",
    "sprint": "Sprint",
    "lead": "Lead",
    "estimate": "Schätzung",
  },
  "statuses": {
    "Entwurf": "Eingegangen",
    "in Arbeit": "In Progress",
    "done": ["In Progress", "Done"],
  },
  "footer": "Quelle: {link} im Projektmanagement-Repo.",
}
```

- `baseUrl`, `project`, `issueType` — the Jira server, the project key and
  the issue type of a story
- `label` — marks the issues of this repo; usually the name of the repo
- `language` — the language copy whose text goes to Jira; default the
  first folder in `pm`
- `sprint` — the ID of the sprint a new story goes into; `null` for none.
  After that, the sprints are planned in Jira
- `repoUrl`, `repoBranch` — where the links in Jira lead: Azure DevOps or
  GitHub
- `fields` — the IDs of the custom fields for the acceptance criteria,
  the sprint and the estimate; `null` leaves one out. Without a field for
  the acceptance criteria they go into the description
- `sections` — the section names of a story in the language of
  `language`: the status table, the acceptance criteria, and the sections
  that make up the description, in this order
- `statusFields` — the field names of the status table
- `statuses` — the Jira status for each status of a story. Where Jira
  offers no direct transition, give the path, e.g. `["In Progress",
  "Done"]`
- `footer` — the last line of the description; `{link}` is the link to
  the story file
- Read the IDs from Jira, through a Jira connection such as the Atlassian
  MCP server or the REST API: `/rest/api/2/field` lists the fields,
  `/rest/api/2/issue/createmeta/<project>/issuetypes` the fields of a
  story, the board lists its sprints with their IDs

## @issue Know what a story becomes in Jira

| Story | Jira |
| --- | --- |
| Title, prefix included | Summary |
| The sections of `sections.description` | Description, in wiki markup, one heading per section |
| Acceptance criteria | Their own field; checkboxes become `☐` and `☑` |
| Lead | Assignee, by the Jira names of `team/people.md` |
| Status | Jira status, along the path of `statuses` |
| Estimate | The field `fields.estimate`, if set, e.g. Story Points: the sum of the tickets in person days |
| The file | A remote link to the file, and the footer |
| What was synced | An invisible issue property `pmRepo` with the path and hashes of both sides |

- Links of the story lead to the files of the repo
- The status table, the DoR and every section not named in
  `sections.description` stay in the repo
- Jira keeps what is planned there: the sprint, after the first push

## @states Read the states

`gg jira status` lists every story and changes nothing:

- `new in repo` — the story has no Jira number yet
- `changed in repo` — the file changed since the last sync
- `changed in Jira` — the issue changed since the last sync
- `conflict` — both changed
- `not linked yet` — the story names a Jira number, but the sync has
  never written that issue
- `new in Jira` — an issue with the label of the repo that has no story
  file
- `missing in Jira` — the story names an issue that does not exist
- `in sync` — nothing to do

## @run Run a sync

`/gg-story` runs these steps:

1. Bring every story in step with its tickets: its estimate and its
   status, in every language copy, see the
   [PM repo guide](pm-repo-guide.md#keep-each-story-in-step-with-its-tickets)
2. Offer stories for the tickets that have none; the Product Owner
   accepts, changes or rejects each proposal, see the
   [PM repo guide](pm-repo-guide.md#derive-the-stories-from-the-tickets)
3. `gg jira status` — see where each story stands
4. `gg jira pull` — see what changed in Jira: the
   changed fields, and the description and the acceptance criteria as
   Markdown drafts. `pull --write` takes over the sprint and the lead
   into every language copy
5. Work every other change from Jira into the story, in every language
   copy; write a story file for each story that is new in Jira, named
   `<key>-<title>.md` in lower case, with the key in the field `Jira`
6. `gg jira push` — see what would go to Jira. The
   Product Owner or the project lead approves it, story by story; a
   story whose only change is the estimate or status of step 1 needs
   no approval
7. `gg jira push <files> --resolved <file> --write` —
   send the approved stories; `--resolved` names each story whose Jira
   changes were worked in in step 5
8. Commit the changed story files like every other change of the repo

- The token never appears in the output, the repo or the commit
- Without a token, or with one Jira rejects, every `gg jira` command
  prints how to set it up
- A story that changed in Jira is not pushed without `--resolved`, so no
  change made in Jira is lost

## @numbers Give a new story its Jira number

- A new story has a preliminary number, e.g. `004`
- The first push creates the issue and replaces the number with the Jira
  key: in the file name of every language copy, `<key>-<title>.md` in
  lower case, in the title line, in the field `Jira` as a link to the
  issue, and in every link and index row that points to the story
- Stories and tickets are numbered apart: the Jira key replaces only the
  number of a story

## @conflicts Resolve a conflict

- A conflict means the story and the issue both changed since the last
  sync. The sync decides nothing: it shows both
- Read the changes of `pull`, compare them with the file and ask the
  Product Owner or the project lead which wins, point by point
- Write the result into every language copy, then push the story with
  `--resolved`; Jira then holds the merged story
- A status changed by hand in Jira is a conflict too: the status of a
  story comes from the repo

## @limits Know the limits

- Jira Cloud is not supported: it needs an e-mail address and an API
  token instead of a personal access token
- Text typed in Jira often arrives as HTML; `pull` turns it into a
  Markdown draft that needs a read before it goes into the story
- The sync creates no sprints and no epics; it sets the sprint of a new
  story only
- A story of an older quarter is not synced: only the current quarter
  counts
