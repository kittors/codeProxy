import { formatUsd } from "@code-proxy/domain";
import { formatDateTime } from "@code-proxy/ui";

/** 送出去的额度：表格里对得齐，一律写到分。 */
export const usd = (value: number): string => formatUsd(value, { fractionDigits: 2 });

/** 时间写到分钟就够：到期、注册都不看秒，1280 宽的屏上两张表也不用横着滚。 */
export const minuteOf = (time: string | Date): string => formatDateTime(new Date(time).getTime()).slice(0, 16);
export const TIME_WIDTH = 144;
