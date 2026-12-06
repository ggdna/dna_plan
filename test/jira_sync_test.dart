// @license
// Copyright (c) ggsuite
//
// Use of this source code is governed by terms that can be
// found in the LICENSE file in the root of this package.

import 'dart:convert';
import 'dart:io';

import 'package:test/test.dart';

// Runs dna/scripts/jira-sync.js with node against a copy of the sample PM
// repo in test/sample_folder/jira_sync/pm_repo and a fake Jira that keeps
// its issues in memory.

const _sample = 'test/sample_folder/jira_sync/pm_repo';
final _script = File('dna/scripts/jira-sync.js').absolute.path;

// .............................................................................
class _FakeJira {
  late HttpServer _server;
  final issues = <String, Map<String, dynamic>>{};
  final properties = <String, Map<String, dynamic>>{};
  final remoteLinks = <String, Map<String, Map<String, dynamic>>>{};
  final requests = <String>[];
  var _next = 10;

  // Eingegangen → In Progress → Done, and back
  static const _workflow = {
    'Eingegangen': ['In Progress'],
    'In Progress': ['Eingegangen', 'Done'],
    'Done': ['In Progress'],
  };

  String get url => 'http://${_server.address.host}:${_server.port}';

  Future<void> start() async {
    _server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    _server.listen(_handle);
  }

  Future<void> stop() => _server.close(force: true);

  Map<String, dynamic> addIssue(
    String key, {
    required String summary,
    List<String> labels = const ['sample_pm'],
    String description = '',
  }) {
    final issue = {
      'key': key,
      'fields': <String, dynamic>{
        'summary': summary,
        'description': description,
        'status': {'name': 'Eingegangen'},
        'assignee': null,
        'labels': labels,
        'customfield_100': '',
        'customfield_200': null,
      },
    };
    issues[key] = issue;
    return issue;
  }

  Map<String, dynamic> fields(String key) =>
      issues[key]!['fields'] as Map<String, dynamic>;

  void setSprint(String key, int id, String name) {
    fields(key)['customfield_200'] = [
      'com.atlassian.greenhopper.service.sprint.Sprint@1[id=$id,'
          'rapidViewId=313,state=FUTURE,name=$name,goal=]',
    ];
  }

  Future<void> _handle(HttpRequest req) async {
    final body = await utf8.decoder.bind(req).join();
    final path = req.uri.path.replaceFirst('/rest/api/2', '');
    requests.add('${req.method} $path');
    final res = req.response..headers.contentType = ContentType.json;

    if (req.headers.value('authorization') != 'Bearer secret') {
      res.statusCode = 401;
      return res.close();
    }
    final input = body.isEmpty ? null : jsonDecode(body);

    Future<void> send(Object? json, [int status = 200]) {
      res.statusCode = status;
      if (json != null) res.write(jsonEncode(json));
      return res.close();
    }

    if (req.method == 'GET' && path == '/search') {
      final label = RegExp(r'labels = "([^"]+)"')
          .firstMatch(req.uri.queryParameters['jql']!)!
          .group(1);
      final found = issues.values
          .where((i) => (i['fields']['labels'] as List).contains(label))
          .toList();
      return send({'total': found.length, 'issues': found});
    }
    if (req.method == 'POST' && path == '/issue') {
      final key = 'ABC-${_next++}';
      final f = (input as Map)['fields'] as Map;
      final issue = addIssue(
        key,
        summary: f['summary'] as String,
        labels: (f['labels'] as List).cast<String>(),
      );
      if (f['customfield_200'] == 42) setSprint(key, 42, 'MM');
      return send({'key': key, 'id': '1'}, 201);
    }

    final m = RegExp(r'^/issue/([A-Z]+-\d+)(/[a-z]+)?(/pmRepo)?$')
        .firstMatch(path);
    if (m == null) return send({'error': 'unknown $path'}, 400);
    final key = m.group(1)!;
    final sub = m.group(2);
    final issue = issues[key];
    if (issue == null) return send(null, 404);

    if (sub == null && req.method == 'GET') return send(issue);
    if (sub == null && req.method == 'PUT') {
      final f = (input as Map)['fields'] as Map? ?? {};
      for (final e in f.entries) {
        fields(key)[e.key as String] = e.key == 'assignee' && e.value != null
            ? {'name': (e.value as Map)['name']}
            : e.value;
      }
      final update = input['update'] as Map? ?? {};
      for (final l in update['labels'] as List? ?? []) {
        (fields(key)['labels'] as List).add((l as Map)['add']);
      }
      return send(null, 204);
    }
    if (sub == '/properties' && req.method == 'GET') {
      final p = properties[key];
      return p == null ? send(null, 404) : send({'key': 'pmRepo', 'value': p});
    }
    if (sub == '/properties' && req.method == 'PUT') {
      properties[key] = (input as Map).cast<String, dynamic>();
      return send(null, 200);
    }
    if (sub == '/transitions' && req.method == 'GET') {
      final from = fields(key)['status']['name'] as String;
      return send({
        'transitions': [
          for (final to in _workflow[from]!)
            {
              'id': to,
              'name': 'to $to',
              'to': {'name': to},
            },
        ],
      });
    }
    if (sub == '/transitions' && req.method == 'POST') {
      fields(key)['status'] = {'name': (input as Map)['transition']['id']};
      return send(null, 204);
    }
    if (sub == '/remotelink' && req.method == 'POST') {
      final map = (input as Map).cast<String, dynamic>();
      remoteLinks.putIfAbsent(key, () => {})[map['globalId'] as String] = map;
      return send({'id': 1}, 201);
    }
    return send({'error': 'unknown ${req.method} $path'}, 400);
  }
}

