import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { loaderText } from "./loaderText";
import scene from "./scene.svg?raw";

/**
 * 整页加载画面，和首屏 HTML 里的 #app-loader 是同一幅图、同一套样式（loader.css）。
 * 只给「整屏都还没有内容」的时候用；页面里某一块在等数据，用 SectionLoader 或骨架屏。
 */
export function PageLoader() {
  const { i18n } = useTranslation();

  // 挂到 body 上，避免被带滚动渐隐遮罩的主内容区裁切。
  return createPortal(
    <div className="rl-page" role="status">
      <div className="rl-stage">
        <span className="rl" dangerouslySetInnerHTML={{ __html: scene }} />
        <span className="rl-text">{loaderText(i18n.language)}</span>
      </div>
    </div>,
    document.body,
  );
}
