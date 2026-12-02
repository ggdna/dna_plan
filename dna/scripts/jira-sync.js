#!/usr/bin/env node

/**
 * @license
 * Copyright (c) dnaCopyrightHolder
 *
 * Use of this source code is governed by terms that can be
 * found in the LICENSE file in the root of this package.
 */

// Syncs the user stories of a PM repo with Jira, in both directions.
// Only stories go to Jira; tickets stay in the repo.
//
// Usage: node scripts/jira-sync.js <command> [files...] [options]
//
//   status            what is new, changed or in conflict; changes nothing
//   pull              shows what changed in Jira and the stories that exist
//                     only in Jira; --write takes over sprint and lead
//   push [files]      creates and updates the stories in Jira; without
//                     files every story that is new or changed in the repo;
//                     --write sends it, --resolved <file> marks a story
//                     whose Jira changes were worked into the file
//
// Options: --repo <dir> (default: the current directory), --write,
// --resolved <file> (repeatable). The settings are in jira.jsonc at the
// root of the repo, the token in the environment variable JIRA_TOKEN.

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// .............................................................................
// Command line

function parseArgs(argv) {
  const args = { command: argv[0], files: [], resolved: [], write: false };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--write') args.write = true;
    else if (a === '--repo') args.repo = value(argv, i++);
    else if (a === '--resolved') args.resolved.push(value(argv, i++));
    else if (a.startsWith('--')) fail(`Unknown option ${a}.`);
    else args.files.push(a);
  }
  return args;
}

function value(argv, i) {
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) fail(`${argv[i]} needs a value.`);
  return v;
}

function escapeRe(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fail(message) {
  const error = new Error(message);
  error.isUserError = true;
  throw error;
}

// .............................................................................
// Settings

const defaults = {
  issueType: 'Story',
  language: null,
  sprint: null,
  repoBranch: 'main',
  fields: { acceptanceCriteria: null, sprint: null, estimate: null },
  sections: {
    status: 'Status',
    acceptanceCriteria: 'Acceptance criteria',
    description: ['Story', 'Not yet', 'Tickets', 'Contributes to', 'Questions'],
  },
  statusFields: {
    jira: 'Jira',
    status: 'Status',
    sprint: 'Sprint',
    lead: 'Lead',
    estimate: 'Estimate',
  },
  statuses: {},
  footer: 'Source: {link} in the project management repo.',
};

// Reads JSON with // and /* */ comments and trailing commas
function parseJsonc(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === '\\') out += text[++i];
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2) + 1;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}

function loadConfig(root) {
  const file = path.join(root, 'jira.jsonc');
  if (!fs.existsSync(file))
    fail(
      `${file} is missing. Create it as the Jira sync guide ` +
        '(doc/en/guides/jira-sync-guide.md) says.',
    );
  const own = parseJsonc(fs.readFileSync(file, 'utf8'));
  const config = {
    ...defaults,
    ...own,
    fields: { ...defaults.fields, ...own.fields },
    sections: { ...defaults.sections, ...own.sections },
    statusFields: { ...defaults.statusFields, ...own.statusFields },
  };
  for (const key of ['baseUrl', 'project', 'label', 'repoUrl'])
    if (!config[key]) fail(`jira.jsonc: "${key}" is missing.`);
  if (process.env.JIRA_URL) config.baseUrl = process.env.JIRA_URL;
  config.baseUrl = config.baseUrl.replace(/\/+$/, '');
  return config;
}

// .............................................................................
// The repo

function languages(root) {
  const pm = path.join(root, 'pm');
  if (!fs.existsSync(pm)) fail(`${root} has no pm folder; is it a PM repo?`);
  return fs
    .readdirSync(pm)
    .filter((d) => fs.statSync(path.join(pm, d)).isDirectory());
}

