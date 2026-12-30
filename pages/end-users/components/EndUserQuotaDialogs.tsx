import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  effectiveQuotaLimits,
  endUsersApi,
  type AccessPolicyCapabilities,
  type EndUser,
  type QuotaResetPeriod,
} from "@code-proxy/api-client";
import { useToast } from "@code-proxy/ui";
import { QuotaGrantModal, describeWindowParts, resettableWindows } from "@features/access-policy";
import { PeriodQuotaResetModal } from "@features/period-spending";
import { endUserLabel } from "../endUserForm";

/** 给某个用户加总额度，或把他按周期算的额度清零重来。 */
export interface EndUserQuotaRequest {
  action: "add" | "reset";
  user: EndUser;
}

/**
 * 用户的「加额度」和「重置额度」。两个放在一起，是因为它们常被弄混：今天的额度用完了，加总额度不管用，
 * 所以加额度的弹窗里能直接转到重置。
 */
export function EndUserQuotaDialogs({
  request,
  capabilities,
  onRequest,
  onDone,
}: {
  request: EndUserQuotaRequest | null;
  capabilities: AccessPolicyCapabilities;
  onRequest: (next: EndUserQuotaRequest | null) => void;
  onDone: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const adding = request?.action === "add" ? request.user : null;
  const resetting = request?.action === "reset" ? request.user : null;
  useEffect(() => setError(""), [resetting?.id]);

  const windows = resetting
    ? resettableWindows(effectiveQuotaLimits(resetting), resetting["model-rules"], resetting["quota-usage"])
    : [];

  const reset = async (periods: QuotaResetPeriod[]) => {
    if (!resetting || periods.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await endUsersApi.resetPeriodSpending(resetting.id, periods);
      notify({ type: "success", message: t("end_users.reset_period_spending_success") });
      onRequest(null);
      await onDone();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("end_users.reset_period_spending_failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <QuotaGrantModal
        target={adding ? { kind: "account", id: adding.id, name: endUserLabel(adding) } : null}
        onClose={() => onRequest(null)}
        onGranted={() => void onDone()}
        onReset={adding ? () => onRequest({ action: "reset", user: adding }) : undefined}
      />
      <PeriodQuotaResetModal
        open={resetting !== null}
        scope="account"
        subjectName={resetting ? endUserLabel(resetting) : ""}
        configuredLimits={resetting?.["period-spending-limits"]}
        periodSpendingItems={resetting?.["period-spending"]}
        lifetimeLimit={resetting?.["spending-limit"]}
        windows={
          capabilities.accessPolicy
            ? windows.map((item) => ({ period: item.window, description: describeWindowParts(t, item.parts) }))
            : undefined
        }
        busy={busy}
        error={error}
        onClose={() => onRequest(null)}
        onConfirm={(periods) => void reset(periods)}
      />
    </>
  );
}
