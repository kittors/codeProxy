import { useCallback, useEffect, useState } from "react";
import { keyTemplatesApi, type KeyTemplate } from "@code-proxy/api-client";

/**
 * 门户用户自己的 Key 权限模板。enabled 为假（管理员没开放、弹窗没打开）时不请求。
 * token 变了就重读一遍：Key 列表刷新过，模板也可能在别处改过。
 */
export function useKeyTemplates(enabled: boolean, token?: unknown) {
  const [state, setState] = useState<{ items?: KeyTemplate[]; limit: number; error: boolean }>({
    limit: 0,
    error: false,
  });
  const [turn, setTurn] = useState(0);
  const reload = useCallback(() => setTurn((current) => current + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    keyTemplatesApi.list().then(
      ({ items, limit }) => alive && setState({ items, limit, error: false }),
      // 读过一次的先留着，不因为一次失败把整栏清空。
      () => alive && setState((current) => ({ ...current, error: true })),
    );
    return () => {
      alive = false;
    };
  }, [enabled, token, turn]);

  return { ...state, reload };
}