function currentQuarter(root, lang) {
  const dir = path.join(root, 'pm', lang);
  const quarters = fs
    .readdirSync(dir)
    .filter((d) => /^\d{4}-Q[1-4]$/.test(d))
    .sort();
  if (!quarters.length) fail(`pm/${lang} has no quarter folder.`);
  return quarters[quarters.length - 1];
}

function posix(p) {
  return p.split(path.sep).join('/');
}

class Repo {
  constructor(root, config) {
    this.root = root;
    this.config = config;
    this.langs = languages(root);
    this.lang = config.language ?? this.langs[0];
    if (!this.langs.includes(this.lang))
      fail(`jira.jsonc: language "${this.lang}" has no folder pm/${this.lang}.`);
    this.quarter = currentQuarter(root, this.lang);
  }

  storiesDir(lang = this.lang) {
    return posix(path.join('pm', lang, this.quarter, 'stories'));
  }

  stories() {
    const dir = path.join(this.root, this.storiesDir());
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md') && !f.startsWith('000-'))
      .sort()
      .map((f) => this.readStory(`${this.storiesDir()}/${f}`));
  }

  readStory(file) {
    const text = fs.readFileSync(path.join(this.root, file), 'utf8');
    return parseStory(file, text, this.config);
  }

  copies(basename) {
    return this.langs
      .map((lang) => `${this.storiesDir(lang)}/${basename}`)
      .filter((f) => fs.existsSync(path.join(this.root, f)));
  }

  read(file) {
    return fs.readFileSync(path.join(this.root, file), 'utf8');
  }

  write(file, text) {
    fs.writeFileSync(path.join(this.root, file), text);
  }

  // The markdown files that may link a story: the current quarter of
  // every language and the READMEs; older quarters are never changed
  markdownFiles() {
    const out = [];
    const walk = (dir) => {
      if (!fs.existsSync(path.join(this.root, dir))) return;
      for (const e of fs.readdirSync(path.join(this.root, dir), {
        withFileTypes: true,
      })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(rel);
        else if (e.name.endsWith('.md')) out.push(rel);
      }
    };
    for (const lang of this.langs) walk(`pm/${lang}/${this.quarter}`);
    for (const f of fs.readdirSync(this.root))
      if (/^README(\.[a-z]+)?\.md$/.test(f)) out.push(f);
    return out;
  }

  // The Jira name of each person, from team/people.md
  people(lang = this.lang) {
    const file = path.join(this.root, 'pm', lang, this.quarter, 'team', 'people.md');
    const map = {};
    if (!fs.existsSync(file)) return map;
    let name = null;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const h = line.match(/^## (.+?)\s*$/);
      if (h) name = h[1];
      const j = line.match(/^- Jira:\s*(\S+)/);
      if (j && name) map[name] = j[1];
    }
    return map;
  }

  link(file, target = path.posix.basename(file)) {
    if (/^[a-z]+:/i.test(target)) return target;
    const rel = target.split('#')[0];
    if (!rel) return null;
    const abs = path.posix.normalize(
      path.posix.join(path.posix.dirname(file), rel),
    );
    const { repoUrl, repoBranch } = this.config;
    if (/dev\.azure\.com|visualstudio\.com/.test(repoUrl))
      return `${repoUrl}?path=/${abs}&version=GB${repoBranch}&_a=preview`;
    return `${repoUrl.replace(/\.git$/, '')}/blob/${repoBranch}/${abs}`;
  }
}

// .............................................................................
// Stories

