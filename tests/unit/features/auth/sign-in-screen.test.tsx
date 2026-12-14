import { SignInScreen } from "@features/auth/screens/sign-in-screen";
import { useAuthStore } from "@features/auth/store";
import { router, useLocalSearchParams } from "expo-router";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { isDisabled, press, pressWithoutWaiting, screenText } from "../../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({
  Link: ({ children }: { children: unknown }) => children,
  router: { replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));
jest.mock("@features/auth/components/dev-login-picker", () => ({ DevLoginPicker: () => null }));

const renderScreen = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<SignInScreen />);
  });
  if (!renderer) throw new Error("screen did not render");
  return renderer;
};

const fillForm = async (
  renderer: ReactTestRenderer,
  email: string,
  password: string,
): Promise<void> => {
  const inputs = renderer.root.findAll(
    (node) => typeof node.type === "string" && typeof node.props.onChangeText === "function",
  );
  await act(async () => {
    [email, password].forEach((value, index) => {
      const onChangeText = inputs[index]?.props.onChangeText;
      if (typeof onChangeText === "function") onChangeText(value);
    });
  });
};

const submitFromKeyboard = async (renderer: ReactTestRenderer): Promise<void> => {
  const passwordField = renderer.root.findAll(
    (node) => typeof node.type === "string" && typeof node.props.onSubmitEditing === "function",
  )[0];
  const onSubmitEditing = passwordField?.props.onSubmitEditing;
  if (typeof onSubmitEditing !== "function") throw new Error("password field cannot submit");
  await act(async () => {
    onSubmitEditing();
  });
};

describe("SignInScreen", () => {
  afterEach(() => {
    jest.clearAllMocks();
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });

  it("keeps ENTRAR disabled until email and password are filled", async () => {
    const renderer = await renderScreen();
    expect(isDisabled(renderer, "ENTRAR")).toBe(true);
    await fillForm(renderer, "ana@example.com", "");
    expect(isDisabled(renderer, "ENTRAR")).toBe(true);
    await submitFromKeyboard(renderer);
    await fillForm(renderer, "ana@example.com", "secret-pass");
    expect(isDisabled(renderer, "ENTRAR")).toBe(false);
  });

  it("signs a coach in and goes home", async () => {
    const loginWithPassword = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ loginWithPassword });
    jest.mocked(useLocalSearchParams).mockReturnValue({ role: "coach" });
    const renderer = await renderScreen();
    await fillForm(renderer, "coach@example.com", "secret-pass");
    await press(renderer, "ENTRAR");
    expect(loginWithPassword).toHaveBeenCalledWith("coach@example.com", "secret-pass", "coach");
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("submits from the keyboard as an athlete by default", async () => {
    const loginWithPassword = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ loginWithPassword });
    const renderer = await renderScreen();
    await fillForm(renderer, "ana@example.com", "secret-pass");
    await submitFromKeyboard(renderer);
    expect(loginWithPassword).toHaveBeenCalledWith("ana@example.com", "secret-pass", "athlete");
  });

  it("does not submit twice while a sign-in is running", async () => {
    let finish: () => void = () => undefined;
    const loginWithPassword = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    useAuthStore.setState({ loginWithPassword });
    const renderer = await renderScreen();
    await fillForm(renderer, "ana@example.com", "secret-pass");
    await pressWithoutWaiting(renderer, "ENTRAR");
    expect(screenText(renderer)).toContain("Entrando...");
    await submitFromKeyboard(renderer);
    expect(loginWithPassword).toHaveBeenCalledTimes(1);
    await act(async () => finish());
  });

  it("shows the API error message", async () => {
    useAuthStore.setState({
      loginWithPassword: jest.fn().mockRejectedValue(new Error("Credenciais inválidas")),
    });
    const renderer = await renderScreen();
    await fillForm(renderer, "ana@example.com", "wrong");
    await press(renderer, "ENTRAR");
    expect(screenText(renderer)).toContain("Credenciais inválidas");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("shows a generic message when the failure is not an Error", async () => {
    useAuthStore.setState({ loginWithPassword: jest.fn().mockRejectedValue("offline") });
    const renderer = await renderScreen();
    await fillForm(renderer, "ana@example.com", "wrong");
    await press(renderer, "ENTRAR");
    expect(screenText(renderer)).toContain("Não foi possível entrar agora.");
  });

  it("goes back when there is history", async () => {
    jest.mocked(router.canGoBack).mockReturnValue(true);
    const renderer = await renderScreen();
    await press(renderer, "Voltar");
    expect(router.back).toHaveBeenCalled();
  });

  it("goes to welcome when there is no history", async () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    const renderer = await renderScreen();
    await press(renderer, "Voltar");
    expect(router.replace).toHaveBeenCalledWith("/(auth)/welcome");
  });
});
