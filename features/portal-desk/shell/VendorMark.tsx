import { VendorIcon, hasVendorIcon } from "@code-proxy/assets";
import { Box } from "@code-proxy/ui/icons";

/** 厂商图标；认不出是哪家时画一个盒子，不留一块空白的底。 */
export function VendorMark({ id, size }: { id: string; size: 16 | 20 }) {
  return hasVendorIcon(id) ? <VendorIcon modelId={id} size={size} /> : <Box size={size} className="dk-mark-any" aria-hidden="true" />;
}
