import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ upload: vi.fn(), can: vi.fn() }));
vi.mock("@/app/[locale]/(app)/broadcast/lib/broadcastUploads.api", () => ({
  uploadBroadcastFiles: mocks.upload,
}));
vi.mock("@/app/PermissionsContext", () => ({ default: () => ({ can: mocks.can }) }));

import useComposerAttachments from "@/app/[locale]/(app)/broadcast/hooks/useComposerAttachments";
import { broadcastMediaPathFromUrl } from "@/lib/uploads/broadcastMedia";
import { formatMegabytes, mediaSpace, missingMediaSpace } from "@/lib/uploads/mediaSpace";

const MB = 1024 * 1024;
const LIMIT = 100 * MB;
const urlOf = (name) => `https://x.test/storage/v1/object/public/broadcast-media/broadcasts/7/${name}`;

describe("contas do espaço", () => {
  it.each([
    [0, 0, "ok"],
    [1, 1, "ok"],
    [79.9 * MB, 79, "ok"],
    [80 * MB, 80, "high"],
    [95 * MB, 95, "critical"],
    [99.99 * MB, 99, "critical"],
    [100 * MB, 100, "full"],
    [130 * MB, 100, "full"],
  ])("%d bytes usados → %d%% (%s)", (usedBytes, percent, level) => {
    expect(mediaSpace({ usedBytes, limitBytes: LIMIT })).toMatchObject({ percent, level });
  });

  it("sem limite conhecido, não mostra nem bloqueia", () => {
    expect(mediaSpace(null)).toBeNull();
    expect(missingMediaSpace(null, [{ size: 500 * MB }])).toBe(0);
  });

  it("soma todos os ficheiros escolhidos", () => {
    const usage = { usedBytes: 90 * MB, limitBytes: LIMIT };
    expect(missingMediaSpace(usage, [{ size: 5 * MB }, { size: 5 * MB }])).toBe(0);
    expect(missingMediaSpace(usage, [{ size: 5 * MB }, { size: 6 * MB }])).toBe(MB);
  });

  it("escreve na língua do ecrã, e o que falta nunca aparece como zero", () => {
    expect(formatMegabytes(1.84 * MB, "pt")).toBe("1,8 MB");
    expect(formatMegabytes(1.84 * MB, "en")).toBe("1.8 MB");
    expect(formatMegabytes(300, "pt", { roundUp: true })).toBe("0,1 MB");
  });

  it("só reconhece o caminho dos nossos ficheiros", () => {
    expect(broadcastMediaPathFromUrl(urlOf("1-a-x.png"))).toBe("broadcasts/7/1-a-x.png");
    expect(broadcastMediaPathFromUrl("https://x.test/images/broadcasts/7/x.png")).toBeNull();
    expect(broadcastMediaPathFromUrl(null)).toBeNull();
  });
});

