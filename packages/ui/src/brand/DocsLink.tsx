import { ArrowUpRight } from "../icons";
import { useTranslation } from "react-i18next";
import { cn } from "../utils/selectStyles";

/** 文档站地址：中文在根路径，英文在 `en/` 下，两边页面路径相同。 */
export const DOCS_SITE_URL = "https://kittors.github.io/CliRelay/";

/** 某一页文档的地址。文档没有俄语版，非中文界面一律去英文页。 */
export const docsPageUrl = (page: string, language: string | undefined) =>
  `${DOCS_SITE_URL}${language?.startsWith("zh") ? "" : "en/"}${page}`;

/** 页头标题旁的「使用说明」：在新标签页打开文档站里对应的那一页。 */
export function DocsLink({ page, className }: { page: string; className?: string }) {
  const { t, i18n } = useTranslation();
  return (
    <a
      href={docsPageUrl(page, i18n.resolvedLanguage ?? i18n.language)}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center gap-0.5 rounded text-sm text-[var(--sn-label3)] transition-colors hover:text-[var(--sn-label)]",
        className,
      )}
    >
      {t("common.docs_link")}
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  );
}
