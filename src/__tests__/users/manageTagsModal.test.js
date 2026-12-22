import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import ManageTagsModal from "@/app/[locale]/(app)/users/components/ManageTagsModal/ManageTagsModal";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  onClose: vi.fn(),
  setTags: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock("@/app/components/Confirm/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}));

function makeResponse(data, ok = true) {
  return Promise.resolve({
    ok,
    status: ok ? 200 : 500,
    json: () => Promise.resolve(data),
    text: () =>
      Promise.resolve(typeof data === "string" ? data : JSON.stringify(data)),
  });
}

const ORG_ID = "org_1";
const TAGS = [
  { id: "t1", name: "IT" },
  { id: "t2", name: "HR" },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.confirm.mockResolvedValue(true);

  mocks.fetch.mockImplementation((input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    const method = (init?.method || "GET").toUpperCase();

    if (url === "/api/tags" && method === "POST") {
      return makeResponse({ id: "t3", name: "Grupo 3" });
    }

    if (url === "/api/tags" && method === "PATCH") {
      return makeResponse({});
    }

    if (url.startsWith("/api/tags?id=") && method === "DELETE") {
      return makeResponse({});
    }

    return makeResponse();
  });

  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderModal(props = {}) {
  const defaultProps = {
    isOpen: true,
    onClose: mocks.onClose,
    orgId: ORG_ID,
    tags: TAGS,
    setTags: mocks.setTags,
  };
  return render(
    React.createElement(ManageTagsModal, { ...defaultProps, ...props }),
  );
}

describe("ManageTagsModal", () => {
  it("renders the tag list and an empty field for a new tag", async () => {
    renderModal();

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    expect(screen.getByText("IT")).toBeInTheDocument();
    expect(screen.getByText("HR")).toBeInTheDocument();

    expect(screen.getByLabelText("ManageTagsModal.newLabel")).toHaveValue("");
  });

  it("closes when pressing Escape", async () => {
    renderModal();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(mocks.onClose).toHaveBeenCalled();
  });

  it("closes when clicking the overlay (outside the card)", async () => {
    const { container } = renderModal();

    const overlay = container.querySelector('[role="dialog"]');
    fireEvent.click(overlay);

    expect(mocks.onClose).toHaveBeenCalled();
  });

  it("creates a new tag (POST) and updates setTags with updater fn", async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(
      screen.getByRole("button", { name: "ManageTagsModal.add" }),
    );

    await waitFor(() => {
      expect(mocks.fetch).toHaveBeenCalledWith(
        "/api/tags",
        expect.objectContaining({ method: "POST" }),
      );
    });

    expect(mocks.setTags).toHaveBeenCalledWith(expect.any(Function));

    const updater = mocks.setTags.mock.calls.at(-1)[0];
    const next = updater([{ id: "old", name: "Old" }]);
    expect(next[0]).toEqual({ id: "t3", name: "Grupo 3" });
  });

  it("renames a tag in its own row (PATCH) and Save clicked", async () => {
    const user = userEvent.setup();
    renderModal();

    await user.click(
      screen.getAllByRole("button", { name: "ManageTagsModal.rename" })[0],
    );

    const input = screen.getByLabelText("ManageTagsModal.name");
    await waitFor(() => expect(input).toHaveValue("IT"));

    await user.clear(input);
    await user.type(input, "IT Renamed");

    await user.click(
      screen.getByRole("button", { name: "ManageTagsModal.save" }),
    );

    await waitFor(() => {
      expect(mocks.fetch).toHaveBeenCalledWith(
        "/api/tags",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ id: "t1", name: "IT Renamed" }),
        }),
      );
    });

    expect(mocks.setTags).toHaveBeenCalledWith(expect.any(Function));
  });

  it("deletes a tag (DELETE) after confirming", async () => {
    renderModal();

    const removeIT = screen.getByLabelText("ManageTagsModal.removeLabel:IT");

    fireEvent.click(removeIT);

    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled());

    await waitFor(() => {
      expect(mocks.fetch).toHaveBeenCalledWith("/api/tags?id=t1", {
        method: "DELETE",
      });
    });

    expect(mocks.setTags).toHaveBeenCalledWith(expect.any(Function));
  });

  it("shows empty state text when there are no tags", async () => {
    renderModal({ tags: [] });
    expect(screen.getByText("ManageTagsModal.none")).toBeInTheDocument();
  });

  it("does not render when closed and finished unmount animation (render=false)", async () => {
    const { container } = renderModal({ isOpen: false });
    expect(container).toBeEmptyDOMElement();
  });

  it("usa o primeiro Grupo N livre quando o nome fica vazio", async () => {
    const user = userEvent.setup();
    // 2 tags, mas "Grupo 3" já existe: o nome por defeito tem de ser "Grupo 4".
    renderModal({
      tags: [
        { id: "t1", name: "IT" },
        { id: "t2", name: "grupo 3" },
      ],
    });

    await user.click(
      screen.getByRole("button", { name: "ManageTagsModal.add" }),
    );

    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    const body = JSON.parse(mocks.fetch.mock.calls.at(-1)[1].body);
    expect(body.name).toBe("Grupo 4");
  });

  it("avisa quando o nome já existe (409) e não mexe na lista", async () => {
    const user = userEvent.setup();
    mocks.fetch.mockImplementationOnce(() =>
      Promise.resolve({ ok: false, status: 409, json: async () => ({}) }),
    );
    renderModal();

    await user.click(
      screen.getByRole("button", { name: "ManageTagsModal.add" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "ManageTagsModal.nameTaken",
    );
    expect(mocks.setTags).not.toHaveBeenCalled();
  });
});
