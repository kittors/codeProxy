import { CircleAlert } from "@code-proxy/ui/icons";
import { FormField, HoverTooltip, Tag } from "@code-proxy/ui";

export function Field({
  label,
  hint,
  tooltip,
  required = false,
  optional = false,
  error,
  children,
}: {
  label: string;
  hint?: string;
  tooltip?: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <FormField
      label={
        tooltip ? (
          <span className="inline-flex items-center gap-1.5">
            <span>{label}</span>
            <InfoTooltip content={tooltip} />
          </span>
        ) : (
          label
        )
      }
      required={required}
      optional={optional}
      description={hint}
      error={error}
    >
      {children}
    </FormField>
  );
}

export function InfoTooltip({ content }: { content: string }) {
  return (
    <HoverTooltip content={content} placement="bottom">
      <span
        className="inline-flex h-6 w-6 items-center justify-center text-sn-label3"
        aria-label={content}
        tabIndex={0}
      >
        <CircleAlert size={16} aria-hidden="true" />
      </span>
    </HoverTooltip>
  );
}

export function TooltipHeader({ label, tooltip }: { label: string; tooltip: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate">{label}</span>
      <InfoTooltip content={tooltip} />
    </span>
  );
}

export function renderChannelTags(tags: string[]) {
  if (tags.length === 0) return null;
  return (
    <span aria-hidden="true" className="flex shrink-0 flex-wrap gap-1">
      {tags.map((tag) => (
        <Tag
          key={tag}
          className="colorful:bg-sky-50 colorful:text-sky-700 colorful:dark:bg-sky-500/15 colorful:dark:text-sky-200"
        >
          {tag}
        </Tag>
      ))}
    </span>
  );
}
