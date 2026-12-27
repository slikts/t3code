import { parseDiffFromFile } from "@pierre/diffs";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { StyledDiffCodeView } from "./StyledDiffCodeView";

it("colours Nushell code in a diff", async () => {
  const fileDiff = parseDiffFromFile(
    { name: "a.nu", contents: "" },
    { name: "a.nu", contents: 'def greet [name: string] { $"hi ($name)" }\n' },
  );
  await using _screen = await render(
    <StyledDiffCodeView
      className="h-[600px] w-[800px]"
      items={[{ type: "diff", id: "a.nu", fileDiff, version: 0 }]}
      options={{ theme: "pierre-dark", diffStyle: "unified" }}
    />,
  );
  await vi.waitFor(
    () => {
      const diff = document
        .querySelector("diffs-container")
        ?.shadowRoot?.querySelector("[data-diff]");
      expect(diff?.textContent).toContain("def greet");
      const styles = [...diff!.querySelectorAll("[data-line] span[style]")].map((token) =>
        token.getAttribute("style"),
      );
      expect(new Set(styles).size).toBeGreaterThan(2);
    },
    { timeout: 10_000 },
  );
});
