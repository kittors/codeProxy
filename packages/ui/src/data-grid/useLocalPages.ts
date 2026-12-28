import { useState } from "react";

/** 一次画这么多行：再多，每个单元格都要挂载一次，打开、搜索、勾选都会卡住。 */
export const LOCAL_PAGE_SIZE = 50;
export const LOCAL_PAGE_SIZES = [50, 100, 200] as const;

/**
 * 一次拿全的列表在本地分页。行数不超过一页时 paged 为 false，表格不出分页条。
 *
 * 什么时候回到第一页：排序或筛选换了内容。表格不知道页面怎么筛，用数据来认：第一行换了，或者
 * 行数一下变了不止一条。自动刷新、停用、删掉一条都不满足，留在原来那一页。
 */
export function useLocalPages<T>(rows: readonly T[], rowKey: (row: T) => string, enabled: boolean) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(LOCAL_PAGE_SIZE);
  const count = enabled ? rows.length : 0;
  const first = count > 0 ? rowKey(rows[0]) : undefined;
  const [seen, setSeen] = useState({ first, count });

  let current = Math.min(page, Math.max(1, Math.ceil(count / pageSize)));
  // 渲染期间就换算好，不先闪一下旧的那一页。
  if (seen.first !== first || seen.count !== count) {
    setSeen({ first, count });
    if (seen.first !== first || Math.abs(seen.count - count) > 1) {
      setPage(1);
      current = 1;
    }
  }

  return {
    paged: count > pageSize,
    page: current,
    pageSize,
    setPage,
    setPageSize: (next: number) => {
      // 眼前的第一行还留在屏幕上。
      setPage(Math.floor(((current - 1) * pageSize) / next) + 1);
      setPageSize(next);
    },
  };
}
