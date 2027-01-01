import { formatUsd } from "@code-proxy/domain";

/** 送出去的多半是整数，写 $5，不写 $5.00；有零头才写到分。一起出现的几笔用同样的位数。 */
export const giftFormat = (...amounts: number[]) => {
  const options = amounts.every(Number.isInteger) ? { fractionDigits: 0 } : {};
  return (value: number) => formatUsd(value, options);
};

export const gift = (amount: number) => giftFormat(amount)(amount);
