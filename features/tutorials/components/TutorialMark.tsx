import { VendorIcon } from "@code-proxy/assets";
import { BookOpen } from "@code-proxy/ui/icons";
import magpie from "../builtin/magpie.svg";

/** 一篇教程的标志：自带的用它讲的那个软件的标志，自己写的用一本书。 */
export function TutorialMark({ id, size = 24 }: { id: string; size?: number }) {
  if (id === "builtin:magpie") {
    return <img src={magpie} alt="" width={size} height={size} className="tu-mark-mono" />;
  }
  if (id === "builtin:codex") return <VendorIcon modelId="codex" size={size} />;
  return <BookOpen size={size} aria-hidden="true" />;
}
