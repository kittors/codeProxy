import type { ReactNode } from "react";
import { paletteTint } from "./brand";

/** 名字的头一个字。按字符取，不会把表情或生僻字劈成半个。 */
const initialOf = (name: string) => [...name.trim()][0]?.toLocaleUpperCase() ?? "?";

/** 头像：没有照片可用，就拿名字的头一个字配一块按 id 定下来的颜色，同一个账号到哪都是同一色。 */
export function DeskAvatar({
  id,
  name,
  icon,
  size = "sm",
}: {
  id: string;
  name: string;
  /** 不是人的东西（一把 Key）放图标，画成方块。 */
  icon?: ReactNode;
  size?: "sm" | "lg";
}) {
  return (
    <span
      className="dk-avatar dk-branded"
      data-size={size}
      data-shape={icon ? "tile" : undefined}
      style={paletteTint(id)}
      aria-hidden="true"
    >
      {icon ?? initialOf(name)}
    </span>
  );
}
