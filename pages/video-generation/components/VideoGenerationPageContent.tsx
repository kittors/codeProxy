import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { videoGenerationApi, type VideoGenerationModel } from "@code-proxy/api-client";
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
import {
  VIDEO_ENDPOINT_DOCS,
  VIDEO_STATUS_PATH,
  type SpecRow,
  type VideoEndpointDoc,
} from "./apiDocs";
import { VideoGenerationTestModal } from "./VideoGenerationTestModal";

export function VideoGenerationPageContent() {
  const { t } = useTranslation();

  const [models, setModels] = useState<VideoGenerationModel[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [mode, setMode] = useState<VideoEndpointDoc["mode"]>("text");
  const [testOpen, setTestOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void videoGenerationApi
      .getModels()
      .then((response) => {
        if (cancelled) return;
        setModels(response.models ?? []);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setModelsError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const doc = useMemo(
    () => VIDEO_ENDPOINT_DOCS.find((entry) => entry.mode === mode) ?? VIDEO_ENDPOINT_DOCS[0],
    [mode],
  );
  // `available` is undefined on an older server, which must not disable a working page.
  const anyModelAvailable = models.some((entry) => entry.available !== false);
  const disabled = !modelsError && models.length > 0 && !anyModelAvailable;

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        title={t("shell.nav_video_generation")}
        description={t("video_generation.call_description")}
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={() => setTestOpen(true)}
            disabled={models.length === 0 || !anyModelAvailable}
          >
            {t("video_generation.test_button")}
          </Button>
        }
      />

      <div className="space-y-4">
        {modelsError ? (
          <Callout tone="danger" role="alert">
            {modelsError}
          </Callout>
        ) : null}

        {disabled ? (
          <Callout tone="warning">
            {t("video_generation.no_channel_hint")}
          </Callout>
        ) : null}

        <div
          data-testid={disabled ? "video-generation-disabled-state" : undefined}
          className={disabled ? "space-y-4 opacity-60" : "space-y-4"}
          aria-disabled={disabled}
        >
          <Card title={t("video_generation.call_title")}>
            <div className="space-y-4">
              <Tabs
                value={mode}
                size="sm"
                onValueChange={(value) => setMode(value as VideoEndpointDoc["mode"])}
              >
                <TabsList>
                  {VIDEO_ENDPOINT_DOCS.map((entry) => (
                    <TabsTrigger key={entry.mode} value={entry.mode}>
                      {t(`video_generation.${entry.titleKey}`)}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {VIDEO_ENDPOINT_DOCS.map((entry) => (
                  <TabsContent key={entry.mode} value={entry.mode} className="mt-4">
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="text-sm font-semibold leading-5 text-sn-label">
                              {t(`video_generation.${entry.titleKey}`)}
                            </h4>
                            <p className="mt-1 text-xs leading-4 text-sn-label3">
                              {t(`video_generation.${entry.descriptionKey}`)}
                            </p>
                          </div>
                          <div className="flex max-w-full items-center gap-2 font-mono text-xs text-sn-label2">
                            <span className="rounded bg-sn-subtle px-2 py-0.5 font-semibold text-sn-label">
                              {entry.method}
                            </span>
                            <span className="truncate">{entry.path}</span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <CodeBlock code={entry.curl} label="curl" />
                      </div>
                    </div>
                  </TabsContent>
                ))}
              </Tabs>

              <p className="text-xs leading-5 text-sn-label3">
                {t("video_generation.status_endpoint_hint", { path: VIDEO_STATUS_PATH })}
              </p>
            </div>
          </Card>

          <div className="grid gap-4 2xl:grid-cols-2">
            <SpecTable
              title={t("video_generation.request_params_title")}
              rows={doc.requestRows}
              tableId="video-request-params"
            />
            <SpecTable
              title={t("video_generation.response_schema_title")}
              rows={doc.responseRows}
              tableId="video-response-schema"
            />
          </div>
        </div>
      </div>

      <VideoGenerationTestModal
        open={testOpen}
        models={models}
        mode={mode}
        onModeChange={setMode}
        onClose={() => setTestOpen(false)}
      />
    </div>
  );
}

function SpecTable({
  tableId,
  title,
  rows,
}: {
  tableId: string;
  title: string;
  rows: SpecRow[];
}) {
  const { t } = useTranslation();
  const columns = useMemo<DataGridColumn<SpecRow>[]>(
    () => [
      {
        id: "name",
        header: t("video_generation.table_param"),
        width: 148,
        minWidth: 112,
        cell: (row) => (
          <span className="min-w-0 whitespace-normal break-all font-mono text-xs leading-4 text-sn-label">
            {row.name}
          </span>
        ),
      },
      {
        id: "type",
        header: t("video_generation.table_type"),
        width: 68,
        minWidth: 56,
        cell: (row) => <span className="truncate font-mono text-xs text-sn-label2">{row.type}</span>,
      },
      {
        id: "required",
        header: t("video_generation.table_required"),
        width: 104,
        minWidth: 96,
        cell: (row) => (
          <span className="text-xs text-sn-label2">
            {row.required ? t("common.yes") : t("common.no")}
          </span>
        ),
      },
      {
        id: "description",
        header: t("video_generation.table_description"),
        width: 312,
        minWidth: 240,
        grow: true,
        cell: (row) => (
          <span className="whitespace-normal text-xs leading-4 text-sn-label2">
            {t(`video_generation.${row.descriptionKey}`)}
            {row.defaultValue ? ` (${t("video_generation.table_default")}: ${row.defaultValue})` : ""}
          </span>
        ),
      },
    ],
    [t],
  );

  return (
    <div
      data-testid="video-generation-spec-card"
      className={`overflow-hidden p-4 ${surface({ radius: "xl" })}`}
    >
      <h4 className="text-base font-semibold leading-6 text-sn-label">{title}</h4>
      <div className="mt-3">
        <DataGrid<SpecRow>
          id={tableId}
          frame={false}
          density="compact"
          fitColumns
          label={title}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.name}
        />
      </div>
    </div>
  );
}
