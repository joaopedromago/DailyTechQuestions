import { nativeApplicationVersion } from 'expo-application';
import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, ScrollView } from 'react-native';

import { Button, ButtonText } from '@/components/shared/button';
import { Box } from '@/components/ui/box';
import { Text } from '@/components/ui/text';

import { checkForAndroidUpdate, type AppUpdate } from './github-release';

const CHECK_TIMEOUT_MS = 8_000;

export function StartupUpdatePrompt() {
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const [opening, setOpening] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);

  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android' || !nativeApplicationVersion) return;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);

    checkForAndroidUpdate(nativeApplicationVersion, controller.signal)
      .then((latest) => {
        if (latest && !controller.signal.aborted) setUpdate(latest);
      })
      .catch(() => {
        // A failed check should leave startup uninterrupted.
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  if (!update) return null;

  function dismiss() {
    setUpdate(null);
  }

  async function openDownload(downloadUrl: string) {
    setOpening(true);
    setDownloadFailed(false);
    try {
      await Linking.openURL(downloadUrl);
      dismiss();
    } catch {
      setDownloadFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <Modal animationType="fade" transparent onRequestClose={dismiss}>
      <Box className="flex-1 items-center justify-center bg-black/60 px-6 py-6">
        <ScrollView
          className="w-full max-w-sm rounded-2xl border border-border bg-background"
          contentContainerClassName="gap-5 p-6"
          style={{ flexGrow: 0 }}
        >
          <Box className="gap-2">
            <Text role="heading" className="text-xl font-bold text-foreground">
              Update available
            </Text>
            <Text className="text-base text-muted-foreground">
              Version {update.version} is available on GitHub. Download the APK and open it to
              install the update.
            </Text>
            {downloadFailed ? (
              <Text accessibilityRole="alert" className="text-sm text-destructive">
                Couldn’t open the download link. Try again.
              </Text>
            ) : null}
          </Box>
          <Box className="gap-2">
            <Button
              size="lg"
              isDisabled={opening}
              onPress={() => void openDownload(update.downloadUrl)}
            >
              <ButtonText>Download update</ButtonText>
            </Button>
            <Button size="lg" variant="outline" onPress={dismiss}>
              <ButtonText>Later</ButtonText>
            </Button>
          </Box>
        </ScrollView>
      </Box>
    </Modal>
  );
}
