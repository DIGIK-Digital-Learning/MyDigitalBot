// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/openai/client", () => ({ openai: {} }));
vi.mock("@/lib/db/admin", () => ({
  getSupabaseAdminClient: () => ({ storage: { from: mocks.from } }),
}));
import { removeStagedAssistantFiles } from "@/lib/services/openai/openaiFiles.service";

const staged = (path, bucket = "assistant-uploads") => ({ bucket, path });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue({ remove: mocks.remove });
  mocks.remove.mockResolvedValue({ error: null });
});

describe("removeStagedAssistantFiles", () => {
  it("apaga as cópias da pasta da organização", async () => {
    await removeStagedAssistantFiles([staged("9/7/1-a.pdf"), staged("9/7/1-b..final.pdf")], 9);
    expect(mocks.from).toHaveBeenCalledWith("assistant-uploads");
    expect(mocks.remove).toHaveBeenCalledWith(["9/7/1-a.pdf", "9/7/1-b..final.pdf"]);
  });

  it("nunca toca noutra organização, noutra zona nem fora da pasta", async () => {
    await removeStagedAssistantFiles(
      [
        staged("90/7/a.pdf"),
        staged("9/../8/a.pdf"),
        staged("9/logo.png", "images"),
        staged("9/7/a.pdf", "broadcast-media"),
        {},
        null,
      ],
      9,
    );
    await removeStagedAssistantFiles([staged("/a.pdf")], "");
    await removeStagedAssistantFiles(undefined, 9);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("uma falha na limpeza fica registada e não estraga o envio", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.remove.mockResolvedValue({ error: new Error("storage em baixo") });
    await expect(removeStagedAssistantFiles([staged("9/7/a.pdf")], 9)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalled();
  });
});
