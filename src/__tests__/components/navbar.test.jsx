import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/* #343: a página atual está sempre visível e destacada no menu. */
const mocks = vi.hoisted(() => ({ path: "/dashboard" }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: () => mocks.path,
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/app/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u", email: "ana@example.com" },
    loading: false,
    supabase: {},
    setUser: vi.fn(),
  }),
}));
vi.mock("@/app/hooks/useOrganization", () => ({
  default: () => ({ org: { id: 7, name: "Org" }, loading: false }),
}));
vi.mock("@/app/hooks/usePlatformAdmin", () => ({
  default: () => ({ isAdmin: false, trying: false }),
}));
vi.mock("@/app/PermissionsContext", () => ({
  default: () => ({ isAdmin: true }),
}));
vi.mock("@/app/components/MobileNav/MobileNavContext", () => ({
  useMobileNav: () => ({ open: true, close: vi.fn() }),
}));

import Navbar from "@/app/components/Navbar/Navbar";

function openAt(path) {
  mocks.path = path;
  return render(<Navbar />);
}

const group = (name) => screen.getByRole("button", { name });
const link = (name) => screen.getByRole("link", { name });

afterEach(cleanup);

describe("menu", () => {
  it.each(["/teams-groups", "/teams-groups/detail", "/pt/teams-groups"])(
    "em %s abre e destaca o grupo e o item",
    (path) => {
      openAt(path);

      expect(group("Nav.usersGroup")).toHaveAttribute("aria-expanded", "true");
      expect(group("Nav.usersGroup").className).toMatch(/active/);
      expect(link("Nav.teamsGroups").className).toMatch(/active/);
      expect(link("Nav.users").className).not.toMatch(/active/);
    },
  );

  it("nos Colaboradores destaca só os Colaboradores", () => {
    openAt("/users");

    expect(group("Nav.usersGroup").className).toMatch(/active/);
    expect(link("Nav.users").className).toMatch(/active/);
    expect(link("Nav.teamsGroups").className).not.toMatch(/active/);
  });

  it("noutras páginas o grupo fica fechado e sem destaque", () => {
    openAt("/analytics");

    expect(group("Nav.usersGroup")).toHaveAttribute("aria-expanded", "false");
    expect(group("Nav.usersGroup").className).not.toMatch(/active/);
  });

  it("cada grupo aponta para o seu submenu e não há ids repetidos", () => {
    const { container } = openAt("/dashboard");

    for (const name of ["Nav.usersGroup", "Nav.broadcast", "Nav.options"]) {
      fireEvent.click(group(name));
      const id = group(name).getAttribute("aria-controls");
      const subnav = container.querySelectorAll(`#${id}`);
      expect(subnav).toHaveLength(1);
      for (const item of within(subnav[0]).getAllByRole("link")) {
        expect(item.className).toMatch(/subnavItem/);
      }
    }
  });
});
