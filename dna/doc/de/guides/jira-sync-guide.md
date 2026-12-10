<!--
@license
Copyright (c) dnaCopyrightHolder

Use of this source code is governed by terms that can be
found in the LICENSE file in the root of this package.
-->

# Leitfaden Jira-Sync

Wie die User Stories eines PM-Repos mit Jira im Gleichschritt bleiben, in
beide Richtungen. Das Repo bleibt die Quelle der Wahrheit; in Jira lesen
die Stakeholder die Stories, und dort werden die Sprints geplant.

## @what Wissen, was nach Jira geht <a id="know-what-goes-to-jira"></a>

- Nur User Stories gehen nach Jira: die Dateien in
  `pm/<lang>/<quarter>/stories` des aktuellen Quartals, ohne
  `000-index.md`. Tickets bleiben im Repo; eine Story verlinkt ihre Tickets
- Jede Story ist ein Vorgang in Jira. Der Vorgang trägt das Label des
  Repos, daran erkennt der Sync, welche Vorgänge zu ihm gehören
- Der Text, der nach Jira geht, kommt aus einer Sprachfassung, festgelegt
  in `jira.jsonc`; die anderen Fassungen folgen per Übersetzung
- Den Sync startet der Product Owner oder die Projektleitung, nie ein
  Entwickler. Sie sehen jede neue Story, bevor sie Jira erreicht, und
  entscheiden, welche Änderungen aus Jira ins Repo kommen
- In Jira angelegte Stories kommen auch ins Repo: Der Sync listet sie
  auf, und sie bekommen eine Datei in jeder Sprache
- Schätzung und Status einer Story kommen aus ihren Tickets: Die
  Schätzung ist ihre Summe, und die Story ist fertig, sobald alle ihre
  Tickets fertig sind. Jeder Sync bringt sie zuerst in Takt, so folgt
  Jira den Tickets, ohne dass jemand den Vorgang von Hand weiterzieht

## @setup Ihn einrichten <a id="set-it-up"></a>

- Der Sync ist der Befehl `gg jira` von gg; installiere gg, wie der
  Installationsleitfaden sagt
- Lege in Jira einen Personal Access Token an und setze ihn als
  Umgebungsvariable `JIRA_TOKEN` der Person, die den Sync startet;
  schreibe ihn nie ins Repo. `gg jira token` zeigt, wie, mit dem Link zur
  Token-Seite des Jira aus `jira.jsonc`. Der Sync arbeitet mit Jira Data
  Center und Server