describe("anexos da mensagem", () => {
  const fetchMock = vi.fn();
  const alert = vi.fn();
  let usage;

  const released = () =>
    fetchMock.mock.calls
      .filter(([url]) => url === "/api/media/release")
      .map(([, init]) => JSON.parse(init.body).path);
  const pick = (...files) => ({ target: { files } });
  const file = (name, size = MB, type = "image/png") => ({ name, size, type });

  /* `others`: ficheiros dos outros passos da sequência. */
  const setup = (others = []) =>
    renderHook(() => {
      const [composerFiles, setComposerFiles] = useState([]);
      const attachments = useComposerAttachments({
        orgId: 7,
        channel: "teams",
        translation: (key, values) => (values ? `${key}:${JSON.stringify(values)}` : key),
        showAlert: alert,
        composerFiles,
        allFiles: [...composerFiles, ...others],
        setComposerFiles,
        filesPerMessageLimit: null,
        fileSizeLimitMb: 50,
        fileSizeLimitBytes: 50 * MB,
      });
      return { attachments, composerFiles };
    }).result;

  beforeEach(() => {
    vi.clearAllMocks();
    usage = { usedBytes: 0, limitBytes: LIMIT };
    mocks.can.mockReturnValue(true);
    mocks.upload.mockImplementation(async (_org, files) =>
      files.map((f) => ({ url: urlOf(f.name), name: f.name, contentType: f.type, size: f.size })),
    );
    fetchMock.mockImplementation(async (url) => ({
      ok: usage !== null || !url.startsWith("/api/media/usage"),
      json: async () => usage,
    }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sem espaço, avisa ao escolher e não carrega nada", async () => {
    usage = { usedBytes: 98 * MB, limitBytes: LIMIT };
    const hook = setup();
    await act(() => hook.current.attachments.handlePickFiles(pick(file("a.png", 3 * MB))));

    expect(mocks.upload).not.toHaveBeenCalled();
    expect(hook.current.composerFiles).toHaveLength(0);
    const { title, message } = alert.mock.calls[0][0];
    expect(title).toBe("Broadcast.composer.noSpaceTitle");
    expect(message).toContain("Broadcast.composer.noSpace");
    expect(message).toMatch(/"missing":"1 MB"/);
    expect(message).toContain("Media.space.howToFree");
  });

  it("quem não pode eliminar é mandado falar com um gestor", async () => {
    usage = { usedBytes: LIMIT, limitBytes: LIMIT };
    mocks.can.mockReturnValue(false);
    const hook = setup();
    await act(() => hook.current.attachments.handlePickFiles(pick(file("a.png"))));
    expect(alert.mock.calls[0][0].message).toContain("Media.space.askManager");
  });

  it("uma imagem da IA sem espaço também é explicada", async () => {
    usage = { usedBytes: LIMIT, limitBytes: LIMIT };
    const hook = setup();
    await act(() =>
      expect(hook.current.attachments.attachSuggestedImage(file("ia.jpg"))).rejects.toThrow(),
    );
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("se não se souber o espaço, deixa seguir: a base de dados decide", async () => {
    usage = null;
    const hook = setup();
    await act(() => hook.current.attachments.handlePickFiles(pick(file("a.png"))));
    expect(hook.current.composerFiles).toHaveLength(1);
  });

  it("tirar um ficheiro acabado de carregar liberta-o, e à miniatura do vídeo", async () => {
    const hook = setup();
    await act(() => hook.current.attachments.handlePickFiles(pick(file("v.mp4", MB, "video/mp4"))));
    act(() => hook.current.attachments.openThumbnailPicker(urlOf("v.mp4")));
    await act(() => hook.current.attachments.handlePickThumbnail(pick(file("t.png"))));
    act(() => hook.current.attachments.removeFile(urlOf("v.mp4")));

    expect(hook.current.composerFiles).toHaveLength(0);
    expect(released()).toEqual(["broadcasts/7/v.mp4", "broadcasts/7/t.png"]);
  });

  it("um ficheiro escolhido na Multimédia nunca é eliminado", async () => {
    const hook = setup();
    const old = { url: urlOf("antigo.png"), name: "antigo.png", contentType: "image/png", size: 1 };
    await act(() => hook.current.attachments.addFromMediaPicker([old]));
    act(() => hook.current.attachments.removeFile(old.url));
    expect(released()).toEqual([]);
  });

  it("fica se outro passo da sequência também o usa", async () => {
    const hook = setup([{ url: urlOf("a.png") }]);
    await act(() => hook.current.attachments.handlePickFiles(pick(file("a.png"))));
    act(() => hook.current.attachments.removeFile(urlOf("a.png")));
    expect(released()).toEqual([]);
  });

  it("depois de enviar, tirar da mensagem já não elimina", async () => {
    const hook = setup();
    await act(() => hook.current.attachments.handlePickFiles(pick(file("a.png"))));
    act(() => hook.current.attachments.keepUploadedFiles());
    act(() => hook.current.attachments.removeFile(urlOf("a.png")));
    expect(released()).toEqual([]);
  });

  it("se um falhar a meio, liberta os que já tinham subido", async () => {
    mocks.upload.mockRejectedValue(
      Object.assign(new Error("falhou"), { uploaded: [{ url: urlOf("a.png") }] }),
    );
    const hook = setup();
    await act(() => hook.current.attachments.handlePickFiles(pick(file("a.png"), file("b.png"))));
    expect(released()).toEqual(["broadcasts/7/a.png"]);
  });
});
