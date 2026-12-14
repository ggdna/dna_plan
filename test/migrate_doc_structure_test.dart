// @license
// Copyright (c) ggdna
//
// Use of this source code is governed by terms that can be
// found in the LICENSE file in the root of this package.

import 'dart:io';

import 'package:test/test.dart';

// Runs tool/migrate_doc_structure.dart against a copy of the sample PM repo
// in test/sample_folder/migrate_doc_structure/pm_repo. The sample keeps
// decisions, topics and ux in a `concepts` folder: in a quarter that is in
// `pm/en` already and in an old quarter in `doc`.

const _sample = 'test/sample_folder/migrate_doc_structure/pm_repo';
final _tool = File('tool/migrate_doc_structure.dart').absolute.path;

// .............................................................................
void main() {
  late Directory root;

  setUp(() {
    root = Directory.systemTemp.createTempSync('migrate_doc_structure_');
    for (final f in Directory(_sample).listSync(recursive: true)) {
      if (f is! File) continue;
      final rel = f.path.substring(_sample.length + 1);
      final target = File('${root.path}/$rel')
        ..parent.createSync(recursive: true);
      f.copySync(target.path);
    }
    _git(root, ['init', '-q']);
    _git(root, ['add', '-A']);
  });

  tearDown(() => root.deleteSync(recursive: true));

  String read(String rel) => File('${root.path}/$rel').readAsStringSync();
  bool exists(String rel) => File('${root.path}/$rel').existsSync();

  group('migrate_doc_structure', () {
    test('moves decisions, topics and ux out of concepts', () {
      final result = _run(root);
      expect(result.exitCode, 0, reason: '${result.stdout}${result.stderr}');

      const q4 = 'pm/en/2026-Q4';
      expect(exists('$q4/decisions/000-index.md'), isTrue);
      expect(exists('$q4/decisions/design-001.md'), isTrue);
      expect(exists('$q4/topics/timing.md'), isTrue);
      expect(exists('$q4/ux/result-list.md'), isTrue);
      expect(exists('pm/en/2026-Q3/topics/races.md'), isTrue);

      // Other folders of concepts stay where they are
      expect(exists('$q4/concepts/notes/notes.md'), isTrue);
      expect(
        Directory('${root.path}/$q4/concepts/decisions').existsSync(),
        isFalse,
      );
      expect(Directory('${root.path}/doc').existsSync(), isFalse);

      // Links follow the files
      expect(
        read('$q4/plan.md'),
        contains(
          '[design-001](decisions/design-001.md) and '
          '[timing](topics/timing.md)',
        ),
      );
      expect(
        read('$q4/decisions/design-001.md'),
        contains('[timing](../topics/timing.md) and the [plan](../plan.md)'),
      );
      expect(
        read('$q4/topics/timing.md'),
        contains('[races](../../2026-Q3/topics/races.md)'),
      );
      expect(read('README.md'), contains('(pm/en/2026-Q4/topics/timing.md)'));

      // The user stories become the epics
      expect(exists('$q4/epics/000-index.md'), isTrue);
      expect(exists('$q4/epics/001-anna-sees-the-results.md'), isTrue);
      expect(Directory('${root.path}/$q4/stories').existsSync(), isFalse);
      expect(
        read('$q4/plan.md'),
        contains('[001](epics/001-anna-sees-the-results.md)'),
      );
      expect(
        read('$q4/epics/001-anna-sees-the-results.md'),
        contains('[plan](../plan.md)'),
      );

      // A link to a folder that stays keeps its target
      expect(read('README.md'), contains('[pm/en](pm/en)'));
    });

    test('changes nothing on a second run', () {
      expect(_run(root).exitCode, 0);
      final second = _run(root);
      expect(second.exitCode, 0);
      expect(second.stdout, contains('has the new structure already'));
    });

    test('changes nothing on a dry run', () {
      final result = _run(root, ['--dry-run']);
      expect(result.exitCode, 0);
      expect(
        result.stdout,
        contains(
          'pm/en/2026-Q4/concepts/ux/result-list.md -> '
          'pm/en/2026-Q4/ux/result-list.md',
        ),
      );
      expect(exists('pm/en/2026-Q4/concepts/ux/result-list.md'), isTrue);
    });
  });
}

// .............................................................................
ProcessResult _run(Directory root, [List<String> args = const []]) =>
    Process.runSync(Platform.resolvedExecutable, [
      'run',
      _tool,
      '--pm',
      ...args,
    ], workingDirectory: root.path);

void _git(Directory root, List<String> args) {
  final result = Process.runSync('git', args, workingDirectory: root.path);
  if (result.exitCode != 0) throw StateError('${result.stderr}');
}
