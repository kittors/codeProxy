import type { ReactNode } from "react";
import { Reveal, Swap } from "@features/portal-desk";

/**
 * 输入框下面的那一行小字：要求是什么、哪里不对、是不是写错了。登录和注册的每个输入框都用它，不另做
 * 胶囊和气泡。出错时红的是输入框，字不跟着红：蓝水上的红字看不清。
 */
export function FieldLine({
  id,
  says,
  children,
}: {
  id?: string;
  says: string;
  children?: ReactNode;
}) {
  return (
    <Reveal open={Boolean(says)}>
      <p id={id} className="dk-line">
        <Swap id={says}>{children ?? says}</Swap>
      </p>
    </Reveal>
  );
}
