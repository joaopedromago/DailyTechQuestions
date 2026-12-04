import type { ReactNode } from 'react';
import { Button } from '@/components/shared/button';

export type ChoiceRowProps = {
  name: string;
  label: string;
  checked: boolean;
  disabled: boolean;
  onSelect: () => void;
  style: { backgroundColor?: string; borderColor?: string; borderWidth?: number };
  children: ReactNode;
};

export function ChoiceRow({ label, checked, disabled, onSelect, style, children }: ChoiceRowProps) {
  return (
    <Button
      variant="outline"
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      isDisabled={disabled}
      onPress={onSelect}
      className="min-h-12 w-full justify-start gap-3 rounded-xl px-4 py-3"
      style={{ opacity: 1, ...style }}
    >
      {children}
    </Button>
  );
}