function parseStory(file, text, config) {
  const lines = text.split(/\r?\n/);
  const head = (lines[0] ?? '').match(/^# ([^:]+): (.*)$/);
  if (!head)
    fail(`${file}: the first line must be "# <number>: <title>", it is "${lines[0]}".`);
  const sections = {};
  let current = null;
  for (const line of lines.slice(1)) {
    const h = line.match(/^## (.*?)\s*$/);
    if (h) {
      current = h[1];
      sections[current] = [];
    } else if (current) sections[current].push(line);
  }
  for (const k of Object.keys(sections))
    sections[k] = sections[k].join('\n').trim();
  const status = statusTable(sections[config.sections.status] ?? '');
  const jiraValue = status[config.statusFields.jira] ?? '';
  const key = jiraValue.match(new RegExp(`\\b${config.project}-\\d+\\b`))?.[0] ?? null;
  return {
    file,
    basename: path.posix.basename(file),
    number: head[1],
    title: head[2],
    sections,
    status,
    key,
    text,
  };
}

function statusTable(md) {
  const fields = {};
  for (const line of md.split('\n')) {
    const m = line.match(/^\|\s*([^|]+?):\s*\|\s*(.*?)\s*\|\s*$/);
    if (m) fields[m[1]] = m[2];
  }
  return fields;
}

// Sets a row of the status table; null when the table has no such row
function setStatusField(text, field, value) {
  const re = new RegExp(
    `^(\\|\\s*${escapeRe(field)}:\\s*\\|\\s*)(.*?)(\\s*\\|\\s*)$`,
    'm',
  );
  if (!re.test(text)) return null;
  return text.replace(re, (_, a, _old, c) => `${a}${value}${c}`);
}

function hash(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
}

// .............................................................................
// Markdown to Jira wiki markup

function inline(md, link) {
  return md
    .replace(/\\\|/g, '&#124;')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, target) => {
      const url = link(target);
      return url ? `[${text.replace(/\|/g, '-')}|${url}]` : text;
    })
    .replace(/`([^`]+)`/g, '{{$1}}')
    .replace(/\*\*([^*]+)\*\*/g, '*$1*');
}

// One line per paragraph, list item or table row
function blocks(md) {
  const out = [];
  for (const line of md.split('\n')) {
    const starts =
      /^\s*([-*]|\d+\.) /.test(line) ||
      /^\s*[|>]/.test(line) ||
      line.trim() === '' ||
      out.length === 0 ||
      out[out.length - 1].trim() === '';
    if (starts) out.push(line);
    else out[out.length - 1] += ' ' + line.trim();
  }
  return out;
}

function toWiki(md, link) {
  const out = [];
  let quote = null;
  const flushQuote = () => {
    if (quote !== null) out.push(`{quote}${inline(quote, link)}{quote}`);
    quote = null;
  };
  for (const line of blocks(md)) {
    const q = line.match(/^>\s?(.*)$/);
    if (q) {
      quote = quote === null ? q[1] : `${quote} ${q[1]}`;
      continue;
    }
    flushQuote();
    if (line.trim() === '') {
      out.push('');
      continue;
    }
    const item = line.match(/^(\s*)(?:[-*]|\d+\.) (\[([ xX])\] )?(.*)$/);
    if (item) {
      const depth = Math.floor(item[1].length / 2) + 1;
      const box = item[2] ? (item[3] === ' ' ? '☐ ' : '☑ ') : '';
      out.push(`${'*'.repeat(depth)} ${box}${inline(item[4], link)}`);
      continue;
    }
    if (/^\s*\|/.test(line)) {
      if (/^\s*\|[\s|:-]+\|\s*$/.test(line)) continue;
      const cells = line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split(/(?<!\\)\|/)
        .map((c) => inline(c.trim(), link) || ' ');
      const header = !out.length || !out[out.length - 1].startsWith('|');
      out.push(header ? `||${cells.join('||')}||` : `|${cells.join('|')}|`);
      continue;
    }
    out.push(inline(line.trim(), link));
  }
  flushQuote();
  return out.join('\n').trim();
}

// .............................................................................
// Jira text back to Markdown, as a draft for the person who works it in

function wikiToMarkdown(wiki) {
  return wiki
    .replace(/^h([1-6])\.\s*/gm, (_, n) => `${'#'.repeat(Number(n))} `)
    .replace(/\{quote\}([\s\S]*?)\{quote\}/g, (_, t) =>
      t
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n'),
    )
    .replace(/^(\*+) /gm, (_, s) => `${'  '.repeat(s.length - 1)}- `)
    .replace(/^(\s*- )☐ /gm, '$1[ ] ')
    .replace(/^(\s*- )☑ /gm, '$1[x] ')
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '[$1]($2)')
    .replace(/\{\{([^}]+)\}\}/g, '`$1`')
    .replace(/^\|\|(.*)\|\|\s*$/gm, (_, h) => {
      const cells = h.split('||');
      return `| ${cells.join(' | ')} |\n|${cells.map(() => ' --- |').join('')}`;
    })
    .replace(/&#124;/g, '\\|');
}

function htmlToMarkdown(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n${'#'.repeat(Number(n))} ${t}\n`)
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => `\n> ${t.trim()}\n`)
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(code|tt)>([\s\S]*?)<\/\1>/gi, '`$2`')
    .replace(/<\/(p|div|ul|ol|tr|table)>/gi, '\n')
    .replace(/<t[hd][^>]*>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function toMarkdown(text) {
  if (!text) return '';
  return /^\s*</.test(text) ? htmlToMarkdown(text) : wikiToMarkdown(text);
}

// .............................................................................
// Jira

class Jira {
  constructor(config) {
    this.config = config;
    this.token = process.env.JIRA_TOKEN;
    if (!this.token)
      fail(
        'JIRA_TOKEN is not set. Create a personal access token in Jira ' +
          '(profile → Personal Access Tokens) and set it, see ' +
          'doc/en/guides/jira-sync-guide.md.',
      );
  }

  async call(method, route, body) {
    const url = `${this.config.baseUrl}/rest/api/2${route}`;
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      fail(`Jira at ${this.config.baseUrl} is not reachable: ${e.message}. Check baseUrl in jira.jsonc and the network.`);
    }
    const text = await res.text();
    if (res.status === 401)
      fail('Jira rejected the token (401). Create a new personal access token and set JIRA_TOKEN.');
    if (res.status === 404 && method === 'GET') return null;
    if (!res.ok)
      fail(`Jira answered ${method} ${route} with ${res.status}: ${text.slice(0, 400)}`);
    return text ? JSON.parse(text) : null;
  }

  fieldList() {
    const f = this.config.fields;
    return ['summary', 'description', 'status', 'assignee', 'labels', f.acceptanceCriteria, f.sprint]
      .filter(Boolean)
      .join(',');
  }

  async issue(key) {
    return this.call('GET', `/issue/${key}?fields=${this.fieldList()}`);
  }

  async labelled() {
    const jql = `project = "${this.config.project}" AND labels = "${this.config.label}" ORDER BY key`;
    const out = [];
    for (let start = 0; ; start += 100) {
      const page = await this.call(
        'GET',
        `/search?jql=${encodeURIComponent(jql)}&startAt=${start}&maxResults=100&fields=${this.fieldList()}`,
      );
      out.push(...page.issues);
      if (start + page.issues.length >= page.total || !page.issues.length) break;
    }
    return out;
  }

  async property(key) {
    const p = await this.call('GET', `/issue/${key}/properties/pmRepo`);
    return p?.value ?? null;
  }

  async setProperty(key, value) {
    await this.call('PUT', `/issue/${key}/properties/pmRepo`, value);
  }

  // Walks the issue along the statuses of path, one transition each;
  // false when a step is not offered
  async transitionTo(key, path) {
    const issue = await this.call('GET', `/issue/${key}?fields=status`);
    const current = issue.fields.status.name;
    const at = path.lastIndexOf(current);
    if (at === path.length - 1) return true;
    for (const target of path.slice(at + 1)) {
      const { transitions } = await this.call('GET', `/issue/${key}/transitions`);
      const t = transitions.find((x) => x.to.name === target);
      if (!t) return false;
      await this.call('POST', `/issue/${key}/transitions`, { transition: { id: t.id } });
    }
    return true;
  }
}

