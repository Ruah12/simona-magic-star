const queue = 'https://simona-magic-star.ruahji.workers.dev/api/suggestions/pending';
const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_REPOSITORY_OWNER } = process.env;
const issuesUrl = `https://api.github.com/repos/${GITHUB_REPOSITORY}/issues`;
const githubHeaders = {
  Authorization: `Bearer ${GITHUB_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json'
};

async function request(label, url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok) throw new Error(`${label} failed (HTTP ${response.status})`);
  return response.json();
}

async function queueHeaders() {
  const oidcUrl = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  oidcUrl.searchParams.set('audience', queue);
  const { value } = await request('Request a GitHub Actions identity', oidcUrl, {
    headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }
  });
  return { Authorization: `Bearer ${value}`, 'Content-Type': 'application/json' };
}

async function findPublished(since) {
  const url = new URL(issuesUrl);
  url.search = new URLSearchParams({ state: 'all', since, per_page: '100' });
  const published = new Map();
  for (let page = 1; ; page++) {
    url.searchParams.set('page', String(page));
    const issues = await request('List issues to check for retries', url, { headers: githubHeaders });
    for (const issue of issues) {
      if (issue.pull_request || issue.user?.login !== 'github-actions[bot]') continue;
      const marker = /^<!-- simona-suggestion:([a-f0-9-]+) -->/.exec(issue.body || '');
      if (marker) published.set(marker[1], issue.number);
    }
    if (issues.length < 100) return published;
  }
}

function issueBody({ id, suggestion }) {
  const backtickRuns = suggestion.match(/`+/g) || [];
  const fence = '`'.repeat(Math.max(3, ...backtickRuns.map(run => run.length + 1)));
  return [
    `<!-- simona-suggestion:${id} -->`,
    `@${GITHUB_REPOSITORY_OWNER}, из игры пришло новое предложение. Скопируйте блок ниже в чат Codex.`,
    '### Запрос для Codex',
    `${fence}text\nРеализуй предложение ниже в игре «Симона и волшебная звезда» (репозиторий ${GITHUB_REPOSITORY}) и проверь сборку.\n\n${suggestion}\n${fence}`
  ].join('\n\n');
}

async function publishSuggestions() {
  const headers = await queueHeaders();
  const pending = await request('Read pending game suggestions', queue, { headers });
  if (!pending.length) {
    console.log('The production queue is reachable and has no pending suggestions.');
    return;
  }

  const oldest = Math.min(...pending.map(ticket => ticket.submitted));
  const published = await findPublished(new Date(oldest - 60000).toISOString());
  for (const ticket of pending) {
    let number = published.get(ticket.id);
    if (!number) {
      const issue = await request('Create a game suggestion issue', issuesUrl, {
        method: 'POST',
        headers: githubHeaders,
        body: JSON.stringify({
          title: 'Game improvement suggestion',
          body: issueBody(ticket),
          assignees: [GITHUB_REPOSITORY_OWNER]
        })
      });
      number = issue.number;
    }
    await request('Mark the suggestion as published', queue, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ id: ticket.id })
    });
    console.log(`Published suggestion in issue #${number}.`);
  }
}

await publishSuggestions();
