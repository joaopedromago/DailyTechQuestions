import { Box } from '@/components/ui/box';
import { Text } from '@/components/ui/text';
import type { practiceSummary } from './practice';

type Result = NonNullable<ReturnType<typeof practiceSummary>>;

export function CompactPracticeSummary({ result }: { result: Result }) {
  return (
    <Box className="flex-row items-start border-t border-border pt-3">
      <Box className="flex-1 items-center">
        <Text className="text-lg font-bold text-foreground">
          {result.correct + '/' + result.total}
        </Text>
        <Text className="text-sm font-medium text-foreground">Solved</Text>
      </Box>
      <Box className="flex-1 items-center border-x border-border">
        <Text className="text-lg font-bold text-success">{result.firstTry ?? '—'}</Text>
        <Text className="text-sm font-medium text-success">First try</Text>
      </Box>
      <Box className="flex-1 items-center">
        <Text className="text-lg font-bold text-destructive">{result.errors}</Text>
        <Text className="text-sm font-medium text-destructive">Errors</Text>
      </Box>
    </Box>
  );
}

export function PracticeSummary({ result }: { result: Result }) {
  return (
    <Box className="gap-4 rounded-2xl bg-card p-5">
      <Box className="flex-row items-center justify-between gap-3">
        <Text className="text-lg font-semibold text-foreground">Solved</Text>
        <Text className="text-2xl font-bold text-foreground">
          {result.correct + ' / ' + result.total}
        </Text>
      </Box>
      <Box className="flex-row gap-4 border-t border-border pt-4">
        <Box className="flex-1">
          <Text className="text-3xl font-bold text-success">{result.firstTry ?? '—'}</Text>
          <Text className="text-base font-semibold text-success">First try</Text>
        </Box>
        <Box className="flex-1 border-l border-border pl-5">
          <Text className="text-3xl font-bold text-destructive">{result.errors}</Text>
          <Text className="text-base font-semibold text-destructive">Errors</Text>
        </Box>
      </Box>
    </Box>
  );
}