// What the sync compares on the Jira side
function jiraSnapshot(issue, config) {
  const f = issue.fields;
  const sprints = (config.fields.sprint ? f[config.fields.sprint] ?? [] : []).map((s) => {
    if (typeof s === 'object') return { id: s.id, name: s.name };
    return {
      id: Number(s.match(/id=(\d+)/)?.[1]),
      name: s.match(/name=([^,\]]*)/)?.[1],
    };
  });
  return {
    summary: f.summary ?? '',
    status: f.status?.name ?? '',
    assignee: f.assignee?.name ?? f.assignee?.accountId ?? null,
    sprint: sprints.length ? sprints[sprints.length - 1] : null,
    description: hash(f.description ?? ''),
    acceptanceCriteria: config.fields.acceptanceCriteria
      ? hash(f[config.fields.acceptanceCriteria] ?? '')
      : null,
  };
}

// The hash of a snapshot: a sprint counts by its id, so a renamed or
// started sprint changes nothing
function snapshotHash(snapshot) {
  return hash({ ...snapshot, sprint: snapshot.sprint?.id ?? null });
}

// .............................................................................
// Building the issue fields from a story

function issueFields(repo, story) {
  const { config } = repo;
  const link = (target) => repo.link(story.file, target);
  const description = [];
  for (const name of config.sections.description) {
    const md = story.sections[name];
    if (md) description.push(`h2. ${name}`, '', toWiki(md, link), '');
  }
  description.push(
    '----',
    config.footer.replace('{link}', `[${story.basename}|${repo.link(story.file)}]`),
  );
  const fields = {
    summary: story.title,
    description: description.join('\n'),
  };
  const ac = story.sections[config.sections.acceptanceCriteria];
  if (config.fields.acceptanceCriteria) fields[config.fields.acceptanceCriteria] = toWiki(ac ?? '', link);
  else if (ac) fields.description = `h2. ${config.sections.acceptanceCriteria}\n\n${toWiki(ac, link)}\n\n${fields.description}`;
  // No lead clears the assignee; a lead without a Jira name leaves it
  const lead = leadName(story, config);
  const jiraName = lead && repo.people()[lead];
  if (jiraName) fields.assignee = { name: jiraName };
  else if (!lead) fields.assignee = null;
  if (config.fields.estimate) {
    const n = parseFloat((story.status[config.statusFields.estimate] ?? '').replace(',', '.'));
    if (!Number.isNaN(n)) fields[config.fields.estimate] = n;
  }
  return fields;
}

