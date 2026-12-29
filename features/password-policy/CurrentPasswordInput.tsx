import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import { TextInput } from "@code-proxy/ui";

/**
 * 改密时的「当前密码」框：打开时一定是空的，只有用户自己动手才会有内容。
 *
 * 浏览器和密码管理器会把这个站点存过的旧密码填进来。管理端和门户同一个域名，填进来的往往是另一个账号的，
 * 遮成圆点又看不出不对，一提交就报「密码错误」。autoComplete="off" 对密码框无效，标成 new-password 又会让
 * 浏览器往这里填新生成的密码。所以在用户点按或按键之前保持只读（填充都跳过只读框），硬写进来的也不收。
 *
 * 聚焦不算动手：弹窗打开时会自动把焦点放进第一个框。用 Tab 切进来时，松开 Tab 的那一下就解锁。
 */
export const CurrentPasswordInput = forwardRef<
  HTMLInputElement,
  ComponentPropsWithoutRef<typeof TextInput>
>(function CurrentPasswordInput({ onChange, onPointerDown, onKeyDown, onKeyUp, ...props }, ref) {
  const [touched, setTouched] = useState(false);
  return (
    <TextInput
      type="password"
      autoComplete="current-password"
      {...props}
      ref={ref}
      readOnly={!touched || props.readOnly}
      onPointerDown={(event) => {
        setTouched(true);
        onPointerDown?.(event);
      }}
      onKeyDown={(event) => {
        setTouched(true);
        onKeyDown?.(event);
      }}
      onKeyUp={(event) => {
        if (event.key === "Tab") setTouched(true);
        onKeyUp?.(event);
      }}
      onChange={(event) => {
        if (touched) onChange?.(event);
      }}
    />
  );
});
