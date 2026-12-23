/**
 * 把文字写进系统剪贴板，返回是否真的写成功。面板里所有「复制」都走这里，不要直接调
 * navigator.clipboard：浏览器只在 HTTPS 或 localhost 下提供它，用 http://<IP>:8317 打开面板时
 * 它是 undefined，直接调用就是「复制失败」或点了没反应。
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyWithTextarea(text);
  }
}

/** 旧式复制：选中一个临时输入框再执行 copy，不要求 HTTPS，也不需要剪贴板权限。 */
function copyWithTextarea(text: string): boolean {
  const previousFocus = document.activeElement;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.readOnly = true;
  textarea.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  // 原生 <dialog>.showModal() 打开时，最上层弹窗以外的元素都会被浏览器锁住（inert），拿不到焦点。
  // 所以从里往外逐个试，挂到第一个能聚焦的位置。
  const dialogs = Array.from(document.querySelectorAll("dialog[open]")).reverse();
  try {
    for (const host of [...dialogs, document.body]) {
      host.append(textarea);
      textarea.focus({ preventScroll: true });
      if (document.activeElement === textarea) break;
    }
    // 没拿到焦点时 execCommand("copy") 照样返回 true，剪贴板却没有变：宁可报失败，也不能假装成功。
    if (document.activeElement !== textarea) return false;
    textarea.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
    // 焦点还给刚才点的按钮，键盘用户不会被甩回弹窗开头。
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
  }
}
