import { useLayoutEffect, useSyncExternalStore } from "react";
import "../styles/tokens.css";
import "../styles/desk.css";
import "../styles/controls.css";
import "../styles/shared.css";
import "../styles/phone.css";
import "../styles/look.css";
import { useStoredPortalLook } from "./portalLook";

let mounted = 0;

/**
 * 页面挂着时给 <html> 加上 data-skin="desk"（样式见 styles/tokens.css、desk.css），离开时去掉。
 * 加在根上而不是页面容器上：弹窗、菜单都 portal 到 body，只有根上的变量它们才继承得到。
 * 两页互相跳转时新页先挂、旧页后卸，所以按引用计数，不会在切换那一刻闪回控制台外观。
 *
 * 管理员定的疏密、文字大小和宽度也写在根上（data-portal-*，见 styles/look.css），同样离开时去掉。
 */
export function useDeskSkin() {
  const look = useStoredPortalLook();
  useLayoutEffect(() => {
    mounted += 1;
    document.documentElement.dataset.skin = "desk";
    return () => {
      mounted -= 1;
      if (mounted > 0) return;
      const { dataset } = document.documentElement;
      delete dataset.skin;
      delete dataset.portalDensity;
      delete dataset.portalText;
      delete dataset.portalWidth;
    };
  }, []);
  useLayoutEffect(() => {
    if (!look) return;
    const { dataset } = document.documentElement;
    dataset.portalDensity = look.density;
    dataset.portalText = look.text_size;
    dataset.portalWidth = look.width;
  }, [look]);
}

const PHONE = "(max-width: 47.99rem)";

/** 手机宽度。导航在手机上是底部栏、桌面是顶上一排，两套只渲染一套，读屏不会读到两遍。 */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia?.(PHONE);
      query?.addEventListener?.("change", notify);
      return () => query?.removeEventListener?.("change", notify);
    },
    () => window.matchMedia?.(PHONE).matches ?? false,
    () => false,
  );
}