function leadName(story, config) {
  const v = (story.status[config.statusFields.lead] ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  return v && !/^(offen|open|n\. ?n\.|-)$/i.test(v) ? v : null;
}

// The Jira statuses to walk to for the status of the story: one status,
// or a path when Jira offers no direct transition
function targetStatus(story, config) {
  const value = story.status[config.statusFields.status];
  const target = value ? config.statuses[value] : null;
  if (!target) return null;
  return Array.isArray(target) ? target : [target];
}

// .............................................................................
// Comparing both sides

async function compare(repo, jira) {
  const stories = repo.stories();
  const issues = await jira.labelled();
  const byKey = new Map(issues.map((i) => [i.key, i]));
  // One round trip for all keyed stories, not one after the other
  const keyed = stories.filter((s) => s.key);
  const fetched = await Promise.all(
    keyed.map(async (s) => ({
      issue: byKey.get(s.key) ?? (await jira.issue(s.key)),
      prop: await jira.property(s.key),
    })),
  );
  const byStory = new Map(keyed.map((s, i) => [s, fetched[i]]));
  const result = [];
  for (const story of stories) {
    if (!story.key) {
      result.push({ state: 'new in repo', story });
      continue;
    }
    const { issue, prop } = byStory.get(story);
    byKey.delete(story.key);
    if (!issue) {
      result.push({ state: 'missing in Jira', story });
      continue;
    }
    const snapshot = jiraSnapshot(issue, repo.config);
    const repoChanged = !prop || prop.repoHash !== hash(story.text);
    const jiraChanged = !prop || prop.jiraHash !== snapshotHash(snapshot);
    const state = !prop
      ? 'not linked yet'
      : repoChanged && jiraChanged
        ? 'conflict'
        : repoChanged
          ? 'changed in repo'
          : jiraChanged
            ? 'changed in Jira'
            : 'in sync';
    result.push({ state, story, issue, prop, snapshot });
  }
  for (const issue of byKey.values())
    result.push({ state: 'new in Jira', issue, snapshot: jiraSnapshot(issue, repo.config) });
  return result;
}

function describe(entry) {
  const name = entry.story ? entry.story.basename : entry.issue.key;
  const key = entry.story?.key ?? entry.issue?.key ?? entry.story?.number ?? '—';
  return `${entry.state.padEnd(16)} ${key.padEnd(10)} ${name}`;
}

// .............................................................................
// status

async function status(repo, jira) {
  const entries = await compare(repo, jira);
  if (!entries.length) console.log('No stories in the repo and none in Jira.');
  for (const e of entries) console.log(describe(e));
  return entries;
}

// .............................................................................
// pull

function changesInJira(entry, config) {
  const before = entry.prop?.jira ?? {};
  const now = entry.snapshot;
  const changes = [];
  for (const k of ['summary', 'status', 'assignee']) if (before[k] !== now[k]) changes.push(k);
  if ((before.sprint?.id ?? null) !== (now.sprint?.id ?? null)) changes.push('sprint');
  if (before.description !== now.description) changes.push('description');
  if (config.fields.acceptanceCriteria && before.acceptanceCriteria !== now.acceptanceCriteria)
    changes.push('acceptanceCriteria');
  return changes;
}

function sprintName(sprint) {
  return sprint?.name?.replace(/^Sprint\s+/i, '') ?? null;
}

function printIssueText(issue, config, parts) {
  const f = issue.fields;
  if (parts.includes('description')) {
    console.log('  --- description in Jira, as Markdown:');
    console.log(indent(toMarkdown(f.description ?? '')));
  }
  if (parts.includes('acceptanceCriteria') && config.fields.acceptanceCriteria) {
    console.log(`  --- ${config.sections.acceptanceCriteria} in Jira, as Markdown:`);
    console.log(indent(toMarkdown(f[config.fields.acceptanceCriteria] ?? '')));
  }
}

function indent(text) {
  return text
    .split('\n')
    .map((l) => `    ${l}`)
    .join('\n');
}

async function pull(repo, jira, write) {
  const entries = await compare(repo, jira);
  const { config } = repo;
  const relevant = entries.filter((e) =>
    ['changed in Jira', 'conflict', 'new in Jira', 'not linked yet'].includes(e.state),
  );
  if (!relevant.length) console.log('Nothing changed in Jira.');
  const reverse = Object.fromEntries(Object.entries(repo.people()).map(([n, j]) => [j, n]));
  for (const e of relevant) {
    console.log(`\n${describe(e)}`);
    if (e.state === 'new in Jira' || e.state === 'not linked yet') {
      const f = e.issue.fields;
      console.log(`  summary: ${f.summary}`);
      console.log(`  status: ${f.status?.name}, assignee: ${e.snapshot.assignee ?? '—'}, sprint: ${sprintName(e.snapshot.sprint) ?? '—'}`);
      printIssueText(e.issue, config, ['description', 'acceptanceCriteria']);
      continue;
    }
    const changes = changesInJira(e, config);
    for (const c of changes.filter((c) => ['summary', 'status', 'assignee', 'sprint'].includes(c))) {
      const before = c === 'sprint' ? sprintName(e.prop.jira?.sprint) : e.prop.jira?.[c];
      const now = c === 'sprint' ? sprintName(e.snapshot.sprint) : e.snapshot[c];
      console.log(`  ${c}: ${before ?? '—'} → ${now ?? '—'}`);
    }
    printIssueText(e.issue, config, changes);
    if (!write) continue;
    const updates = {};
    if (changes.includes('sprint') && e.snapshot.sprint) updates.sprint = sprintName(e.snapshot.sprint);
    if (changes.includes('assignee') && e.snapshot.assignee && reverse[e.snapshot.assignee])
      updates.lead = reverse[e.snapshot.assignee];
    if (!Object.keys(updates).length) continue;
    let written = 0;
    for (const file of repo.copies(e.story.basename)) {
      const before = repo.read(file);
      let text = before;
      const set = (field, value) => {
        const next = setStatusField(text, field, value);
        if (next === null) console.log(`  ✗ ${file} has no row "${field}:" in its status table`);
        else text = next;
      };
      if (updates.sprint) {
        const old = statusTable(text)[config.statusFields.sprint] ?? '';
        const rest = old.includes(',') ? old.slice(old.indexOf(',')) : '';
        set(config.statusFields.sprint, `${updates.sprint}${rest}`);
      }
      if (updates.lead) set(config.statusFields.lead, updates.lead);
      if (text === before) continue;
      repo.write(file, text);
      written++;
    }
    console.log(`  ✓ took over ${Object.keys(updates).join(' and ')} into ${written} file(s)`);
  }
  if (relevant.length)
    console.log(
      '\nWork the remaining changes into every language copy of the story, then push it with ' +
        '--resolved <file>.',
    );
  return entries;
}

// .............................................................................
// push

// Gives a new story the number Jira gave it: file name, title line, field
// Jira and every link to it, in every language
function renumber(repo, story, key) {
  const { config } = repo;
  const slug = story.basename.replace(/^[^-]+-/, '');
  const newBase = `${key.toLowerCase()}-${slug}`;
  const browse = `${config.baseUrl}/browse/${key}`;
  for (const file of repo.copies(story.basename)) {
    let text = repo.read(file);
    text = text.replace(/^# [^:]+: /, `# ${key}: `);
    text = setStatusField(text, config.statusFields.jira, `[${key}](${browse})`) ?? text;
    repo.write(file, text);
    fs.renameSync(path.join(repo.root, file), path.join(repo.root, path.posix.dirname(file), newBase));
  }
  const num = escapeRe(story.number);
  const old = escapeRe(story.basename);
  for (const file of repo.markdownFiles()) {
    const text = repo.read(file);
    if (!text.includes(story.basename)) continue;
    const next = text
      .replace(new RegExp(`\\[${num}\\]\\(([^)]*)${old}`, 'g'), `[${key}]($1${newBase}`)
      .replace(
        new RegExp(`^\\|(\\s*)${num}(\\s*)\\| (\\[.*\\]\\([^)]*${old})`, 'gm'),
        `|$1${key}$2| $3`,
      )
      .replaceAll(story.basename, newBase);
    repo.write(file, next);
  }
  return `${repo.storiesDir()}/${newBase}`;
}

async function sendStory(repo, jira, story, issueKey) {
  const { config } = repo;
  const fields = issueFields(repo, story);
  await jira.call('PUT', `/issue/${issueKey}`, { fields });
  const target = targetStatus(story, config);
  let note = '';
  if (target && !(await jira.transitionTo(issueKey, target)))
    note =
      ` (Jira offers no way to "${target[target.length - 1]}"; move it in ` +
      'Jira, or give its path in "statuses" of jira.jsonc)';
  await jira.call('POST', `/issue/${issueKey}/remotelink`, {
    globalId: `pm-repo:${config.label}:${issueKey}`,
    object: { url: repo.link(story.file), title: `${config.label}: ${story.basename}` },
  });
  const issue = await jira.issue(issueKey);
  const snapshot = jiraSnapshot(issue, config);
  await jira.setProperty(issueKey, {
    repo: config.repoUrl,
    path: story.file,
    repoHash: hash(repo.read(story.file)),
    jiraHash: snapshotHash(snapshot),
    jira: snapshot,
    syncedAt: new Date().toISOString(),
  });
  return note;
}

async function push(repo, jira, args) {
  const entries = await compare(repo, jira);
  const { config } = repo;
  const wanted = args.files.map((f) => path.posix.basename(posix(f)));
  const resolved = args.resolved.map((f) => path.posix.basename(posix(f)));
  // Named files and resolved stories only; without any, everything that
  // is new or changed in the repo
  const named = [...wanted, ...resolved];
  const selected = entries.filter((e) => {
    if (!e.story) return false;
    if (named.length) return named.includes(e.story.basename);
    return ['new in repo', 'changed in repo'].includes(e.state);
  });
  for (const w of named)
    if (!entries.some((e) => e.story?.basename === w)) fail(`${w} is not a story of ${repo.storiesDir()}.`);
  if (!selected.length) {
    console.log('Nothing to push.');
    return entries;
  }
  let blocked = false;
  for (const e of selected) {
    const isResolved = resolved.includes(e.story.basename);
    const needsResolve = ['conflict', 'changed in Jira', 'not linked yet'].includes(e.state);
    if (needsResolve && !isResolved) {
      console.log(`✗ ${describe(e)} — work in the changes from Jira first (pull), then push with --resolved`);
      blocked = true;
      continue;
    }
    if (e.state === 'missing in Jira') {
      console.log(`✗ ${describe(e)} — the issue does not exist; check the field ${config.statusFields.jira}`);
      blocked = true;
      continue;
    }
    if (e.state === 'in sync' && !isResolved) {
      console.log(`  ${describe(e)} — nothing to send`);
      continue;
    }
    const action = e.state === 'new in repo' ? 'create' : 'update';
    if (!args.write) {
      console.log(`→ ${action} ${describe(e)}`);
      continue;
    }
    let story = e.story;
    let key = story.key;
    if (action === 'create') {
      const fields = {
        project: { key: config.project },
        issuetype: { name: config.issueType },
        summary: story.title,
        labels: [config.label],
      };
      if (config.sprint && config.fields.sprint) fields[config.fields.sprint] = config.sprint;
      key = (await jira.call('POST', '/issue', { fields })).key;
      const file = renumber(repo, story, key);
      story = repo.readStory(file);
    } else {
      const labels = e.issue.fields.labels;
      if (labels && !labels.includes(config.label))
        await jira.call('PUT', `/issue/${key}`, { update: { labels: [{ add: config.label }] } });
    }
    const note = await sendStory(repo, jira, story, key);
    console.log(`✓ ${action === 'create' ? 'created' : 'updated'} ${key} ${story.basename}${note}`);
  }
  if (!args.write) console.log('\nDry run. Add --write to send it.');
  if (blocked) process.exitCode = 1;
  return entries;
}

// .............................................................................
// Main

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!['status', 'pull', 'push'].includes(args.command))
    fail('Usage: node scripts/jira-sync.js status | pull [--write] | push [files] [--resolved <file>] [--write]');
  const root = path.resolve(args.repo ?? '.');
  const config = loadConfig(root);
  const repo = new Repo(root, config);
  const jira = new Jira(config);
  if (args.command === 'status') await status(repo, jira);
  if (args.command === 'pull') await pull(repo, jira, args.write);
  if (args.command === 'push') await push(repo, jira, args);
}

main().catch((e) => {
  console.error(e.isUserError ? `✗ ${e.message}` : e.stack);
  process.exitCode = 1;
});
