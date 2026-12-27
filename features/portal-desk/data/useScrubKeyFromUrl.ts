import { useEffect } from "react";

/** 老链接会把 Key 明文带在地址里，按给出的参数名依次找。 */
export function readKeyFromUrl(...names: string[]): string {
  try {
    const { searchParams } = new URL(window.location.href);
    return names.map((name) => searchParams.get(name)).find(Boolean)?.trim() ?? "";
  } catch {
    return "";
  }
}

/** 读走之后马上从地址栏抹掉，免得留在历史记录和截图里；老版本存在会话里的那份也一起清掉。 */
export function useScrubKeyFromUrl() {
  useEffect(() => {
    try {
      window.sessionStorage.removeItem("apiKeyLookup.lastApiKey.v1");
      const url = new URL(window.location.href);
      const found = ["api_key", "key"].filter((name) => url.searchParams.has(name));
      if (found.length === 0) return;
      for (const name of found) url.searchParams.delete(name);
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore
    }
  }, []);
}
