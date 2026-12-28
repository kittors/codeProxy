import { useState } from "react";

/**
 * 前端分页。key 变了（换了筛选、排序、指标）就回到第一页：在渲染时换算，不先闪一下旧页。
 * 一页放得下时 paged 为 false，分页条整个不出现。
 */
export function usePaged<T>(items: readonly T[], firstSize: number, key: string) {
  const [state, setState] = useState({ key, page: 1 });
  const [pageSize, setPageSize] = useState(firstSize);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = state.key === key ? Math.min(state.page, pages) : 1;
  return {
    shown: items.slice((page - 1) * pageSize, page * pageSize),
    paged: items.length > pageSize,
    pagination: {
      page,
      pageSize,
      total: items.length,
      onPageChange: (next: number) => setState({ key, page: next }),
      onPageSizeChange: (next: number) => {
        // 换每页条数时让眼前第一条还留在屏幕上。
        setState({ key, page: Math.floor(((page - 1) * pageSize) / next) + 1 });
        setPageSize(next);
      },
    },
  };
}
