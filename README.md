# dna_plan

DNA layer: how a project is planned — the structure of a project management
repo and the seven layers of product design.

## What it ships

- `dna/doc/en/guides/pm-repo-guide.md` — how a project management (PM)
  repo is structured — `doc/<lang>` for the documentation, everything
  planned in one folder per language and quarter, `pm/<lang>/<yyyy>-Q<n>`,
  and what still holds is copied into the next quarter; and how tickets and
  quarters are planned in it. A ticket file `<nnn>-<title>.md` has a task,
  a status table with status, estimate and labels, a definition of ready
  that lists only the open points, acceptance criteria, `Not yet`, work
  steps as checkboxes and the epic it contributes to; headings that hold
  nothing are left out. The AI proposes the labels and an estimate when
  a ticket is created. A ticket with code is finished when it is
  published: its status is set to done afterwards, and its epic follows.
  `dna_gg`'s ticket workflow reads the guide when present
- `dna/doc/en/guides/requirements-guide.md` — how the requirements are engineered
  together with the user, before any ticket
- `dna/doc/en/guides/schedule-guide.md` — how the requirements are cut into
  tickets, estimated and drawn as a Gantt chart against a target date
- `CLAUDE.md` — tells the AI to engineer the requirements first and to
  offer a time plan; it lands in the managed block of the project's
  `CLAUDE.md` next to the ones of the other layers (helix 1.13 or newer)
- `dna/doc/en/guides/report-guide.md` — how each person gets a quarterly report
  in `pm/<lang>/<yyyy>-Q<n>/reports`, with points to tick once they are communicated
- Epics: each epic takes its estimate and its status from its
  tickets, and epics are proposed for tickets that have none
  (`dna/doc/en/guides/pm-repo-guide.md`). Developers write the tickets;
  only the project management, the Product Owner or the project lead,
  creates epics and changes their text. Epics and tickets stay in
  the repo
- Labels: tickets are grouped by labels, without an epic. The catalogue
  is `pm/<lang>/<yyyy>-Q<n>/labels.md`; every PM repo starts with `bug`,
  `kritisch`, `nice-to-have`, `devops`, `next-sprint` and
  `current-sprint`, and a ticket names its labels in the row `Labels` of
  its status table
- Skills: `/gg-plan-intro` lists the planning skills and names the next
  step, `/gg-plan-requirements` runs the requirements engineering,
  `/gg-plan-schedule` the time plan, `/gg-plan-report` the reports and
  `/gg-epic` the epics: estimate and status from the tickets, new
  epics from tickets without one, proposed to the project management

A PM repo keeps every file in each of its languages, set by the variable
`dnaLanguages` of `dna_translate` (default `en`, e.g. `en,de,fa`). The
team — people, their areas and roles — lives in
`pm/<lang>/<yyyy>-Q<n>/team`.

Every file of `dna/doc/en/` also ships in German and Farsi, with the
same name:

- `dna/doc/de/guides/`
- `dna/doc/fa/guides/`

`tool/migrate_doc_structure.dart` moves the documentation of a repo into
this structure: run `dart run <path>/tool/migrate_doc_structure.dart` in
its root, `--dry-run` first, and read the README afterwards: link texts
that name an old path keep their text. Paths to moved files in code and
config files, like `'doc/svg/x.svg'` in a test, and in the text of
markdown files, like CLAUDE.md, are rewritten too. It also renames `stories` to `epics` and moves `decisions`, `topics`
and `ux` out of a `concepts` folder into their quarter folder, in `doc` as
well as in quarters that are in `pm` already. A code repo keeps only its blog in
`pm/`; a repo whose name ends in `_pm` or `-pm` counts as PM repo, `--pm`
or `--code` decide for any other name.

The guide plans with the seven layers of product design. Their guides and
the `/layers-*` skills live in
[dna_design_layers](https://github.com/ggdna/dna_design_layers); install
both layers to get the whole picture.

## Layers

Orthogonal: this layer carries only its own topic and is combined with the
other layers by [dna_ggdna](https://github.com/ggdna/dna_ggdna). It declares no
parent, and it must not — the umbrella lists every topic layer, so taking the
umbrella back would close a cycle, and a parent here would reach every consumer
of this topic whether that repo asked for it or not.

## Overridable sections

A consuming repo replaces a tagged section with a sidecar
`<file>.overrides.md` at the same path in its own `dna/` folder, see
[helix](https://github.com/ggdna/helix):

| File                                           | Tag                   | Section                   |
| ---------------------------------------------- | --------------------- | ------------------------- |
| `dna/doc/en/guides/pm-repo-guide.md`           | `@write-requirements` | Write the requirements    |
| `dna/doc/en/guides/pm-repo-guide.md`           | `@tools`              | Keep the plan in the repo |
| `dna/doc/en/guides/pm-repo-guide.md`           | `@pushed`             | After a ticket is pushed  |
| `dna/dot-claude/skills/gg-plan-intro/SKILL.md` | `@tools`              | Keep the plan in the repo |

`@tools` says that epics and tickets stay in the repo; a layer that
connects a tool outside the repo replaces it in both files. `/gg-epic`
stays as it is: such a layer adds a skill of its own. `@pushed` says
that nothing follows the push of a branch with a new or changed ticket;
such a layer replaces it with what its tool needs then.

Every other section carries a tag too and is replaced the same way,
e.g. `@who` (Know who writes epics and tickets), `@labels` (Group
tickets by labels) and `@finish` (Finish a ticket).

Keep the heading of a replaced section: other guides link to it. Example
`dna/doc/en/guides/pm-repo-guide.overrides.md`:

```markdown
## @write-requirements Write the requirements

- The repo's own rules for requirement files and IDs
```

## Variables

- `dnaCopyrightHolder` — the name in the license header of every file

## Development

The `dna/` folder is hand-authored source and is never generated. The repo
instantiates its own DNA — run `dart test` after changes; commit first, a file
the DNA would overwrite must not carry uncommitted work.
