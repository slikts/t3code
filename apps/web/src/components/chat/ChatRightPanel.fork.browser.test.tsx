import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "~/index.css";
// The route loads ChatView lazily; importing it here keeps its first transform out of the timeout.
import "~/components/ChatView";
import { useRightPanelStore } from "~/rightPanelStore";
import { useTerminalUiStateStore } from "~/terminalUiStateStore";
import {
  ENVIRONMENT_ID,
  type FakeDriver,
  installFakeEnvironment,
  threadWithHistory,
} from "../../../test/fakeEnvironment";
import { openApp } from "../../../test/openApp";
import { act } from "../../../test/render";

vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [original, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...original, layer: Layer.succeed(original.ConnectionDriver, fakeDriver) };
  },
);

const WINDOW = 2928;
const BEZEL = WINDOW / 2;

it("starts at the bezel between two screens, or leaves room there for open details", async () => {
  const thread = threadWithHistory("thread-panel", 1);
  const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
  using _environment = installFakeEnvironment([thread]);
  await page.viewport(WINDOW, 1200);
  // A width dragged earlier must not bring the old size back.
  localStorage.setItem(`t3code:preview-panel-width:${ENVIRONMENT_ID}:${thread.id}`, "540");
  await using _app = await openApp(`/${ENVIRONMENT_ID}/${thread.id}`);
  await expect.element(page.getByTestId("composer-editor")).toBeVisible();
  act(() => useRightPanelStore.getState().open(ref, "diff"));

  const width = () =>
    document
      .querySelector<HTMLElement>("[data-workspace-focus-key^='panel:']")
      ?.style.getPropertyValue("--resizable-width");
  // The details are open by default: 280 wide, with a gap of 12 on both sides.
  await vi.waitFor(() => expect(width()).toBe(`${BEZEL - 304}px`), { timeout: 10_000 });

  act(() => useRightPanelStore.getState().toggleThreadPanel(ref, "inline"));
  await vi.waitFor(() => expect(width()).toBe(`${BEZEL}px`), { timeout: 10_000 });
});

it("keeps the chat and its terminals on one screen, with the panel open or closed", async () => {
  const thread = threadWithHistory("thread-one-screen", 1);
  const ref = scopeThreadRef(ENVIRONMENT_ID, thread.id);
  using _environment = installFakeEnvironment([thread]);
  await page.viewport(WINDOW, 1200);
  await using _app = await openApp(`/${ENVIRONMENT_ID}/${thread.id}`);
  await expect.element(page.getByTestId("composer-editor")).toBeVisible();
  act(() => useTerminalUiStateStore.getState().setTerminalOpen(ref, true));

  const right = (selector: string) =>
    document.querySelector(selector)?.getBoundingClientRect().right;
  const ends = (chat: number, terminal: number) =>
    vi.waitFor(
      () =>
        expect({
          chat: right("[data-chat-workspace-drop-target]"),
          terminal: right("[data-terminal-owner=drawer]"),
        }).toEqual({ chat, terminal }),
      { timeout: 10_000 },
    );
  const panel = useRightPanelStore.getState();

  // The details are the only part of the chat past the bezel.
  await ends(BEZEL + 304, BEZEL);
  act(() => panel.show(ref));
  await ends(BEZEL + 304, BEZEL);
  act(() => panel.toggleThreadPanel(ref, "inline"));
  await ends(BEZEL, BEZEL);
  act(() => panel.close(ref));
  await ends(BEZEL, BEZEL);

  // A window on one of the screens has no bezel, so they take all of it.
  await page.viewport(1200, 2154);
  await ends(1200, 1200);
});
