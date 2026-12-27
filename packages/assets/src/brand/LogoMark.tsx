/**
 * CliRelay 品牌标记：漂在水面上的命令提示符。
 *
 * 图形语义：`>` 是命令行，水位是额度（和门户首页的水箱同一个意思），橙色浮标是正在转发的请求，
 * 坐在浪谷里。蓝色底板自带明暗，深浅两种界面共用一份颜色，不跟随主题反转。
 *
 * 水面那条路径自己带着底部两个圆角，不用 clipPath：同一页会出现好几个标记，
 * clipPath 的 id 会互相撞上。
 *
 * favicon.svg、favicon-32/192.png、apple-touch-icon.png 和 og-image.png 都由同一份图形导出
 * （apps/admin-panel/public/assets/brand），改这里的路径时要一起重新导出，并把两个入口 HTML 里的
 * `?v=` 加一（这个目录按一年缓存）。apple-touch-icon 用直角底板，iOS 会自己裁圆角。
 */

const SKY = "#3f82ff";
const WATER = "#1a50dc";
const BUOY = "#ffa51f";

export interface LogoMarkProps {
  /** 标记边长（px），标记是正方形。 */
  size?: number;
  className?: string;
  /** 传入后标记会作为有语义的图片暴露给读屏；不传则视为纯装饰。 */
  title?: string;
}

export function LogoMark({ size = 32, className, title }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <rect width="64" height="64" rx="16" fill={SKY} />
      <path
        d="M0 40C9 31 19 32 29 39.5C40 47.5 53 47 64 37V48A16 16 0 0 1 48 64H16A16 16 0 0 1 0 48Z"
        fill={WATER}
      />
      <path
        d="M17.5 18L31.5 32L17.5 46"
        fill="none"
        stroke="#fff"
        strokeWidth="9.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="42" r="7" fill={BUOY} />
    </svg>
  );
}
