import { TriangleAlert } from "@code-proxy/ui/icons";
import { useTranslation } from "react-i18next";
import { Button, Callout, EmptyState, Modal, OverflowTooltip, StatusTag, Tag } from "@code-proxy/ui";

/**
 * 渠道分组的「异常原因」：分组里引用了已经删除的渠道。列出这些渠道，并给出「查看并清理」直达编辑器。
 * 从 RoutingConfigEditor 拆出来（那个文件卡在行数棘轮上）。
 */
export function RoutingIssueModal({
  open,
  groupName,
  staleChannels,
  disabled,
  onClose,
  onCleanup,
}: {
  open: boolean;
  groupName: string;
  staleChannels: { id: string; name: string }[];
  disabled?: boolean;
  onClose: () => void;
  onCleanup: () => void;
}) {
  const { t } = useTranslation();
  const hasIssues = staleChannels.length > 0;
  return (
    <Modal
      open={open}
      title={t("channel_groups_page.issue_modal_title")}
      description={t("channel_groups_page.issue_modal_desc", { group: groupName })}
      icon={<TriangleAlert />}
      tone={hasIssues ? "danger" : "neutral"}
      onClose={onClose}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("common.close")}
          </Button>
          {hasIssues ? (
            <Button variant="primary" onClick={onCleanup} disabled={disabled}>
              {t("channel_groups_page.view_and_cleanup")}
            </Button>
          ) : null}
        </>
      }
    >
      {hasIssues ? (
        <div className="space-y-4">
          <Callout
            tone="danger"
            title={t("channel_groups_page.stale_alert_title")}
            actions={
              <Tag className="bg-sn-raised text-sn-danger">
                {t("channel_groups_page.deleted_channels_count", { count: staleChannels.length })}
              </Tag>
            }
          >
            {t("channel_groups_page.stale_alert_message", { count: staleChannels.length })}
          </Callout>
          <div className="overflow-hidden rounded-xl bg-sn-subtle">
            <div className="grid grid-cols-[minmax(0,1fr)_88px] px-3 py-2 text-xs font-medium text-sn-label3">
              <span>{t("channel_groups_page.table_channels")}</span>
              <span className="text-center">{t("channel_groups_page.table_status")}</span>
            </div>
            <ul className="divide-y divide-sn-line">
              {staleChannels.map((channel) => (
                <li
                  key={channel.id}
                  className="grid grid-cols-[minmax(0,1fr)_88px] items-center gap-3 px-3 py-2 text-sm"
                >
                  <OverflowTooltip content={channel.name} className="block min-w-0">
                    <span className="block truncate font-medium text-sn-label">{channel.name}</span>
                  </OverflowTooltip>
                  <div className="flex justify-center">
                    <StatusTag tone="bad">{t("channel_groups_page.deleted_badge")}</StatusTag>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <EmptyState compact title={t("channel_groups_page.issue_modal_empty")} />
      )}
    </Modal>
  );
}
