import type { ComponentProps } from "react";

/** A text input with its label above it. */
export default function Field({ label, ...props }: { label: string } & ComponentProps<"input">) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">{label}</span>
      {/* scroll-mt: when the browser jumps to a field it rejects, the field and its label stop below the fixed header (142px at most). */}
      <input {...props} className="input-field scroll-mt-44" />
    </label>
  );
}
