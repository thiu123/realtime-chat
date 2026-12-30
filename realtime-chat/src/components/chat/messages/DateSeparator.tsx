export function DateSeparator({ label }: { label: string }) {
  return (
    <div className="relative my-3 flex items-center px-5">
      <div className="h-px flex-1 bg-rule" />
      <span className="mx-3 rounded-full border border-rule bg-cotton px-3 py-0.5 text-xs font-medium text-ink-2">
        {label}
      </span>
      <div className="h-px flex-1 bg-rule" />
    </div>
  );
}
