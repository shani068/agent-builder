export type GithubDefaults = {
  owner?: string;
  repo?: string;
  defaultPrNumber?: string;
};

export async function githubFetch(
  token: string,
  path: string,
  accept = "application/vnd.github+json"
) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(15000),
    redirect: "error",
    cache: "no-store",
  });

  if (!res.ok) {
    await res.body?.cancel();
    return { error: `GitHub returned HTTP ${res.status}`, status: res.status };
  }
  if (accept === "application/vnd.github.diff") {
    const reader = res.body?.pipeThrough(new TextDecoderStream()).getReader();
    let diff = "";
    if (reader) {
      while (diff.length < 12000) {
        const { done, value } = await reader.read();
        if (done) break;
        diff += value;
      }
      await reader.cancel();
    }
    return { diff: diff.slice(0, 12000) };
  }
  return res.json();
}

function repositoryPart(value?: string) {
  const part = value?.trim() ?? "";
  return /^[\w.-]+$/.test(part) && part !== "." && part !== ".." ? part : "";
}

export function parsePrInput(input: string) {
  const value = input.trim();
  const match = value.match(/^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/([1-9]\d*)(?:[/?#].*)?$/i);
  if (match && repositoryPart(match[1]) && repositoryPart(match[2])) {
    return { owner: match[1], repo: match[2], pullNumber: match[3] };
  }
  return { pullNumber: /^[1-9]\d*$/.test(value) ? value : "" };
}

export function resolveRepo(
  args: { owner?: string; repo?: string },
  defaults: GithubDefaults
) {
  const pinnedOwner = repositoryPart(defaults.owner);
  const pinnedRepo = repositoryPart(defaults.repo);
  const owner = repositoryPart(args.owner || defaults.owner);
  const repo = repositoryPart(args.repo || defaults.repo);
  if (defaults.owner?.trim() && defaults.repo?.trim() &&
      (owner.toLowerCase() !== pinnedOwner.toLowerCase() || repo.toLowerCase() !== pinnedRepo.toLowerCase())) {
    return { owner: "", repo: "" };
  }
  return { owner, repo };
}
