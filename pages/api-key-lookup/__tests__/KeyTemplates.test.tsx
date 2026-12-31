import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@code-proxy/i18n";
import {
  ApiError,
  emptyQuotaMatrix,
  normalizeEndUser,
  normalizeEndUserAPIKey,
  type KeyTemplate,
} from "@code-proxy/api-client";
import { ThemeProvider, ToastProvider } from "@code-proxy/ui";
import { KeyTemplates } from "../components/KeyTemplates";
import { PortalKeyEditor, type PortalKeyEditorState } from "../components/PortalKeyEditor";
import { NO_PORTAL_GRANTS, type PortalGrants } from "../portalGrants";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  createKey: vi.fn(),
  updateKey: vi.fn(),
}));

vi.mock("@code-proxy/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@code-proxy/api-client")>();
  return {
    ...actual,
    keyTemplatesApi: { list: mocks.list, create: mocks.create, update: mocks.update, remove: mocks.remove },
    portalApi: { ...actual.portalApi, createKey: mocks.createKey, updateKey: mocks.updateKey },
  };
});

const day = (cost: number) => {
  const limits = emptyQuotaMatrix();
  limits.cost.day = cost;
  return limits;
};
const interns: KeyTemplate = {
  id: "tpl-1",
  name: "Interns",
  "quota-limits": day(10),
  "model-rules": [],
  key_ids: ["k1"],
  version: 3,
};
const account = normalizeEndUser({
  id: "user-1",
  tenant_id: "t1",
  username: "alice",
  status: "active",
  must_change_password: false,
  created_at: "",
  updated_at: "",
  version: 1,
  "quota-limits": day(50),
});
const key = (id: string, name: string, more: Record<string, unknown> = {}) =>
  normalizeEndUserAPIKey({
    id,
    tenant_id: "t1",
    end_user_id: "user-1",
    name,
    disabled: false,
    is_default: false,
    "quota-limits": day(5),
    "model-rules": [],
    ...more,
  });
const laptop = key("k1", "laptop", { template_id: "tpl-1", template_name: "Interns", "quota-limits": day(10) });
const server = key("k2", "server");
const capabilities = {
  accessPolicy: true,
  modelFallback: true,
  batchProfileBinding: true,
  createWithProfile: true,
  ownedKeyAdmin: true,
} as Parameters<typeof PortalKeyEditor>[0]["capabilities"];
const conflict = (code: string) =>
  new ApiError({ message: code, status: 409, payload: { error: { code, message: code } } });

const show = (node: React.ReactNode) =>
  render(
    <ThemeProvider>
      <ToastProvider>{node}</ToastProvider>
    </ThemeProvider>,
  );

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
  mocks.list.mockResolvedValue({ items: [interns], limit: 20 });
  for (const call of [mocks.create, mocks.update, mocks.updateKey, mocks.remove]) call.mockResolvedValue(interns);
  mocks.createKey.mockResolvedValue({ api_key: server, plaintext_key: "sk-new" });
});

