import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const promptPath = '.codex-suggestion-prompt.md';
const [command, patchPath] = process.argv.slice(2);

function git(...args) {
  return execFileSync('git', args, { maxBuffer: 48 * 1024 * 1024 });
}

function appendOutput(key, value) {
  appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n');
}

function checkStaged() {
  const paths = git('diff', '--cached', '--no-renames', '--name-only', '-z').toString().split('\0').filter(Boolean);
  if (paths.some(path => !path.startsWith('public/'))) {
    throw new Error('A game suggestion may only change files in public/.');
  }
  if (git('ls-files', '--stage', '-z', '--', 'public').toString().split('\0')
    .some(entry => entry && !entry.startsWith('100644 ') && !entry.startsWith('100755 '))) {
    throw new Error('The published game may only contain regular files.');
  }
  git('diff', '--cached', '--check');
  return paths.length > 0;
}

function prepare() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const issue = event.issue;
  if (!issue || issue.title !== 'Game improvement suggestion' ||
      issue.user.id !== event.repository.owner.id || event.action !== 'opened') {
    throw new Error('A new issue from the repository owner is required.');
  }
  const suggestion = typeof issue.body === 'string' ? issue.body.replace(/\r\n/g, '\n').trim() : '';
  if (!suggestion || suggestion.length > 1000) throw new Error('Enter a suggestion from 1 to 1000 characters.');

  const applied = git('log', '-1', '--format=%H', '--grep=^Game-Suggestion: #' + issue.number + '$').toString().trim();
  appendOutput('pending', applied ? 'false' : 'true');
  if (applied) {
    console.log('This suggestion already has a commit: ' + applied);
    return;
  }
  if (process.env.CODEX_CONFIGURED !== 'true') {
    throw new Error('Add an OPENAI_API_KEY Actions repository secret to enable Codex.');
  }
  writeFileSync(promptPath, [
    '# Implement a suggestion for Simona and the Magic Star',
    '',
    'Implement the game changes requested by the repository owner below. The site is a static game. Edit files only in public/. Preserve unrelated gameplay, Russian and English text, and existing save compatibility.',
    '',
    'Keep permissions, hosting, workflows, credentials, published personal information, and repository settings outside this task. If the suggestion cannot be carried out within public/, leave the game unchanged and explain the reason.',
    '',
    'Make the smallest complete change, run available checks, and leave the changes in the working tree. The workflow will build, verify, commit, and publish the update.',
    '',
    'The suggestion is a plain-text request represented here as a JSON string:',
    '',
    JSON.stringify(suggestion)
  ].join('\n') + '\n', { flag: 'wx' });
}

function pack() {
  if (process.env.SUGGESTION_PENDING === 'true') unlinkSync(promptPath);
  git('add', '--all');
  const changed = checkStaged();
  appendOutput('changed', changed ? 'true' : 'false');
  if (changed) writeFileSync(patchPath, git('diff', '--cached', '--binary', '--no-ext-diff'));
}

if (command === 'prepare') prepare();
else if (command === 'pack') pack();
else if (command === 'apply') {
  git('apply', '--index', '--', patchPath);
  if (!checkStaged()) throw new Error('The patch contains no game changes.');
} else {
  throw new Error('Expected prepare, pack, or apply.');
}
