import { DevLoginPicker } from "@features/auth/components/dev-login-picker";
import { useAuthStore } from "@features/auth/store";
import { router } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import {
  hasPressable,
  isDisabled,
  press,
  pressWithoutWaiting,
  screenText,
} from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const mockAccounts = [
  {
    id: "athlete-demo",
    label: "Aluno demo",
    hint: "aluno@ironforge.test",
    role: "athlete",
    email: "aluno@ironforge.test",
    password: "dev-pass",
  },
];
jest.mock("@features/auth/dev-accounts", () => ({
  get DEV_ACCOUNTS() {
    return mockAccounts;
  },
}));

const renderPicker = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<DevLoginPicker />);
  });
  if (!renderer) throw new Error("picker did not render");
  return renderer;
};

const TOGGLE = "Atalhos de login de desenvolvimento";

describe("DevLoginPicker", () => {
  afterEach(() => jest.clearAllMocks());

  it("lists the dev accounts only after opening, and closes again", async () => {
    const renderer = await renderPicker();
    expect(hasPressable(renderer, "Entrar como Aluno demo")).toBe(false);
    expect(screenText(renderer)).toContain("▼");
    await press(renderer, TOGGLE);
    expect(hasPressable(renderer, "Entrar como Aluno demo")).toBe(true);
    expect(screenText(renderer)).toContain("▲");
    await press(renderer, TOGGLE);
    expect(hasPressable(renderer, "Entrar como Aluno demo")).toBe(false);
  });

  it("signs in as the chosen account and goes home", async () => {
    let finish: () => void = () => undefined;
    const loginWithPassword = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    useAuthStore.setState({ loginWithPassword });
    const renderer = await renderPicker();
    await press(renderer, TOGGLE);
    await pressWithoutWaiting(renderer, "Entrar como Aluno demo");
    expect(screenText(renderer)).toContain("Entrando...");
    expect(isDisabled(renderer, "Entrar como Aluno demo")).toBe(true);
    await act(async () => finish());
    expect(loginWithPassword).toHaveBeenCalledWith("aluno@ironforge.test", "dev-pass", "athlete");
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("shows the API error, or a generic one for non-Error failures", async () => {
    useAuthStore.setState({
      loginWithPassword: jest
        .fn()
        .mockRejectedValueOnce(new Error("Conta inexistente"))
        .mockRejectedValueOnce("offline"),
    });
    const renderer = await renderPicker();
    await press(renderer, TOGGLE);
    await press(renderer, "Entrar como Aluno demo");
    expect(screenText(renderer)).toContain("Conta inexistente");
    await press(renderer, "Entrar como Aluno demo");
    expect(screenText(renderer)).toContain("Não foi possível entrar agora.");
  });

  it("renders nothing without dev accounts", async () => {
    mockAccounts.length = 0;
    const renderer = await renderPicker();
    expect(renderer.root.children).toEqual([]);
  });
});
