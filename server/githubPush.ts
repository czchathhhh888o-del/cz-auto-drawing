import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import sodium from 'libsodium-wrappers';
import { collectProjectFiles } from './exportZip.ts';
import { getOrCreateSigningInfo } from './keystoreManager.ts';

const execFileAsync = promisify(execFile);

interface GitHubPushOptions {
  token: string;
  repoName: string;
  isPrivate: boolean;
  rootDir: string;
}

export interface GitHubPushResult {
  owner: string;
  repo: string;
  branch: string;
  repoUrl: string;
  actionsUrl: string;
  filesUploaded: number;
  workflowDispatched: boolean;
  sha1: string;
  sha256: string;
  signingSynced: boolean;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isSecondaryRateLimitMessage(msg: string | undefined): boolean {
  if (!msg) return false;
  const low = msg.toLowerCase();
  return (
    low.includes('secondary rate limit') ||
    low.includes('abuse detection') ||
    low.includes('exceeded a')
  );
}

function formatGitHubError(status: number, message: string | undefined, fallback: string): string {
  const raw = (message || '').trim();
  if (status === 401) {
    return 'Invalid or expired GitHub token. Please generate a new token and try again.';
  }
  if (isSecondaryRateLimitMessage(raw)) {
    return 'GitHub temporarily paused requests from an earlier upload burst. Wait 1–2 minutes and tap Push & Build Android APK again (uploads now run in 1 fast pack instead of hundreds of requests).';
  }
  if (raw.toLowerCase().includes('workflow')) {
    return 'Your GitHub token needs the "workflow" permission checked so it can upload the Android APK builder.';
  }
  return raw || fallback;
}

async function ghFetch<T>(
  url: string,
  token: string,
  init: RequestInit = {},
  retries = 2
): Promise<{ status: number; data: T }> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'CZ-Auto-Drawing-Builder',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
    });

    const text = await res.text();
    let data = {} as T;
    if (text) {
      try {
        data = JSON.parse(text) as T;
      } catch {
        data = { message: text } as T;
      }
    }

    const msg = (data as { message?: string })?.message;
    const isRateLimited =
      res.status === 429 || (res.status === 403 && isSecondaryRateLimitMessage(msg));

    if (isRateLimited && attempt < retries) {
      const retryAfterSec = Number(res.headers.get('retry-after') || '0');
      if (Number.isFinite(retryAfterSec) && retryAfterSec > 0 && retryAfterSec <= 12) {
        await sleep(retryAfterSec * 1000 + 250);
        continue;
      }
      if (!retryAfterSec) {
        await sleep(3000 * (attempt + 1));
        continue;
      }
    }

    return { status: res.status, data };
  }

  return { status: 500, data: {} as T };
}

async function syncGitHubSigningSecrets(
  owner: string,
  repoName: string,
  token: string,
  rootDir: string
): Promise<{ sha1: string; sha256: string; synced: boolean }> {
  const signing = getOrCreateSigningInfo(rootDir);
  const requiredNames = [
    'ANDROID_KEYSTORE_BASE64',
    'ANDROID_KEYSTORE_PASSWORD',
    'ANDROID_KEY_ALIAS',
    'ANDROID_KEY_PASSWORD',
  ];

  try {
    // Check existing secrets first (1 GET call avoids 4 unnecessary PUTs on updates)
    const listRes = await ghFetch<{ secrets?: Array<{ name?: string }> }>(
      `https://api.github.com/repos/${owner}/${repoName}/actions/secrets`,
      token,
      {},
      0
    );
    if (listRes.status === 200 && Array.isArray(listRes.data.secrets)) {
      const existing = new Set(listRes.data.secrets.map((s) => s.name).filter(Boolean));
      if (requiredNames.every((n) => existing.has(n))) {
        return { sha1: signing.sha1, sha256: signing.sha256, synced: true };
      }
    }

    const keyRes = await ghFetch<{ key_id?: string; key?: string }>(
      `https://api.github.com/repos/${owner}/${repoName}/actions/secrets/public-key`,
      token,
      {},
      0
    );
    if (keyRes.status >= 400 || !keyRes.data.key || !keyRes.data.key_id) {
      return { sha1: signing.sha1, sha256: signing.sha256, synced: false };
    }

    await sodium.ready;
    const binKey = sodium.from_base64(
      keyRes.data.key,
      sodium.base64_variants.ORIGINAL
    );

    const secretsMap: Record<string, string> = {
      ANDROID_KEYSTORE_BASE64: signing.keystoreBase64,
      ANDROID_KEYSTORE_PASSWORD: signing.password,
      ANDROID_KEY_ALIAS: signing.alias,
      ANDROID_KEY_PASSWORD: signing.password,
    };

    for (const [name, value] of Object.entries(secretsMap)) {
      const binSec = sodium.from_string(value);
      const encryptedBytes = sodium.crypto_box_seal(binSec, binKey);
      const encryptedValue = sodium.to_base64(
        encryptedBytes,
        sodium.base64_variants.ORIGINAL
      );
      await ghFetch(
        `https://api.github.com/repos/${owner}/${repoName}/actions/secrets/${name}`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify({
            encrypted_value: encryptedValue,
            key_id: keyRes.data.key_id,
          }),
        },
        1
      );
      await sleep(180);
    }
    return { sha1: signing.sha1, sha256: signing.sha256, synced: true };
  } catch {
    return { sha1: signing.sha1, sha256: signing.sha256, synced: false };
  }
}

