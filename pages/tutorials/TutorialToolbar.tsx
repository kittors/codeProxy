import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button, DropdownMenu } from "@code-proxy/ui";
import { ChevronDown, Code2, Columns3, Download, ImagePlus, Info, ListOrdered } from "@code-proxy/ui/icons";
import { imagesIn } from "./writing";

export interface Insert {
  text: string;
  /** 插进去以后选中哪几个字，好直接改。 */
  select?: string;
  /** 放在一行字中间，不另起一段。 */
  inline?: boolean;
  /** 在选中的字两边加这个记号。 */
  wrap?: string;
}

const FENCE = "```";

/** 正文上面那一排：不用记写法，点一下插进去一个样子，再改里面的字。 */
export function TutorialToolbar({
  uploading,
  onInsert,
  onImages,
}: {
  uploading: boolean;
  onInsert: (what: Insert) => void;
  onImages: (files: File[]) => void;
}) {
  const { t } = useTranslation();
  const picker = useRef<HTMLInputElement | null>(null);
  const word = (id: string) => t(`tutorials_page.insert.${id}`);
  const blocks = [
    { id: "step", icon: ListOrdered, what: { text: `## ${word("step_text")}`, select: word("step_text") } },
    { id: "code", icon: Code2, what: { text: `${FENCE}bash\n${word("code_text")}\n${FENCE}`, select: word("code_text") } },
    { id: "tip", icon: Info, what: { text: `> [!NOTE] ${word("tip_title")}\n> ${word("tip_text")}`, select: word("tip_title") } },
    {
      id: "tabs",
      icon: Columns3,
      what: { text: `::: tabs\n== macOS\n${word("tab_text")}\n== Windows\n${word("tab_text")}\n:::`, select: word("tab_text") },
    },
    {
      id: "links",
      icon: Download,
      what: { text: `::: links\n- [${word("link_name")}](https://example.com) ${word("link_note")}\n:::`, select: word("link_name") },
    },
  ] as const;
  const details = [
    { id: "base_url", what: { text: "{{base_url}}", inline: true } },
    { id: "site_url", what: { text: "{{site_url}}", inline: true } },
    { id: "site_name", what: { text: "{{site_name}}", inline: true } },
    { id: "key", what: { text: "{{key}}", inline: true } },
    { id: "model", what: { text: "{{model}}", inline: true } },
  ] as const;

  return (
    <div className="-mx-1 flex flex-wrap items-center gap-1 pt-3 pb-3" role="toolbar" aria-label={t("tutorials_page.toolbar")}>
      {blocks.map(({ id, icon: Icon, what }) => (
        <Button key={id} size="sm" variant="ghost" onClick={() => onInsert(what)}>
          <Icon size={16} aria-hidden="true" />
          {word(id)}
        </Button>
      ))}
      <Button size="sm" variant="ghost" loading={uploading} onClick={() => picker.current?.click()}>
        <ImagePlus size={16} aria-hidden="true" />
        {word("image")}
      </Button>
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(event) => {
          onImages(imagesIn(event.target.files));
          event.target.value = "";
        }}
      />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button size="sm" variant="ghost">
            {word("details")}
            <ChevronDown size={14} aria-hidden="true" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={6} className="min-w-64">
            {details.map(({ id, what }) => (
              <DropdownMenu.Item key={id} onSelect={() => onInsert(what)}>
                <span className="flex-1">{word(id)}</span>
                <code className="text-xs text-sn-label3">{what.text}</code>
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={() => onInsert({ text: "{{import:magpie}}" })}>
              {word("import_magpie")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
