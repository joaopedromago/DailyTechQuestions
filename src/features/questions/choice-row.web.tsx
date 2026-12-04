import type { ChoiceRowProps } from './choice-row';

export function ChoiceRow({
  name,
  label,
  checked,
  disabled,
  onSelect,
  style,
  children,
}: ChoiceRowProps) {
  return (
    <label
      className="relative flex min-h-12 w-full flex-row items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 focus-within:outline-2 focus-within:outline-ring"
      style={style}
    >
      <input
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          margin: 0,
          opacity: 0,
          appearance: 'none',
          WebkitAppearance: 'none',
          cursor: disabled ? 'default' : 'pointer',
        }}
        type="radio"
        name={name}
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
      />
      {children}
    </label>
  );
}