describe("KeyTemplates", () => {
  const changed = vi.fn();
  const section = () =>
    show(
      <KeyTemplates
        account={account}
        keys={[laptop, server]}
        capabilities={capabilities}
        catalog={[]}
        onKeysChanged={changed}
      />,
    );

  test("each template says what it limits and which keys follow it", async () => {
    section();
    const card = (await screen.findByText("Interns")).closest("li")!;
    expect(within(card).getByText("laptop")).toBeInTheDocument();
    expect(within(card).queryByText("server")).not.toBeInTheDocument();
    expect(card).toHaveTextContent("$10");
  });

  test("changing one warns about its keys, saves the whole template and reloads the keys", async () => {
    const user = userEvent.setup();
    section();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("tab", { name: /Quota/ }));
    expect(within(dialog).getByText("Saving also changes the 1 key on this template.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("tpl-1", 3, { name: "Interns", limits: day(10), rules: [] }),
    );
    expect(changed).toHaveBeenCalled();
  });

  test("a change made elsewhere keeps what was typed and saves over it the second time", async () => {
    const user = userEvent.setup();
    mocks.update.mockRejectedValueOnce(conflict("key_template_version_conflict"));
    section();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: "Template name" });
    await user.clear(name);
    await user.type(name, "Trainees");
    mocks.list.mockResolvedValue({ items: [{ ...interns, version: 4 }], limit: 20 });
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/changed elsewhere/);
    expect(name).toHaveValue("Trainees");
    await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenLastCalledWith("tpl-1", 4, expect.objectContaining({ name: "Trainees" })),
    );
  });

  test("a new one, and a name the server refuses", async () => {
    const user = userEvent.setup();
    mocks.list.mockResolvedValue({ items: [], limit: 20 });
    mocks.create.mockRejectedValueOnce(conflict("duplicate_key_template_name"));
    section();
    expect(await screen.findByText(/No templates yet/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New template" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByRole("textbox", { name: "Template name" }), "Interns");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("There is already a template with this name.");
  });

  test("deleting asks first; a list that cannot be read offers another try", async () => {
    const user = userEvent.setup();
    section();
    await user.click(await screen.findByRole("button", { name: "Delete template Interns" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith("tpl-1"));

    mocks.list.mockReset().mockRejectedValueOnce(new Error("down")).mockResolvedValue({ items: [interns], limit: 1 });
    show(<KeyTemplates account={account} keys={[]} capabilities={capabilities} catalog={[]} onKeysChanged={changed} />);
    await user.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByText("You have reached the limit of 1 template.")).toBeInTheDocument();
  });
});

describe("PortalKeyEditor", () => {
  const editor = (state: PortalKeyEditorState, grants: Partial<PortalGrants>) =>
    show(
      <PortalKeyEditor
        state={state}
        account={account}
        keys={[laptop, server]}
        capabilities={capabilities}
        grants={{ ...NO_PORTAL_GRANTS, ...grants }}
        catalog={[]}
        busy={false}
        onBusyChange={() => undefined}
        onCreated={async () => undefined}
        onSaved={async () => undefined}
        onClose={() => undefined}
      />,
    );

  test("a key can be put on a template, which then sets its limits", async () => {
    const user = userEvent.setup();
    editor({ mode: "edit", key: server }, { keyTemplates: true });
    await user.click(await screen.findByRole("radio", { name: /Interns/ }));
    expect(screen.queryByRole("tab", { name: /Quota/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("k2", { template_id: "tpl-1" }));
  });

  test("taking it off keeps the limits it has, ready to be changed", async () => {
    const user = userEvent.setup();
    editor({ mode: "edit", key: laptop }, { keyTemplates: true });
    await waitFor(() => expect(screen.getByRole("radio", { name: /Interns/ })).toBeChecked());
    await user.click(screen.getByRole("radio", { name: /Its own settings/ }));
    expect(screen.getByRole("tab", { name: /Quota/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("k1", { template_id: "" }));
  });

  test("without templates nothing asks for them", async () => {
    editor({ mode: "create" }, {});
    expect(await screen.findByRole("tab", { name: /Quota/ })).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  test("where the administrator sets the limits, only the name can be given", async () => {
    const user = userEvent.setup();
    const { unmount } = editor({ mode: "edit", key: laptop }, { keyLimits: false });
    const name = await screen.findByRole("textbox");
    await user.clear(name);
    await user.type(name, "server");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.updateKey).not.toHaveBeenCalled();
    await user.type(name, " 2");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateKey).toHaveBeenCalledWith("k1", { name: "server 2" }));
    unmount();

    editor({ mode: "create" }, { keyLimits: false });
    await user.type(await screen.findByRole("textbox"), "phone");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(mocks.createKey).toHaveBeenCalledWith({ name: "phone" }));
  });
});
