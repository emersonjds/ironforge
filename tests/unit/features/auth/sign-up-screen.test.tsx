import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Input } from "@ui/index";
import { useAuthStore } from "@features/auth/store";
import { SignUpScreen } from "@features/auth/screens/sign-up-screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-router", () => ({
  Link: ({ children }: { children: unknown }) => children,
  router: { replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));

jest.mock("nativewind", () => ({ cssInterop: jest.fn() }));

jest.mock("@ui/index", () => ({
  Screen: ({ children }: { children: unknown }) => children,
  VStack: ({ children }: { children: unknown }) => children,
  HStack: ({ children }: { children: unknown }) => children,
  Text: () => null,
  Logo: () => null,
  Input: () => null,
  Button: () => null,
}));

jest.mock("@features/auth/components/password-strength-bar", () => ({ PasswordStrengthBar: () => null }));

const developmentFlag = __DEV__;

const renderScreen = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<SignUpScreen />);
  });
  if (!renderer) throw new Error("screen did not render");
  return renderer;
};

describe("SignUpScreen in development", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });

  it("signs in with the mock account once the form is filled", async () => {
    const signIn = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signIn });
    jest.mocked(useLocalSearchParams).mockReturnValue({ role: "coach" });
    const renderer = await renderScreen();
    const [nameInput, emailInput, passwordInput] = renderer.root.findAllByType(Input);
    const typedValues = ["Ana", "ana@example.com", "strong-password"];

    await act(async () => {
      [nameInput, emailInput, passwordInput].forEach((input, index) => {
        const onChangeText = input?.props.onChangeText;
        if (typeof onChangeText === "function") onChangeText(typedValues[index]);
      });
    });
    const button = renderer.root.findByType(Button);
    expect(button.props.label).toBe("CRIAR CONTA");
    expect(button.props.disabled).toBe(false);

    const { onPress } = button.props;
    if (!onPress) throw new Error("sign-up button has no press handler");
    let submitting: unknown;
    await act(async () => {
      submitting = onPress();
    });
    expect(renderer.root.findByType(Button).props.label).toBe("Criando conta...");
    await act(async () => {
      jest.advanceTimersByTime(500);
      await submitting;
    });

    expect(signIn).toHaveBeenCalledWith(
      expect.objectContaining({ email: "ana@example.com", displayName: "Ana" }),
      expect.any(Object),
      expect.any(Object),
      "coach",
    );
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("goes back, or to welcome when there is no history", async () => {
    const renderer = await renderScreen();
    const backButton = renderer.root.findByProps({ accessibilityLabel: "Voltar" });
    const { onPress } = backButton.props;
    if (!onPress) throw new Error("back button has no press handler");

    jest.mocked(router.canGoBack).mockReturnValueOnce(true);
    onPress();
    expect(router.back).toHaveBeenCalled();

    jest.mocked(router.canGoBack).mockReturnValueOnce(false);
    onPress();
    expect(router.replace).toHaveBeenCalledWith("/(auth)/welcome");
  });

  it("shows an error and re-enables the form when the sign-in fails", async () => {
    jest.mocked(router.replace).mockClear();
    useAuthStore.setState({ signIn: jest.fn().mockRejectedValue(new Error("keychain locked")) });
    const renderer = await renderScreen();
    const [nameInput, emailInput, passwordInput] = renderer.root.findAllByType(Input);
    const typedValues = ["Ana", "ana@example.com", "strong-password"];
    await act(async () => {
      [nameInput, emailInput, passwordInput].forEach((input, index) => {
        const onChangeText = input?.props.onChangeText;
        if (typeof onChangeText === "function") onChangeText(typedValues[index]);
      });
    });
    const { onPress } = renderer.root.findByType(Button).props;
    if (!onPress) throw new Error("sign-up button has no press handler");

    await act(async () => {
      const submitting = onPress();
      jest.advanceTimersByTime(500);
      await submitting;
    });

    expect(renderer.root.findByType(Button).props.label).toBe("CRIAR CONTA");
    expect(renderer.root.findByProps({ children: "Não foi possível criar a conta agora." })).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("SignUpScreen in a release build", () => {
  afterEach(() => {
    Object.assign(globalThis, { __DEV__: developmentFlag });
  });

  it("shows sign-up as unavailable and never signs in with the mock account", async () => {
    Object.assign(globalThis, { __DEV__: false });
    const signIn = jest.fn();
    useAuthStore.setState({ signIn });

    const renderer = await renderScreen();
    const button = renderer.root.findByType(Button);

    expect(button.props.label).toBe("EM BREVE");
    expect(button.props.disabled).toBe(true);
    const { onPress } = button.props;
    if (!onPress) throw new Error("sign-up button has no press handler");
    await act(async () => {
      await onPress();
    });
    expect(signIn).not.toHaveBeenCalled();
  });
});
