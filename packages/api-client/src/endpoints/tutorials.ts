import { apiClient } from "../client/client";
import type { PortalAudience } from "./portal-access";

/** 租户自己写的一篇使用教程（/tutorials）。后端用 capabilities.tutorials 声明有没有。 */
export interface Tutorial {
  id: string;
  title: string;
  summary: string;
  /** Markdown，外加面板自己认的几种写法，见 features/tutorials/model/parse.ts。 */
  body: string;
  /** 从哪一篇自带的复制来的。 */
  based_on?: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  version: number;
}

/** 两个页面各自显示哪几篇，按显示的顺序。自带的写 `builtin:` 开头的编号。空的就是不显示。 */
export type TutorialSelection = Record<PortalAudience, string[]>;

export interface TutorialLimits {
  title: number;
  summary: number;
  body: number;
  tutorials: number;
  /** 一个页面最多显示几篇。 */
  selected: number;
  image_bytes: number;
}

export interface TutorialLibrary {
  items: Tutorial[];
  selection: TutorialSelection;
  limits: TutorialLimits;
}

export interface TutorialDraft {
  title: string;
  summary: string;
  body: string;
  based_on?: string;
}

/** 读的人拿到的一篇。自带的只有编号，内容跟着面板走。 */
export interface PublicTutorial {
  id: string;
  title?: string;
  summary?: string;
  body?: string;
}

const itemPath = (id: string) => `/tutorials/${encodeURIComponent(id)}`;

export const tutorialsApi = {
  library: () => apiClient.get<TutorialLibrary>("/tutorials"),
  create: (draft: TutorialDraft) => apiClient.post<Tutorial>("/tutorials", draft),
  /** version 是打开编辑时的那一版；中途被别人改过，后端回 409 tutorial_changed。 */
  change: (id: string, draft: TutorialDraft & { version: number }) =>
    apiClient.put<Tutorial>(itemPath(id), draft),
  remove: (id: string) => apiClient.delete<void>(itemPath(id)),
  /** 只写要改的那个页面。 */
  select: (change: Partial<TutorialSelection>) =>
    apiClient.put<TutorialSelection>("/tutorials/selection", change),
  /** 图片原样放在请求体里；拿到的编号写进正文：`![说明](image:编号)`。 */
  addImage: (image: Blob) => apiClient.postBlob<{ id: string }>("/tutorials/images", image),
};
