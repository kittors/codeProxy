import type { ReactNode } from "react";
import { cn } from "../utils/selectStyles";
import { EmptyScene, type EmptySceneName } from "./empty/EmptyScene";

export type EmptyStateScene = EmptySceneName;

/** 没有指定场景时按文案猜一个。顺序有讲究：先看「出了什么事」，再看「缺的是什么」。 */
const GUESSES: [EmptyStateScene, RegExp][] = [
  ["search", /搜索|筛选|匹配|查找|filter|search|match|query|no results|найден|фильтр|совпад/],
  ["error", /失败|错误|异常|超时|error|fail|broken|unavailable|ошибк|не удалось/],
  ["lock", /权限|无权|禁止|锁定|受限|forbidden|denied|permission|lock|доступ/],
  ["update", /不支持|升级|旧版|版本|not support|unsupported|upgrade|newer|older|обнов|не поддерж/],
  ["off", /未启用|未开启|已关闭|停用|disabled|turned off|not enabled|отключ/],
  ["wallet", /订单|支付|套餐|充值|余额|订阅|order|payment|plan|top-?up|balance|заказ|плат|тариф/],
  ["people", /用户|成员|账号|user|member|account|пользоват|аккаунт/],
  ["chart", /用量|统计|趋势|图表|usage|statistic|trend|chart|статист|расход/],
  ["route", /规则|路由|分组|渠道|rule|rout|group|channel|правил|маршрут|групп|канал/],
  ["inbox", /日志|消息|通知|告警|记录|inbox|\blogs?\b|alert|notification|audit|record|журнал|запис/],
  ["folder", /文件|目录|导入|上传|模型|folder|file|import|upload|model|файл|модел/],
];

function guessScene(title: string, description?: string): EmptyStateScene {
  const text = `${title} ${description ?? ""}`.toLowerCase();
  // 「没有失败记录」「No errors」说的是好事，不能配一张出错的图。
  const nothingWrong =
    /(没有|暂无|尚无|无).{0,8}(失败|错误|异常|超时)|\bno\b.{0,24}(fail|error)|нет .{0,24}(ошибк|неудач)/i.test(title);
  return (
    GUESSES.find(([name, pattern]) => !(nothingWrong && name === "error") && pattern.test(text))?.[0] ??
    "idle"
  );
}

/**
 * 全站统一的「这里什么都没有」：一个会动的线条小场景（见 empty/EmptyScene），下面一句很轻的话。
 * 空状态是背景不是主角，所以字小、色浅，标题也只用中等字重。
 */
export function EmptyState({
  title = "",
  description,
  scene,
  compact = false,
  fill = false,
  heading = false,
  className,
  action,
}: {
  title?: string;
  description?: ReactNode;
  /** 不传则按文案挑一个；`null` 只留文字。 */
  scene?: EmptyStateScene | null;
  /** 用在卡片、抽屉这类放不下大图的地方。 */
  compact?: boolean;
  /**
   * 这一块内容区里只有它：把剩下的高度占满，自己在正中间。中间隔着的包装层不用管，
   * 样式会从最近的 `data-empty-host`（页面外壳、弹窗正文）一路撑到这里。
   */
  fill?: boolean;
  /** 整页只有它、没有别的页面标题时打开：标题用真正的标题元素，读屏能直接跳到。 */
  heading?: boolean;
  className?: string;
  action?: ReactNode;
}) {
  const name =
    scene === undefined
      ? guessScene(title, typeof description === "string" ? description : undefined)
      : scene;
  const Title = heading ? "h2" : "p";

  return (
    <div
      className={cn("es-state", compact && "es-state-sm", fill && "es-fill", className)}
      data-empty-state={name ?? ""}
    >
      {name ? <EmptyScene name={name} compact={compact} /> : null}
      {title ? <Title className="es-title">{title}</Title> : null}
      {description ? <p className="es-desc">{description}</p> : null}
      {action ? <div className="es-acts">{action}</div> : null}
    </div>
  );
}