// .............................................................................
late _FakeJira jira;
late Directory repo;

Future<(int, String)> _run(
  List<String> args, {
  String? token = 'secret',
}) async {
  final result = await Process.run(
    'node',
    [_script, ...args],
    workingDirectory: repo.path,
    // node needs the parent environment on Windows to reach the network;
    // an empty JIRA_TOKEN counts as missing
    environment: {'JIRA_URL': jira.url, 'JIRA_TOKEN': token ?? ''},
    stdoutEncoding: utf8,
    stderrEncoding: utf8,
  );
  final out = '${result.stdout}${result.stderr}'.replaceAll('\r\n', '\n');
  return (result.exitCode, out);
}

// A row of the status table; prettier may pad its cells
RegExp _field(String name, String value) => RegExp(
  r'\|\s*' +
      RegExp.escape(name) +
      r':\s*\|\s*' +
      RegExp.escape(value) +
      r'\s*\|',
);

String _read(String rel) => File('${repo.path}/$rel').readAsStringSync();
bool _exists(String rel) => File('${repo.path}/$rel').existsSync();

void _copy(Directory from, Directory to) {
  for (final e in from.listSync(recursive: true)) {
    final rel = e.path.substring(from.path.length + 1);
    if (e is File) {
      File('${to.path}/$rel')
        ..createSync(recursive: true)
        ..writeAsStringSync(e.readAsStringSync());
    }
  }
}

const _de = 'pm/de/2026-Q4/stories';
const _en = 'pm/en/2026-Q4/stories';
const _anna = '001-anna-can-see-results.md';
const _annaNew = 'abc-10-anna-can-see-results.md';
const _ben = 'abc-7-ben-imports-races.md';

