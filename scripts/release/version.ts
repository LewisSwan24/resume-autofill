// What a pushed tag releases. `node scripts/release/version.ts <tag>` checks the tag against both packages' versions
// and prints `version=`, `rehearsal=` and `version_code=` lines for $GITHUB_OUTPUT; it exits non-zero on a mismatch.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export interface Release {
  tag: string;
  /** The version both packages name: the tag without its `v` and any suffix. */
  version: string;
  /** A tag with a suffix (`v0.5.0-rehearsal.1`) tries the workflow out; its Release is a pre-release. */
  rehearsal: boolean;
  versionCode: number;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const TAG = /^v(\d+\.\d+\.\d+)(?:-([0-9A-Za-z.-]+))?$/;

/**
 * The Android versionCode of a version: major·10000 + minor·100 + patch. It grows with every release, whichever
 * workflow builds it; a run counter would start again at 1 in a new workflow and fall below the last release's.
 */
export function versionCodeOf(version: string): number {
  const m = SEMVER.exec(version);
  if (!m) throw new Error(`${version} is not major.minor.patch`);
  const [major, minor, patch] = m.slice(1).map(Number) as [number, number, number];
  if (minor >= 100 || patch >= 100) throw new Error(`${version}: minor and patch must stay below 100`);
  return major * 10000 + minor * 100 + patch;
}

export function releaseOf(tag: string, versions: { extension: string; app: string }): Release {
  const m = TAG.exec(tag);
  if (!m) throw new Error(`${tag} is not v<major>.<minor>.<patch>, with an optional -suffix`);
  const version = m[1]!;
  if (versions.extension !== version) throw new Error(`${tag} does not match package.json: the extension is ${versions.extension}`);
  if (versions.app !== version) throw new Error(`${tag} does not match mobile/package.json: the app is ${versions.app}`);
  return { tag, version, rehearsal: m[2] !== undefined, versionCode: versionCodeOf(version) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const versionIn = (file: string): string => (JSON.parse(readFileSync(path.join(root, file), 'utf8')) as { version: string }).version;
  try {
    const r = releaseOf(process.argv[2] ?? '', { extension: versionIn('package.json'), app: versionIn('mobile/package.json') });
    console.log(`version=${r.version}\nrehearsal=${r.rehearsal}\nversion_code=${r.versionCode}`);
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  }
}