async function pushViaGitPackfile(
  owner: string,
  repoName: string,
  branch: string,
  token: string,
  files: Array<{ relPath: string; absPath: string; mode: number }>
): Promise<number> {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'cz-gh-push-'));
  const workDir = path.join(tmpBase, 'repo');
  const askPassPath = path.join(tmpBase, 'askpass.sh');

  try {
    fs.mkdirSync(workDir, { recursive: true });
    for (const file of files) {
      const normRel = file.relPath.replace(/\\/g, '/');
      const destPath = path.join(workDir, normRel);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(file.absPath, destPath);
      const isExec = (file.mode & 0o111) !== 0 || normRel.endsWith('gradlew');
      if (isExec) {
        fs.chmodSync(destPath, 0o755);
      }
    }

    fs.writeFileSync(
      askPassPath,
      [
        '#!/bin/sh',
        'case "$1" in',
        '  *Username*) printf "%s\\n" "$CZ_GH_USER" ;;',
        '  *Password*) printf "%s\\n" "$CZ_GH_TOKEN" ;;',
        'esac',
        '',
      ].join('\n'),
      { mode: 0o700 }
    );

    const gitEnv: NodeJS.ProcessEnv = {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_ASKPASS: askPassPath,
      CZ_GH_USER: owner,
      CZ_GH_TOKEN: token,
    };

    const runGit = (args: string[]) =>
      execFileAsync('git', args, {
        cwd: workDir,
        env: gitEnv,
        timeout: 90000,
        maxBuffer: 10 * 1024 * 1024,
      });

    await runGit(['init', '-b', branch]);
    await runGit(['config', 'user.name', owner]);
    await runGit(['config', 'user.email', `${owner}@users.noreply.github.com`]);
    await runGit(['add', '-A']);
    await runGit(['commit', '-m', 'Deploy CZ Auto Drawing Studio & Android Overlay App']);
    await runGit([
      'push',
      '--force',
      `https://github.com/${owner}/${repoName}.git`,
      `HEAD:refs/heads/${branch}`,
    ]);

    return files.length;
  } catch (err) {
    const raw =
      (err as { stderr?: string; message?: string })?.stderr ||
      (err as Error)?.message ||
      'Git push failed.';
    const safeMsg = raw.split(token).join('***');
    if (safeMsg.toLowerCase().includes('workflow')) {
      throw new Error(
        'Your GitHub token needs the "workflow" permission checked so it can upload the Android APK builder.'
      );
    }
    if (safeMsg.toLowerCase().includes('authentication failed') || safeMsg.includes('403')) {
      throw new Error(
        'GitHub rejected push access. Ensure your token has BOTH "repo" and "workflow" checkboxes enabled.'
      );
    }
    throw new Error(safeMsg);
  } finally {
    try {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}

function computeGitBlobSha1(buf: Buffer): string {
  const header = Buffer.from(`blob ${buf.length}\0`, 'utf8');
  return crypto.createHash('sha1').update(header).update(buf).digest('hex');
}

function isSafeInlineUtf8(buf: Buffer): boolean {
  if (buf.length > 260_000) return false;
  if (buf.includes(0)) return false;
  const text = buf.toString('utf8');
  return Buffer.from(text, 'utf8').equals(buf);
}

async function pushViaRestApiFallback(
  owner: string,
  repoName: string,
  defaultBranch: string,
  token: string,
  files: Array<{ relPath: string; absPath: string; mode: number }>
): Promise<number> {
  let branchRef = await ghFetch<{ object?: { sha?: string }; message?: string }>(
    `https://api.github.com/repos/${owner}/${repoName}/git/ref/heads/${defaultBranch}`,
    token
  );

  if (branchRef.status === 404 || branchRef.status === 409 || !branchRef.data.object?.sha) {
    const initReadme = await ghFetch<{ content?: unknown; message?: string }>(
      `https://api.github.com/repos/${owner}/${repoName}/contents/README.md`,
      token,
      {
        method: 'PUT',
        body: JSON.stringify({
          message: 'Initialize repository for CZ Auto Drawing',
          content: Buffer.from('# CZ Auto Drawing\n').toString('base64'),
          branch: defaultBranch,
        }),
      }
    );
    if (initReadme.status >= 400) {
      throw new Error(
        formatGitHubError(initReadme.status, initReadme.data.message, 'Could not initialize repository branch.')
      );
    }
    branchRef = await ghFetch<{ object?: { sha?: string } }>(
      `https://api.github.com/repos/${owner}/${repoName}/git/ref/heads/${defaultBranch}`,
      token
    );
  }

  const baseCommitSha = branchRef.data.object?.sha;
  if (!baseCommitSha) {
    throw new Error('Could not resolve target branch commit.');
  }

  // Fetch existing remote tree so unchanged files need ZERO POST /git/blobs calls
  const existingBlobShas = new Set<string>();
  const remoteTree = await ghFetch<{
    tree?: Array<{ sha?: string; type?: string }>;
  }>(
    `https://api.github.com/repos/${owner}/${repoName}/git/trees/${baseCommitSha}?recursive=1`,
    token
  );
  if (remoteTree.status === 200 && Array.isArray(remoteTree.data.tree)) {
    for (const entry of remoteTree.data.tree) {
      if (entry.type === 'blob' && entry.sha) {
        existingBlobShas.add(entry.sha);
      }
    }
  }

  const treeItems: Array<{
    path: string;
    mode: '100644' | '100755';
    type: 'blob';
    sha?: string;
    content?: string;
  }> = [];

  for (const file of files) {
    const buf = fs.readFileSync(file.absPath);
    const localSha = computeGitBlobSha1(buf);
    const normPath = file.relPath.replace(/\\/g, '/');
    const isExec = (file.mode & 0o111) !== 0 || normPath.endsWith('gradlew');
    const mode = (isExec ? '100755' : '100644') as '100644' | '100755';

    if (existingBlobShas.has(localSha)) {
      treeItems.push({ path: normPath, mode, type: 'blob', sha: localSha });
      continue;
    }

    if (isSafeInlineUtf8(buf)) {
      treeItems.push({ path: normPath, mode, type: 'blob', content: buf.toString('utf8') });
      continue;
    }

    // Binary file that actually changed: upload sequentially with gentle pacing
    const blobRes = await ghFetch<{ sha?: string; message?: string }>(
      `https://api.github.com/repos/${owner}/${repoName}/git/blobs`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          content: buf.toString('base64'),
          encoding: 'base64',
        }),
      }
    );
    if (blobRes.status >= 400 || !blobRes.data.sha) {
      throw new Error(
        formatGitHubError(
          blobRes.status,
          blobRes.data.message,
          `Failed to upload ${file.relPath} to GitHub.`
        )
      );
    }
    treeItems.push({ path: normPath, mode, type: 'blob', sha: blobRes.data.sha });
    await sleep(220);
  }

  const treeRes = await ghFetch<{ sha?: string; message?: string }>(
    `https://api.github.com/repos/${owner}/${repoName}/git/trees`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ tree: treeItems }),
    }
  );
  if (treeRes.status >= 400 || !treeRes.data.sha) {
    throw new Error(
      formatGitHubError(treeRes.status, treeRes.data.message, 'Failed to create GitHub file tree.')
    );
  }

  const commitRes = await ghFetch<{ sha?: string; message?: string }>(
    `https://api.github.com/repos/${owner}/${repoName}/git/commits`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        message: 'Deploy CZ Auto Drawing Studio & Android Overlay App',
        tree: treeRes.data.sha,
        parents: [baseCommitSha],
      }),
    }
  );
  if (commitRes.status >= 400 || !commitRes.data.sha) {
    throw new Error(
      formatGitHubError(commitRes.status, commitRes.data.message, 'Failed to create GitHub commit.')
    );
  }

  const updateRefRes = await ghFetch<{ message?: string }>(
    `https://api.github.com/repos/${owner}/${repoName}/git/refs/heads/${defaultBranch}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify({
        sha: commitRes.data.sha,
        force: true,
      }),
    }
  );
  if (updateRefRes.status >= 400) {
    throw new Error(
      formatGitHubError(
        updateRefRes.status,
        updateRefRes.data.message,
        'Failed to push files to GitHub branch.'
      )
    );
  }

  return treeItems.length;
}

export async function pushProjectToGitHub(
  options: GitHubPushOptions
): Promise<GitHubPushResult> {
  const token = options.token.trim();
  const repoName = (options.repoName.trim() || 'cz-auto-drawing').replace(/[^a-zA-Z0-9._-]/g, '-');
  if (!token) {
    throw new Error('Please paste your GitHub token first.');
  }

  // 1. Identify authenticated GitHub user
  const userRes = await ghFetch<{ login?: string; message?: string }>(
    'https://api.github.com/user',
    token
  );
  if (userRes.status === 401 || !userRes.data.login) {
    throw new Error(
      formatGitHubError(
        userRes.status,
        userRes.data.message,
        'Invalid or expired GitHub token. Please generate a new token and try again.'
      )
    );
  }
  const owner = userRes.data.login;

  // 2. Ensure repository exists
  let defaultBranch = 'main';
  const existingRepo = await ghFetch<{ default_branch?: string; message?: string }>(
    `https://api.github.com/repos/${owner}/${repoName}`,
    token
  );

  if (existingRepo.status === 404) {
    const createRepo = await ghFetch<{ default_branch?: string; message?: string }>(
      'https://api.github.com/user/repos',
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          name: repoName,
          description: 'CZ Auto Drawing — Laser-Precision Auto Drawing Studio & Android Overlay',
          private: options.isPrivate,
          auto_init: false,
        }),
      }
    );
    if (createRepo.status >= 400) {
      throw new Error(
        formatGitHubError(
          createRepo.status,
          createRepo.data.message,
          'Could not create repository. Check that the "repo" permission is enabled on your token.'
        )
      );
    }
    defaultBranch = createRepo.data.default_branch || 'main';
  } else if (existingRepo.status >= 400) {
    throw new Error(
      formatGitHubError(
        existingRepo.status,
        existingRepo.data.message,
        'Unable to access GitHub repository.'
      )
    );
  } else {
    defaultBranch = existingRepo.data.default_branch || 'main';
  }

  // 3. Sync persistent release signing keystore secrets (skips PUTs if already present)
  const signingSync = await syncGitHubSigningSecrets(
    owner,
    repoName,
    token,
    options.rootDir
  );

  // 4. Collect project files and push in 1 single Git packfile (eliminates GitHub secondary rate limits!)
  const files = collectProjectFiles(options.rootDir);
  let filesUploaded = 0;

  try {
    filesUploaded = await pushViaGitPackfile(owner, repoName, defaultBranch, token, files);
  } catch (gitErr) {
    const msg = gitErr instanceof Error ? gitErr.message : '';
    // Re-throw clear permission/auth errors immediately instead of retrying them
    if (msg.includes('"workflow"') || msg.includes('"repo"')) {
      throw gitErr;
    }
    // Fallback to smart SHA-deduped + inline-UTF8 REST API upload
    filesUploaded = await pushViaRestApiFallback(
      owner,
      repoName,
      defaultBranch,
      token,
      files
    );
  }

  // 5. Push to main/master automatically triggers build-android.yml; dispatch only for other branches
  let workflowDispatched = defaultBranch === 'main' || defaultBranch === 'master';
  if (!workflowDispatched) {
    try {
      const dispatchRes = await ghFetch<{ message?: string }>(
        `https://api.github.com/repos/${owner}/${repoName}/actions/workflows/build-android.yml/dispatches`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            ref: defaultBranch,
            inputs: {
              version_name: '1.0.0',
              version_code: '1',
            },
          }),
        }
      );
      workflowDispatched = dispatchRes.status === 204;
    } catch {
      workflowDispatched = false;
    }
  }

  return {
    owner,
    repo: repoName,
    branch: defaultBranch,
    repoUrl: `https://github.com/${owner}/${repoName}`,
    actionsUrl: `https://github.com/${owner}/${repoName}/actions`,
    filesUploaded,
    workflowDispatched,
    sha1: signingSync.sha1,
    sha256: signingSync.sha256,
    signingSynced: signingSync.synced,
  };
}