- Trage den Jira-Namen jeder Person in `team/people.md` ein, als Feld
  `Jira`, siehe den [Leitfaden PM-Repo](pm-repo-guide.md#know-the-team).
  Darüber macht der Sync aus dem Lead einer Story den Bearbeiter des
  Vorgangs und umgekehrt
- Lege `jira.jsonc` im Wurzelordner des Repos an:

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

- `baseUrl`, `project`, `issueType` — der Jira-Server, der
  Projektschlüssel und der Vorgangstyp einer Story
- `label` — kennzeichnet die Vorgänge dieses Repos; meist der Name des
  Repos
- `language` — die Sprachfassung, deren Text nach Jira geht; Standard ist
  der erste Ordner in `pm`
- `sprint` — die ID des Sprints, in den eine neue Story kommt; `null` für
  keinen. Danach werden die Sprints in Jira geplant
- `repoUrl`, `repoBranch` — wohin die Links in Jira führen: Azure DevOps
  oder GitHub
- `fields` — die IDs der eigenen Felder für die Akzeptanzkriterien, den
  Sprint und die Schätzung; `null` lässt eines weg. Ohne Feld für die
  Akzeptanzkriterien kommen sie in die Beschreibung
- `sections` — die Abschnittsnamen einer Story in der Sprache von
  `language`: die Status-Tabelle, die Akzeptanzkriterien und die
  Abschnitte, aus denen die Beschreibung besteht, in dieser Reihenfolge
- `statusFields` — die Feldnamen der Status-Tabelle
- `statuses` — der Jira-Status zu jedem Status einer Story. Wo Jira keinen
  direkten Übergang anbietet, gib den Weg an, z. B. `["In Progress",
  "Done"]`
- `footer` — die letzte Zeile der Beschreibung; `{link}` ist der Link auf
  die Story-Datei
- Lies die IDs aus Jira, über eine Jira-Verbindung wie den
  Atlassian-MCP-Server oder die REST-API: `/rest/api/2/field` listet die
  Felder, `/rest/api/2/issue/createmeta/<project>/issuetypes` die Felder
  einer Story, das Board listet seine Sprints mit ihren IDs

## @issue Wissen, was aus einer Story in Jira wird <a id="know-what-a-story-becomes-in-jira"></a>

| Story | Jira |
| --- | --- |
| Titel, samt Prefix | Zusammenfassung |
| Die Abschnitte aus `sections.description` | Beschreibung, in Wiki-Markup, eine Überschrift je Abschnitt |
| Akzeptanzkriterien | Ein eigenes Feld; Checkboxen werden `☐` und `☑` |
| Lead | Bearbeiter, über die Jira-Namen aus `team/people.md` |
| Status | Jira-Status, entlang des Wegs aus `statuses` |
| Schätzung | Das Feld `fields.estimate`, wenn gesetzt, z. B. Story Points: die Summe der Tickets in Personentagen |
| Die Datei | Ein Remote Link auf die Datei, und die Fußzeile |
| Was übertragen wurde | Eine unsichtbare Issue Property `pmRepo` mit dem Pfad und den Hashes beider Seiten |

- Links der Story führen auf die Dateien des Repos
- Die Status-Tabelle, die DoR und jeder Abschnitt, der nicht in
  `sections.description` steht, bleiben im Repo
- Jira behält, was dort geplant wird: den Sprint, nach dem ersten Push

## @states Die Zustände lesen <a id="read-the-states"></a>

`gg jira status` listet jede Story auf und ändert
nichts:

- `new in repo` — die Story hat noch keine Jira-Nummer
- `changed in repo` — die Datei hat sich seit dem letzten Sync geändert
- `changed in Jira` — der Vorgang hat sich seit dem letzten Sync geändert
- `conflict` — beide haben sich geändert
- `not linked yet` — die Story nennt eine Jira-Nummer, aber der Sync hat
  diesen Vorgang noch nie geschrieben
- `new in Jira` — ein Vorgang mit dem Label des Repos, zu dem es keine
  Story-Datei gibt
- `missing in Jira` — die Story nennt einen Vorgang, den es nicht gibt
- `in sync` — nichts zu tun

## @run Einen Sync durchführen <a id="run-a-sync"></a>

`/gg-story` führt diese Schritte aus:

1. Jede Story in Takt mit ihren Tickets bringen: ihre Schätzung und ihren
   Status, in jeder Sprachfassung, siehe den
   [Leitfaden PM-Repo](pm-repo-guide.md#keep-each-story-in-step-with-its-tickets)
2. Stories für die Tickets vorschlagen, die keine haben; der Product
   Owner nimmt jeden Vorschlag an, ändert oder verwirft ihn, siehe den
   [Leitfaden PM-Repo](pm-repo-guide.md#derive-the-stories-from-the-tickets)
3. `gg jira status` — sehen, wo jede Story steht
4. `gg jira pull` — sehen, was sich in Jira geändert
   hat: die geänderten Felder, dazu die Beschreibung und die
   Akzeptanzkriterien als Markdown-Entwürfe. `pull --write` übernimmt den
   Sprint und den Lead in jede Sprachfassung
5. Jede andere Änderung aus Jira in die Story einarbeiten, in jeder
   Sprachfassung; für jede Story, die neu in Jira ist, eine Story-Datei
   schreiben, benannt `<key>-<title>.md` in Kleinbuchstaben, mit dem
   Schlüssel im Feld `Jira`
6. `gg jira push` — sehen, was nach Jira ginge. Der
   Product Owner oder die Projektleitung gibt es frei, Story für Story;
   eine Story, bei der sich nur Schätzung oder Status aus Schritt 1
   geändert haben, braucht keine Freigabe
7. `gg jira push <files> --resolved <file> --write` —
   die freigegebenen Stories senden; `--resolved` nennt jede Story, deren
   Änderungen aus Jira in Schritt 5 eingearbeitet wurden
8. Die geänderten Story-Dateien committen wie jede andere Änderung des
   Repos

- Der Token erscheint nie in der Ausgabe, im Repo oder im Commit
- Ohne Token, oder mit einem, den Jira ablehnt, zeigt jeder
  `gg jira`-Befehl, wie man ihn einrichtet
- Eine Story, die sich in Jira geändert hat, wird ohne `--resolved` nicht
  gesendet; so geht keine Änderung aus Jira verloren

## @numbers Einer neuen Story ihre Jira-Nummer geben <a id="give-a-new-story-its-jira-number"></a>

- Eine neue Story hat eine vorläufige Nummer, z. B. `004`
- Der erste Push legt den Vorgang an und ersetzt die Nummer durch den
  Jira-Schlüssel: im Dateinamen jeder Sprachfassung, `<key>-<title>.md` in
  Kleinbuchstaben, in der Titelzeile, im Feld `Jira` als Link auf den
  Vorgang und in jedem Link und jeder Index-Zeile, die auf die Story zeigt
- Stories und Tickets werden getrennt gezählt: Der Jira-Schlüssel ersetzt
  nur die Nummer einer Story

## @conflicts Einen Konflikt auflösen <a id="resolve-a-conflict"></a>

- Ein Konflikt heißt: Die Story und der Vorgang haben sich beide seit dem
  letzten Sync geändert. Der Sync entscheidet nichts: Er zeigt beides
- Lies die Änderungen aus `pull`, vergleiche sie mit der Datei und frage
  den Product Owner oder die Projektleitung Punkt für Punkt, welche Seite
  gilt
- Schreibe das Ergebnis in jede Sprachfassung und sende die Story dann mit
  `--resolved`; danach hält Jira die zusammengeführte Story
- Ein in Jira von Hand geänderter Status ist ebenfalls ein Konflikt: Der
  Status einer Story kommt aus dem Repo

## @limits Die Grenzen kennen <a id="know-the-limits"></a>

- Jira Cloud wird nicht unterstützt: Es braucht eine E-Mail-Adresse und
  einen API-Token statt eines Personal Access Tokens
- In Jira getippter Text kommt oft als HTML an; `pull` macht daraus einen
  Markdown-Entwurf, der gelesen werden muss, bevor er in die Story geht
- Der Sync legt keine Sprints und keine Epics an; er setzt nur den Sprint
  einer neuen Story
- Eine Story eines älteren Quartals wird nicht abgeglichen: Nur das
  aktuelle Quartal zählt