void main() {
  setUp(() async {
    jira = _FakeJira();
    await jira.start();
    jira.addIssue('ABC-7', summary: 'MM | Ben importiert Rennen');
    jira.addIssue(
      'ABC-9',
      summary: 'MM | Carla plant Läufe',
      description: 'h2. Story\n\n{quote}Carla braucht einen Plan.{quote}',
    );
    jira.addIssue('ABC-99', summary: 'Fremd', labels: ['other']);
    repo = Directory.systemTemp.createTempSync('jira_sync_test_');
    _copy(Directory(_sample), repo);
  });

  tearDown(() async {
    await jira.stop();
    repo.deleteSync(recursive: true);
  });

  group('jira-sync.js', () {
    test('status tells new, unlinked and Jira-only stories apart', () async {
      final (code, out) = await _run(['status']);
      expect(code, 0, reason: out);
      final lines = out.trim().split('\n');
      expect(lines, hasLength(3));
      expect(lines[0], matches(RegExp(r'^new in repo\s+001\s+' + _anna)));
      expect(lines[1], matches(RegExp(r'^not linked yet\s+ABC-7\s+' + _ben)));
      expect(lines[2], matches(RegExp(r'^new in Jira\s+ABC-9\s+ABC-9$')));
    });

    test('push without --write only shows what it would do', () async {
      final (code, out) = await _run(['push']);
      expect(out, contains('→ create new in repo'));
      expect(out, contains('Dry run'));
      expect(code, 0);
      expect(jira.issues.keys, isNot(contains('ABC-10')));
      expect(_exists('$_de/$_anna'), isTrue);
    });

    test('push --write creates a story and gives it its Jira number', () async {
      final (code, out) = await _run(['push', '--write']);
      expect(code, 0, reason: out);
      expect(out, contains('✓ created ABC-10 $_annaNew'));

      // Jira
      final f = jira.fields('ABC-10');
      expect(f['summary'], 'MM | Anna kann Ergebnisse sehen');
      expect(f['labels'], ['sample_pm']);
      expect(f['assignee'], {'name': 'anna'});
      expect(f['status'], {'name': 'Eingegangen'});
      expect(
        f['customfield_100'],
        '* ☐ Die Liste zeigt die ersten *10* Läufer\n'
        '* ☑ Die Liste lädt in 2 Sekunden',
      );
      final description = f['description'] as String;
      expect(
        description,
        startsWith('h2. Story\n\n{quote}Anna, [Zeitnehmerin|'),
      );
      expect(description, contains('team/roles.md&version=GBmain'));
      expect(
        description,
        contains('h2. Noch nicht\n\n* Noch kein Export als {{PDF}}'),
      );
      expect(description, contains('||Ticket||Titel||Lead||'));
      expect(description, isNot(contains('DoR')));
      expect(description, isNot(contains('Status')));
      expect(
        description,
        endsWith(
          'Quelle: [$_annaNew|https://dev.azure.com/sample-org/sample/_git/'
          'sample_pm?path=/$_de/$_annaNew&version=GBmain&_a=preview] im '
          'Projektmanagement-Repo.',
        ),
      );
      expect(jira.properties['ABC-10']!['path'], '$_de/$_annaNew');
      expect(jira.remoteLinks['ABC-10']!.keys, ['pm-repo:sample_pm:ABC-10']);

      // Repo
      expect(_exists('$_de/$_anna'), isFalse);
      expect(_exists('$_en/$_anna'), isFalse);
      for (final file in ['$_de/$_annaNew', '$_en/$_annaNew']) {
        final text = _read(file);
        expect(text, startsWith('# ABC-10: MM | Anna'));
        expect(
          text,
          matches(_field('Jira', '[ABC-10](${jira.url}/browse/ABC-10)')),
        );
      }
      expect(
        _read('$_de/000-index.md'),
        matches(
          RegExp(
            r'\| ABC-10\s*\| ' +
                RegExp.escape('[MM \\| Anna kann Ergebnisse sehen]($_annaNew)'),
          ),
        ),
      );
      expect(
        _read('pm/en/2026-Q4/tickets/003-build-the-list.md'),
        contains('[ABC-10](../stories/$_annaNew)'),
      );
      // The older quarter stays as it is, even where it links the story
      expect(_exists('pm/de/2026-Q3/stories/001-old-story.md'), isTrue);
      expect(
        _read('pm/de/2026-Q3/stories/000-index.md'),
        contains('[Anna]($_anna)'),
      );

      final (_, status) = await _run(['status']);
      expect(status, matches(RegExp(r'in sync\s+ABC-10')));
    });

    test(
      'pull shows the changes in Jira and takes over sprint and lead',
      () async {
        await _run(['push', '--write']);
        jira.setSprint('ABC-10', 55, 'Sprint ABC-2026-51/52');
        jira.fields('ABC-10')['assignee'] = {'name': 'ben'};
        jira.fields('ABC-10')['description'] =
            '<div class="je_html"><p>Anna braucht <strong>alle</strong> '
            'Läufer.</p></div>';

        final (_, status) = await _run(['status']);
        expect(status, matches(RegExp(r'changed in Jira\s+ABC-10')));

        final (code, out) = await _run(['pull']);
        expect(code, 0, reason: out);
        expect(out, contains('sprint: MM → ABC-2026-51/52'));
        expect(out, contains('assignee: anna → ben'));
        expect(out, contains('Anna braucht **alle** Läufer.'));
        expect(_read('$_de/$_annaNew'), matches(_field('Lead', 'Anna')));

        final (code2, out2) = await _run(['pull', '--write']);
        expect(code2, 0, reason: out2);
        expect(out2, contains('✓ took over sprint and lead into 2 file(s)'));
        final de = _read('$_de/$_annaNew');
        expect(de, matches(_field('Sprint', 'ABC-2026-51/52, Primärstory')));
        expect(de, matches(_field('Lead', 'Ben')));
        expect(
          _read('$_en/$_annaNew'),
          matches(_field('Sprint', 'ABC-2026-51/52, primary story')),
        );
      },
    );

    test('push refuses a story changed in Jira until it is resolved', () async {
      await _run(['push', '--write']);
      jira.fields('ABC-10')['summary'] = 'MM | Anna sieht Ergebnisse';
      final file = File('${repo.path}/$_de/$_annaNew');
      file.writeAsStringSync(
        file.readAsStringSync().replaceFirst('2 Sekunden', '1 Sekunde'),
      );

      final (_, status) = await _run(['status']);
      expect(status, matches(RegExp(r'conflict\s+ABC-10')));

      final (code, out) = await _run(['push', _annaNew, '--write']);
      expect(code, 1);
      expect(out, contains('work in the changes from Jira first'));
      expect(jira.fields('ABC-10')['summary'], 'MM | Anna sieht Ergebnisse');

      final (code2, out2) = await _run([
        'push',
        '--resolved',
        '$_de/$_annaNew',
        '--write',
      ]);
      expect(code2, 0, reason: out2);
      expect(out2, contains('✓ updated ABC-10'));
      expect(
        jira.fields('ABC-10')['summary'],
        'MM | Anna kann Ergebnisse sehen',
      );
      expect(jira.fields('ABC-10')['customfield_100'], contains('1 Sekunde'));
      final (_, status2) = await _run(['status']);
      expect(status2, matches(RegExp(r'in sync\s+ABC-10')));
    });

    test('push with --resolved sends the resolved story only', () async {
      jira.fields('ABC-7')['labels'] = <String>[];
      final (code, out) = await _run(['push', '--resolved', _ben, '--write']);
      expect(code, 0, reason: out);
      expect(out, contains('✓ updated ABC-7'));
      expect(out, isNot(contains('created')));
      expect(jira.issues.keys, isNot(contains('ABC-10')));
      expect(_exists('$_de/$_anna'), isTrue);
    });

    test('a started or renamed sprint changes nothing', () async {
      await _run(['push', '--write']);
      jira.fields('ABC-10')['customfield_200'] = [
        'com.atlassian.greenhopper.service.sprint.Sprint@2[id=42,'
            'rapidViewId=313,state=ACTIVE,name=MM Sprint,goal=]',
      ];
      final (_, status) = await _run(['status']);
      expect(status, matches(RegExp(r'in sync\s+ABC-10')));
    });

    test('a story without a lead unassigns the issue', () async {
      await _run(['push', '--write']);
      expect(jira.fields('ABC-10')['assignee'], {'name': 'anna'});
      for (final dir in [_de, _en]) {
        final file = File('${repo.path}/$dir/$_annaNew');
        file.writeAsStringSync(
          file.readAsStringSync().replaceFirst(
            RegExp(r'Lead:(\s*)\| Anna'),
            'Lead: | offen',
          ),
        );
      }
      final (code, out) = await _run(['push', '--write']);
      expect(code, 0, reason: out);
      expect(jira.fields('ABC-10')['assignee'], isNull);
    });

    test('pull --write reports a copy without the row', () async {
      await _run(['push', '--write']);
      final en = File('${repo.path}/$_en/$_annaNew');
      en.writeAsStringSync(
        en.readAsStringSync().replaceFirst(RegExp(r'\|\s*Sprint:.*\n'), ''),
      );
      jira.setSprint('ABC-10', 55, 'Sprint ABC-2026-51/52');
      final (code, out) = await _run(['pull', '--write']);
      expect(code, 0, reason: out);
      expect(out, contains('has no row "Sprint:"'));
      expect(out, contains('✓ took over sprint into 1 file(s)'));
    });

    test('push moves the Jira status along the workflow', () async {
      await _run(['push', '--write']);
      for (final dir in [_de, _en]) {
        final file = File('${repo.path}/$dir/$_annaNew');
        file.writeAsStringSync(
          file.readAsStringSync().replaceFirst(
            RegExp(r'Status:(\s*)\| Entwurf'),
            'Status: | done',
          ),
        );
      }
      final (code, out) = await _run(['push', '--write']);
      expect(code, 0, reason: out);
      expect(jira.fields('ABC-10')['status'], {'name': 'Done'});
    });

    test('a story made in Jira is linked once its file exists', () async {
      final (_, pull) = await _run(['pull']);
      expect(pull, contains('new in Jira'));
      expect(pull, contains('summary: MM | Carla plant Läufe'));
      expect(pull, contains('> Carla braucht einen Plan.'));

      File('${repo.path}/$_de/abc-9-carla-plans-runs.md').writeAsStringSync(
        '# ABC-9: MM | Carla plant Läufe\n\n## Story\n\n> Carla braucht '
        'einen Plan.\n\n## Status\n\n| Feld | Wert |\n| ---: | --- |\n'
        '| Jira: | [ABC-9](${jira.url}/browse/ABC-9) |\n',
      );
      final (_, status) = await _run(['status']);
      expect(status, matches(RegExp(r'not linked yet\s+ABC-9')));

      final (code, out) = await _run([
        'push',
        '--resolved',
        'abc-9-carla-plans-runs.md',
        '--write',
      ]);
      expect(code, 0, reason: out);
      expect(
        jira.properties['ABC-9']!['path'],
        '$_de/abc-9-carla-plans-runs.md',
      );
    });

    test('an issue linked by its key gets the label of the repo', () async {
      jira.fields('ABC-7')['labels'] = <String>[];
      final (code, out) = await _run(['push', '--resolved', _ben, '--write']);
      expect(code, 0, reason: out);
      expect(jira.fields('ABC-7')['labels'], ['sample_pm']);
    });

    test('says what to do when the token is missing or rejected', () async {
      final (code, out) = await _run(['status'], token: null);
      expect(code, 1);
      expect(out, contains('✗ JIRA_TOKEN is not set'));

      final (code2, out2) = await _run(['status'], token: 'wrong');
      expect(code2, 1);
      expect(out2, contains('✗ Jira rejected the token (401)'));
    });

    test('says when an option misses its value', () async {
      final (code, out) = await _run(['push', '--write', '--resolved']);
      expect(code, 1);
      expect(out, contains('✗ --resolved needs a value.'));
    });

    test('says what to do when jira.jsonc is missing', () async {
      File('${repo.path}/jira.jsonc').deleteSync();
      final (code, out) = await _run(['status']);
      expect(code, 1);
      expect(out, contains('jira.jsonc is missing'));
    });
  });
}
