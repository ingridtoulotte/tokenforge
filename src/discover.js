import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export function defaultLogDir() {
  return path.join(os.homedir(), '.claude', 'projects');
}

// Returns [{project, dir, files: [absolute jsonl paths]}]
export function findProjects(baseDir = defaultLogDir()) {
  let entries;
  try {
    entries = fs.readdirSync(baseDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const projects = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const dir = path.join(baseDir, e.name);
    let files;
    try {
      files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => path.join(dir, f));
    } catch {
      continue;
    }
    if (files.length) projects.push({ project: e.name, dir, files });
  }
  return projects;
}

// Human-readable project label: Claude Code encodes the cwd into the dir name
// ("D--assets-foo" ← "D:\assets\foo"). Decoding is lossy; we keep it simple.
export function projectLabel(dirName) {
  return dirName.replace(/^([A-Za-z])--/, '$1:/').replace(/-/g, '/');
}
