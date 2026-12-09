const repository = 'joaopedromago/DailyTechQuestions';
const latestReleaseUrl = `https://api.github.com/repos/${repository}/releases/latest`;
const versionPattern =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\da-z-]+(?:\.[\da-z-]+)*))?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i;

type GitHubAsset = { name?: unknown; state?: unknown };
type GitHubRelease = {
  tag_name?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
};

export type AppUpdate = { version: string; downloadUrl: string };

function isNewerStableVersion(tag: string, installedVersion: string): boolean {
  const latest = versionPattern.exec(tag);
  const installed = versionPattern.exec(installedVersion);
  if (!latest || latest[4] || !installed) return false;

  for (let part = 1; part <= 3; part++) {
    if (latest[part] !== installed[part]) {
      const difference = latest[part].length - installed[part].length;
      return difference === 0 ? latest[part] > installed[part] : difference > 0;
    }
  }

  return Boolean(installed[4]);
}

export async function checkForAndroidUpdate(
  installedVersion: string,
  signal: AbortSignal,
): Promise<AppUpdate | null> {
  const response = await fetch(latestReleaseUrl, {
    headers: { Accept: 'application/vnd.github+json' },
    signal,
  });
  if (!response.ok) return null;

  const release: GitHubRelease | null = await response.json();
  if (release?.draft !== false || release.prerelease !== false) return null;

  const { tag_name: tag, assets } = release;
  if (typeof tag !== 'string' || !isNewerStableVersion(tag, installedVersion)) return null;
  if (!Array.isArray(assets)) return null;

  const apk = assets.find(
    (asset: GitHubAsset | null): asset is { name: string } =>
      asset?.state === 'uploaded' && typeof asset.name === 'string' && /\.apk$/i.test(asset.name),
  );
  if (!apk) return null;

  const version = tag.replace(/^v/i, '');
  const downloadUrl = `https://github.com/${repository}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(apk.name)}`;
  return { version, downloadUrl };
}
