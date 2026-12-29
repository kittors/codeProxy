import { NoticeLetter } from "./NoticeLetter";
import type { Notice } from "./notices";
import "../styles/tokens.css";

/** 后台写公告时放在旁边的样子：就是用户会收到的那封信，只能看，不能点。 */
export function NoticePreview({ notice }: { notice: Omit<Notice, "id"> }) {
  return (
    <div className="dk-tokens dk-letter-preview" data-testid="announcement-preview" inert>
      <NoticeLetter notice={notice} />
    </div>
  );
}
