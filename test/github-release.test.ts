import { checkForAndroidUpdate } from '@/features/updates/github-release';

const release = {
  tag_name: 'v3.10.0',
  prerelease: false,
  draft: false,
  assets: [{ name: 'daily-tech-questions-v3.10.0.apk', state: 'uploaded' }],
};

afterEach(() => jest.restoreAllMocks());

function mockRelease(body: unknown, status = 200) {
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response);
}

test.each(['3.9.0', '3.10.0-rc.1', '2.99.99'])(
  'offers the stable APK over installed version %s',
  async (installedVersion) => {
    mockRelease(release);
    await expect(
      checkForAndroidUpdate(installedVersion, new AbortController().signal),
    ).resolves.toEqual({
      version: '3.10.0',
      downloadUrl:
        'https://github.com/joaopedromago/DailyTechQuestions/releases/download/v3.10.0/daily-tech-questions-v3.10.0.apk',
    });
  },
);

test.each(['3.10.0', '3.10.0+build.2', '3.11.0-rc.1', '4.0.0', 'unknown'])(
  'skips the update for installed version %s',
  async (installedVersion) => {
    mockRelease(release);
    await expect(
      checkForAndroidUpdate(installedVersion, new AbortController().signal),
    ).resolves.toBeNull();
  },
);

test.each([
  ['draft', { ...release, draft: true }],
  ['prerelease', { ...release, prerelease: true }],
  ['prerelease tag', { ...release, tag_name: 'v3.10.0-beta.1' }],
  ['checksum only', { ...release, assets: [{ name: 'app.apk.sha256', state: 'uploaded' }] }],
  ['unavailable APK', { ...release, assets: [{ name: 'app.apk', state: 'starter' }] }],
])('skips a release with %s', async (_scenario, body) => {
  mockRelease(body);
  await expect(checkForAndroidUpdate('3.9.0', new AbortController().signal)).resolves.toBeNull();
});

test('skips a failed GitHub response', async () => {
  mockRelease(null, 403);
  await expect(checkForAndroidUpdate('3.9.0', new AbortController().signal)).resolves.toBeNull();
});
