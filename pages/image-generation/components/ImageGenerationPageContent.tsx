import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Callout,
  Card,
  CodeBlock,
  DataGrid,
  PageHeader,
  surface,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type DataGridColumn,
} from "@code-proxy/ui";
import { useImageGenerationChannels } from "../hooks/useImageGenerationChannels";
import { VISIBLE_ENDPOINT_DOCS, type EndpointDoc, type SpecRow } from "./apiDocs";
import { ImageGenerationTestModal } from "./ImageGenerationTestModal";

type ImageMode = "generations" | "edits";

export function ImageGenerationPage() {
  const { t } = useTranslation();
  const [activeMode, setActiveMode] = useState<ImageMode>("generations");
  const {
    loading: channelsLoading,
    channels: availableChannels,
    failed: channelsFailed,
  } = useImageGenerationChannels();

  const [testOpen, setTestOpen] = useState(false);

  const disabled = !channelsLoading && availableChannels.length === 0;
  const activeDoc = useMemo(
    () => VISIBLE_ENDPOINT_DOCS.find((doc) => doc.mode === activeMode) ?? VISIBLE_ENDPOINT_DOCS[0],
    [activeMode],
  );

  const openTest = useCallback(() => {
    if (disabled || channelsLoading) return;
    setTestOpen(true);
  }, [channelsLoading, disabled]);

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title={t("shell.nav_image_generation")}
        description={t("image_generation.call_description")}
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={openTest}
            disabled={channelsLoading || disabled}
            aria-busy={channelsLoading}
          >
            {t("image_generation.open_test_button")}
          </Button>
        }
      />

      <div className="space-y-4">
        {disabled ? (
          <Callout tone="warning">
            {channelsFailed
              ? t("image_generation.channels_error")
              : t("image_generation.channels_empty")}
          </Callout>
        ) : null}

        <div
          data-testid={disabled ? "image-generation-disabled-state" : undefined}
          className={disabled ? "space-y-4 opacity-60" : "space-y-4"}
          aria-disabled={disabled}
        >
          <Card title={t("image_generation.call_title")}>
            <div className="space-y-4">
              <Tabs
                value={activeMode}
                size="sm"
                onValueChange={(value) => setActiveMode(value as ImageMode)}
              >
                <TabsList>
                  {VISIBLE_ENDPOINT_DOCS.map((doc) => (
                    <TabsTrigger key={doc.mode} value={doc.mode}>
                      {t(doc.titleKey)}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {VISIBLE_ENDPOINT_DOCS.map((doc) => (
                  <TabsContent key={doc.mode} value={doc.mode} className="mt-4">
                    <EndpointCallDoc doc={doc} />
                  </TabsContent>
                ))}
              </Tabs>
              <p className="text-xs leading-5 text-sn-label3">
                {t("image_generation.active_endpoint_hint", {
                  method: activeDoc.method,
                  path: activeDoc.path,
                })}
              </p>
            </div>
          </Card>

          <div className="grid gap-4 2xl:grid-cols-2">
            <SpecTable
              tableId="image-generation-request-params"
              title={t("image_generation.request_params_title")}
              rows={activeDoc.requestRows}
            />
            <SpecTable
              tableId="image-generation-response-schema"
              title={t("image_generation.response_schema_title")}
              rows={activeDoc.responseRows}
            />
          </div>
        </div>
      </div>

      <ImageGenerationTestModal open={testOpen} onClose={() => setTestOpen(false)} />
    </div>
  );
}

function EndpointCallDoc({ doc }: { doc: EndpointDoc }) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm font-semibold leading-5 text-sn-label">
              {t(doc.titleKey)}
            </h4>
            <p className="mt-1 text-xs leading-4 text-sn-label3">
              {t(doc.descriptionKey)}
            </p>
          </div>
          <div className="flex max-w-full items-center gap-2 font-mono text-xs text-sn-label2">
            <span className="rounded bg-sn-subtle px-2 py-0.5 font-semibold text-sn-label">
              {doc.method}
            </span>
            <span className="truncate">{doc.path}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4 text-sn-label3">
          <span className="font-mono">Authorization: Bearer YOUR_API_KEY</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{doc.contentType}</span>
        </div>
      </div>

      <div className="space-y-3">
        <CodeBlock code={doc.curl} label="curl" />
        <CodeBlock code={doc.geminiCurl} label={t("image_generation.gemini_curl_label")} />
      </div>
    </div>
  );
}

function SpecTable({ tableId, title, rows }: { tableId: string; title: string; rows: SpecRow[] }) {
  const { t } = useTranslation();
  const columns = useMemo<DataGridColumn<SpecRow>[]>(
    () => [
      {
        id: "name",
        header: t("image_generation.table_param"),
        width: 148,
        minWidth: 112,
        // 参数名可能很长（response_format），按字符折行而不是截断：说明文档要看全。
        cell: (row) => (
          <span className="min-w-0 whitespace-normal break-all font-mono text-xs leading-4 text-sn-label">{row.name}</span>
        ),
      },
      {
        id: "type",
        header: t("image_generation.table_type"),
        width: 68,
        minWidth: 56,
        cell: (row) => <span className="truncate font-mono text-xs text-sn-label2">{row.type}</span>,
      },
      {
        id: "required",
        header: t("image_generation.table_required"),
        width: 104,
        minWidth: 96,
        cell: (row) => (
          <span className="text-xs text-sn-label2">{row.required ? t("common.yes") : t("common.no")}</span>
        ),
      },
      {
        id: "description",
        header: t("image_generation.table_description"),
        width: 312,
        minWidth: 240,
        grow: true,
        cell: (row) => <span className="whitespace-normal text-xs leading-4 text-sn-label2">{t(row.descriptionKey)}</span>,
      },
    ],
    [t],
  );

  return (
    // 和上面的「调用方式」同一层：内容区上的第一层卡片，不套在调用卡片里。
    <div
      data-testid="image-generation-spec-card"
      className={`overflow-hidden p-4 ${surface({ radius: "xl" })}`}
    >
      <h4 className="text-base font-semibold leading-6 text-sn-label">{title}</h4>
      <div className="mt-3">
        {/* 卡片里的小表：不再套外框，按行收高。 */}
        <DataGrid<SpecRow>
          id={tableId}
          frame={false}
          density="compact"
          fitColumns
          rows={rows}
          columns={columns}
          rowKey={(row) => row.name}
          label={`${title} table`}
        />
      </div>
    </div>
  );
}
