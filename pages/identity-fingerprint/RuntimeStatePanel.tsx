import { useTranslation } from "react-i18next";
import { Trash2 } from "@code-proxy/ui/icons";
import type {
  IdentityFingerprintEffectiveRecord,
  IdentityFingerprintLearnedRecord,
  IdentityFingerprintProviderStatus,
} from "@code-proxy/api-client/endpoints/identity-fingerprint";
import { Button } from "@code-proxy/ui";
import {
  KeyValueList,
  PreviewRow,
  RecordHeader,
  SimplePanel,
  SourceBadge,
  SourcePill,
} from "./components/FingerprintPanels";
import {
  FIELD_LABEL_KEYS,
  formatTimestamp,
  orderedFieldEntries,
  orderedStringEntries,
  providerLabel,
  type RuntimeProvider,
} from "./fingerprintMerge";

export interface RuntimeStatePanelProps {
  provider: RuntimeProvider;
  status: IdentityFingerprintProviderStatus;
  learned: IdentityFingerprintLearnedRecord[];
  effective: IdentityFingerprintEffectiveRecord[];
  disabled?: boolean;
  onClear: (provider: RuntimeProvider, accountKey: string) => void;
}

export function RuntimeStatePanel({
  provider,
  status,
  learned,
  effective,
  disabled,
  onClear,
}: RuntimeStatePanelProps) {
  const { t } = useTranslation();
  const label = providerLabel(provider);
  return (
    <SimplePanel
      title={t("identity_fingerprint.learned_title", { provider: label })}
      description={t("identity_fingerprint.learned_desc")}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <SourcePill tone={status.enabled ? "learned" : "default"}>
          {status.enabled
            ? t("identity_fingerprint.status_enabled")
            : t("identity_fingerprint.status_disabled")}
        </SourcePill>
        <span className="text-sn-label3">
          {t("identity_fingerprint.learned_count", {
            count: status.learned_count ?? learned.length,
          })}
        </span>
      </div>

      {effective.length > 0 ? (
        <div className="space-y-3">
          <h4 className="text-xs font-medium text-sn-label3">
            {t("identity_fingerprint.effective_title")}
          </h4>
          {effective.map((record, index) => (
            <div
              key={`${record.account_key || "default"}-${index}`}
              className="rounded-xl border border-sn-line bg-sn-raised p-3"
            >
              <RecordHeader
                accountKey={record.account_key}
                authSubjectId={record.auth_subject_id}
                product={record.client_product}
                version={record.version}
              />
              <div className="mt-3 space-y-2">
                {orderedFieldEntries(provider, record.fields).map(([field, fieldValue]) => (
                  <div key={field} className="py-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-sn-label2">
                        {t(FIELD_LABEL_KEYS[field] ?? field)}
                      </span>
                      <SourceBadge source={fieldValue.source} />
                    </div>
                    <div className="mt-1 break-all text-xs text-sn-label">
                      {fieldValue.value || "-"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-sn-line bg-sn-raised px-3 py-2 text-xs leading-5 text-sn-label3">
          {t("identity_fingerprint.no_effective_records")}
        </p>
      )}

      {learned.length > 0 ? (
        <div className="space-y-3">
          <h4 className="text-xs font-medium text-sn-label3">
            {t("identity_fingerprint.learned_records_title")}
          </h4>
          {learned.map((record) => (
            <div
              key={record.account_key}
              className="space-y-2 rounded-xl border border-sn-line bg-sn-raised p-3"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <RecordHeader
                  accountKey={record.account_key}
                  authSubjectId={record.auth_subject_id}
                  product={record.client_product}
                  variant={record.client_variant}
                  version={record.version}
                />
                <Button
                  variant="secondary"
                  onClick={() => onClear(provider, record.account_key)}
                  disabled={disabled}
                >
                  <Trash2 size={14} />
                  {t("identity_fingerprint.clear_learned")}
                </Button>
              </div>
              <PreviewRow
                label={t("identity_fingerprint.last_seen")}
                value={formatTimestamp(record.last_seen_at)}
              />
              <KeyValueList
                title={t("identity_fingerprint.learned_fields")}
                entries={orderedStringEntries(provider, record.fields)}
              />
              <KeyValueList
                title={t("identity_fingerprint.observed_headers")}
                entries={Object.entries(record.observed_headers ?? {}).sort(([a], [b]) =>
                  a.localeCompare(b),
                )}
              />
            </div>
          ))}
        </div>
      ) : null}
    </SimplePanel>
  );
}
