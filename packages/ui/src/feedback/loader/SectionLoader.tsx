import { useTranslation } from "react-i18next";
import { cn } from "../../utils/selectStyles";

/** 卡片或列表区域整块在等第一批数据时的占位：小号图案加一句话。内容形状已知时优先用骨架屏。 */
export function SectionLoader({ text, className }: { text?: string; className?: string }) {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-16 text-sm text-[var(--sn-label3)]",
        className,
      )}
    >
      <span className="rl rl-show">
        <svg className="rl-card" viewBox="0 0 104 54" fill="none" aria-hidden="true">
          <path
            className="rl-m"
            strokeDasharray="1 4.5"
            d="M4 28h28M72 28C80 28 87 9 95 9M72 28h23M72 28C80 28 87 47 95 47"
          />
          <path className="rl-ci" pathLength="100" d="M4 28h30" />
          <g className="rl-lane a">
            <path className="rl-track" pathLength="100" d="M71 28C79 28 87 9 95 9" />
            <circle className="rl-stop" cx="98" cy="9" r="3" />
          </g>
          <g className="rl-lane b">
            <path className="rl-track" pathLength="100" d="M71 28h24" />
            <circle className="rl-stop" cx="98" cy="28" r="3" />
          </g>
          <g className="rl-lane c">
            <path className="rl-track" pathLength="100" d="M71 28C79 28 87 47 95 47" />
            <circle className="rl-stop" cx="98" cy="47" r="3" />
          </g>
          <g className="rl-bot">
            <path d="M52 12.5V8.5" />
            <circle className="rl-bulb" cx="52" cy="5.5" r="2.6" />
            <path
              className="rl-fill"
              d="M42 12.8c6.7-.6 13.3-.6 20 0 4.9.4 7.6 3.1 8 8 .4 5 .4 10 0 15-.4 4.9-3.1 7.6-8 8-6.7.6-13.3.6-20 0-4.9-.4-7.6-3.1-8-8-.4-5-.4-10 0-15 .4-4.9 3.1-7.6 8-8Z"
            />
            <g className="rl-face">
              <path className="rl-eye" d="M43.5 23.5l5.5 4.8-5.5 4.8" />
              <path className="rl-eye" d="M54.5 33.3h6.5" />
            </g>
          </g>
        </svg>
      </span>
      <span>{text ?? t("ui.loading")}</span>
    </div>
  );
}
