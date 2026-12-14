import { SignUpScreen } from "@features/auth/screens/sign-up-screen";
import { useAuthStore } from "@features/auth/store";
import { API_BASE_URL } from "@shared/lib/api/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button, Input } from "@ui/index";
import { router, useLocalSearchParams } from "expo-router";
import { HttpResponse, http } from "msw";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { server } from "../../../msw/server";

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

jest.mock("@features/auth/components/password-strength-bar", () => ({
  PasswordStrengthBar: () => null,
}));

const developmentFlag = __DEV__;

const renderScreen = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })}>
        <SignUpScreen />
      </QueryClientProvider>,
    );
  });
  if (!renderer) throw new Error("screen did not render");
  mountedRenderers.push(renderer);
  return renderer;
};

const mountedRenderers: ReactTestRenderer[] = [];

afterEach(() => {
  act(() => mountedRenderers.splice(0).forEach((renderer) => renderer.unmount()));
});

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
    expect(
      renderer.root.findByProps({ children: "Não foi possível criar a conta agora." }),
    ).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("SignUpScreen with an invite", () => {
  const typeName = async (renderer: ReactTestRenderer, name: string): Promise<void> => {
    const [nameInput, , passwordInput] = renderer.root.findAllByType(Input);
    await act(async () => {
      const changeName = nameInput?.props.onChangeText;
      const changePassword = passwordInput?.props.onChangeText;
      if (typeof changeName === "function") changeName(name);
      if (typeof changePassword === "function") changePassword("senha-forte-2026");
    });
  };

  const fillAndSubmit = async (renderer: ReactTestRenderer, name = "Ana"): Promise<void> => {
    await typeName(renderer, name);
    const { onPress } = renderer.root.findByType(Button).props;
    if (!onPress) throw new Error("sign-up button has no press handler");
    await act(async () => {
      await onPress();
    });
  };

  const renderInviteScreen = async (athleteEmail: string | null): Promise<ReactTestRenderer> => {
    server.use(
      http.get(`${API_BASE_URL}/invites/:token`, () =>
        HttpResponse.json({
          coachName: "Carla Coach",
          coachAvatarUrl: null,
          coachBio: null,
          athleteEmail,
          expiresAt: "2099-01-01T00:00:00.000Z",
        }),
      ),
    );
    const renderer = await renderScreen();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return renderer;
  };

  beforeEach(() => {
    jest.mocked(router.replace).mockClear();
    Object.assign(globalThis, { __DEV__: false });
    useAuthStore.setState({ isAuthenticated: false });
  });
  afterEach(() => {
    Object.assign(globalThis, { __DEV__: developmentFlag });
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });

  it("prefills and locks the email from the server preview", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen("aluno@ironforge.test");
    const emailInput = renderer.root.findAllByType(Input)[1];
    expect(emailInput?.props.value).toBe("aluno@ironforge.test");
    expect(emailInput?.props.editable).toBe(false);
  });

  it("ignores a forged email in the link", async () => {
    jest
      .mocked(useLocalSearchParams)
      .mockReturnValue({ inviteToken: "invite-1", email: "forjado@evil.test" });
    const renderer = await renderInviteScreen(null);
    const emailInput = renderer.root.findAllByType(Input)[1];
    expect(emailInput?.props.value).toBe("");
    expect(emailInput?.props.editable).toBe(true);
  });

  it("requires a name with at least two letters besides spaces", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen("aluno@ironforge.test");
    await typeName(renderer, "  A  ");
    expect(renderer.root.findByType(Button).props.disabled).toBe(true);
  });

  it("keeps the email editable when the invite has none", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen(null);
    expect(renderer.root.findAllByType(Input)[1]?.props.editable).toBe(true);
  });

  it("registers the athlete with the invite token and signs in", async () => {
    let sentBody: unknown;
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, async ({ request }) => {
        sentBody = await request.json();
        return HttpResponse.json(
          {
            accessToken: "access",
            refreshToken: "refresh",
            user: {
              id: "user-new",
              email: "aluno@ironforge.test",
              displayName: "Ana",
              avatarUrl: null,
              coachId: null,
              athleteId: "athlete-new",
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          },
          { status: 201 },
        );
      }),
    );
    const signIn = jest.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signIn });
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen("aluno@ironforge.test");
    expect(renderer.root.findByType(Button).props.label).toBe("CRIAR CONTA");

    await fillAndSubmit(renderer, "  Ana  ");

    expect(sentBody).toEqual({
      email: "aluno@ironforge.test",
      password: "senha-forte-2026",
      displayName: "Ana",
      profile: "athlete",
      inviteToken: "invite-1",
    });
    expect(signIn).toHaveBeenCalledWith(
      expect.objectContaining({ id: "user-new", email: "aluno@ironforge.test" }),
      { accessToken: "access", refreshToken: "refresh" },
      expect.objectContaining({ userId: "user-new", onboardingCompleted: false }),
      "athlete",
    );
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it.each([
    [400, "INVALID_INVITE", "Este convite não é válido. Peça um novo link ao seu personal."],
    [400, "INVITE_EXPIRED", "Este convite expirou. Peça um novo link ao seu personal."],
    [400, "INVITE_EMAIL_MISMATCH", "Use o e-mail que recebeu o convite."],
    [400, "ATHLETE_LIMIT_REACHED", "Seu personal atingiu o limite de alunos. Fale com ele."],
    [429, "RATE_LIMITED", "Muitas tentativas. Tente de novo em alguns minutos."],
    [404, "INVITE_NOT_FOUND", "Este convite não é válido. Peça um novo link ao seu personal."],
    [409, "EMAIL_ALREADY_REGISTERED", "Este e-mail já tem conta. Entre com ele."],
  ])("maps register %i %s to its pt-BR message", async (status, code, message) => {
    server.use(
      http.post(`${API_BASE_URL}/auth/register`, () =>
        HttpResponse.json(
          { error: { code, message: "mensagem crua da API", details: {} } },
          { status },
        ),
      ),
    );
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen("aluno@ironforge.test");
    await fillAndSubmit(renderer);
    expect(renderer.root.findByProps({ children: message })).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("refuses to register over an open session with the generic message", async () => {
    useAuthStore.setState({ isAuthenticated: true });
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen("aluno@ironforge.test");
    await fillAndSubmit(renderer);
    expect(
      renderer.root.findByProps({
        children: "Não foi possível concluir agora. Tente de novo em instantes.",
      }),
    ).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("says there is no connection when the request never reaches the API", async () => {
    server.use(http.post(`${API_BASE_URL}/auth/register`, () => HttpResponse.error()));
    jest.mocked(useLocalSearchParams).mockReturnValue({ inviteToken: "invite-1" });
    const renderer = await renderInviteScreen("aluno@ironforge.test");
    await fillAndSubmit(renderer);
    expect(
      renderer.root.findByProps({ children: "Sem conexão. Verifique a internet e tente de novo." }),
    ).toBeTruthy();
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
