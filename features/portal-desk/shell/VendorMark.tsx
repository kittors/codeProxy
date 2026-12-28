import { VendorIcon, hasVendorIcon } from "@code-proxy/assets";
import { Box } from "@code-proxy/ui/icons";

/** 厂商图标；认不出是哪家时画一个盒子，不留一块空白的底。印在纸上（小票）的传 surface="light"。 */
export function VendorMark({
  id,
  size,
  surface,
}: {
  id: string;
  size: 16 | 20;
  surface?: "auto" | "light";
}) {
  return hasVendorIcon(id) ? (
    <VendorIcon modelId={id} size={size} surface={surface} />
  ) : (
    <Box size={size} className="dk-mark-any" aria-hidden="true" />
  );
}
