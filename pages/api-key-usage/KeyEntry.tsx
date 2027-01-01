import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { BusyIcon, rules, useFormValidation } from "@code-proxy/ui";
import { KeyRound } from "@code-proxy/ui/icons";
import { EntryTank } from "@features/portal-desk";
import { keepTenant, PORTAL_PATH } from "@features/portal-links";

/**
 * 自查页的入口：把 API Key 贴进水箱。不再先弹一个窗口，页面本身就是输入的地方。
 * 输入框是密码类型，旁边有人时不会把整串 Key 露出来；每打一个字水面就涨一点，表示字打进去了。
 */
export function KeyEntry({
  value,
  error,
  loading,
  onChange,
  onSubmit,
}: {
  value: string;
  /** 查询失败的原因（已本地化）。 */
  error: string | null;
  loading: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const formRef = useRef<HTMLFormElement | null>(null);
  const validation = useFormValidation({ apiKey: value }, { apiKey: [rules.required()] });
  const invalid = validation.error("apiKey");

  return (
    <section className="dk-entry" data-testid="apikey-usage-empty">
      <div className="dk-entry-copy">
        <p role="heading" aria-level={1}>
          {t("portal_desk.entry.key_heading")}
        </p>
        <p>{t("portal_desk.entry.key_lead")}</p>
        <div className="dk-entry-links">
          <Link to={keepTenant(PORTAL_PATH, search)} className="dk-link">
            {t("portal_desk.entry.have_account")}
          </Link>
        </div>
      </div>
      <EntryTank
        title={t("portal_desk.entry.key_prompt")}
        hint={t("portal_desk.entry.key_prompt_hint")}
        error={error ?? invalid}
        busy={loading}
        filled={value.length}
        formRef={formRef}
        onSubmit={() => {
          if (!validation.validate()) {
            validation.focusFirstInvalid(formRef.current);
            return;
          }
          onSubmit();
        }}
      >
        <div className="dk-slot" data-invalid={error || invalid ? "" : undefined}>
          <KeyRound size={16} aria-hidden="true" />
          <input
            type="password"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            aria-label={t("apikey_lookup.api_key_label")}
            placeholder="sk-…"
            aria-invalid={error || invalid ? true : undefined}
          />
        </div>
        <button
          type="submit"
          className="dk-go"
          disabled={loading}
          data-busy={loading ? "" : undefined}
          data-testid="apikey-usage-submit"
        >
          {loading ? <BusyIcon /> : null}
          {t("portal_desk.entry.key_submit")}
        </button>
        <p className="dk-entry-note">{t("apikey_usage.key_storage_hint")}</p>
      </EntryTank>
    </section>
  );
}
