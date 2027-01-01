import { useTranslation } from "react-i18next";
import "./letter.css";

const SAMPLE_CODE = "482915";

/** 用户收到的那封验证码邮件，和后端 internal/signup/messages.go 排的是同一个样子，名字和地址跟着填的变。 */
export function LetterPreview({ name, address }: { name: string; address: string }) {
  const { t } = useTranslation();
  return (
    <div className="rg-letter" data-testid="mail-preview">
      <div className="rg-letter-bar">
        <span className="rg-letter-face" aria-hidden="true">
          {[...name][0]?.toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="rg-letter-from">
            {name} <span>{address || "noreply@example.com"}</span>
          </p>
          <p className="rg-letter-subject">{t("registration.letter.subject", { code: SAMPLE_CODE, name })}</p>
        </div>
      </div>
      <div className="rg-letter-page">
        <div className="rg-letter-card">
          <p className="rg-letter-title">{t("registration.letter.title")}</p>
          <p>{t("registration.letter.lead", { name })}</p>
          <p className="rg-letter-code">{SAMPLE_CODE}</p>
          <p className="rg-letter-muted">{t("registration.letter.note", { count: 10 })}</p>
          <p className="rg-letter-muted">{t("registration.letter.ignore")}</p>
        </div>
      </div>
    </div>
  );
}
