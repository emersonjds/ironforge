import InviteScreen from "@app/(auth)/invite/[token]";
import { useAuthStore } from "@features/auth/store";
import { API_BASE_URL } from "@shared/lib/api/client";
import { syncUserData } from "@shared/lib/storage/user-data";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { HttpResponse, http } from "msw";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { server } from "../../msw/server";
import { press, screenText } from "../../support/screen";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@shared/lib/storage/user-data", () => ({
  ...jest.requireActual("@shared/lib/storage/user-data"),
  syncUserData: jest.fn().mockResolvedValue(true),
}));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
}));

const PREVIEW = {
  coachName: "Carla Coach",
  coachAvatarUrl: null,
  coachBio: "Força e hipertrofia há 10 anos.",
  athleteEmail: "aluno@ironforge.test",
  expiresAt: "2099-01-01T00:00:00.000Z",
};

const errorResponse = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: "mensagem crua da API", details: {} } }, { status });

const flush = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const mountedRenderers: ReactTestRenderer[] = [];

afterEach(() => {
  act(() => mountedRenderers.splice(0).forEach((renderer) => renderer.unmount()));
  useAuthStore.setState({ isAuthenticated: false });
});

const renderScreen = async (token: string | undefined): Promise<ReactTestRenderer> => {
  jest.mocked(useLocalSearchParams).mockReturnValue(token === undefined ? {} : { token });
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <QueryClientProvider client={queryClient}>
        <InviteScreen />
      </QueryClientProvider>,
    );
  });
  if (!renderer) throw new Error("screen did not render");
  mountedRenderers.push(renderer);
  await flush();
  await flush();
  return renderer;
};

describe("InviteScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows loading while the preview is on its way", async () => {
    server.use(
      http.get(`${API_BASE_URL}/invites/:token`, () => new Promise<never>(() => undefined)),
    );
    const renderer = await renderScreen("pending-token");
    expect(screenText(renderer)).toContain("Carregando convite");
  });

  it("shows the coach card and sends the student to sign-up with token and email", async () => {
    let requestedToken: string | undefined;
    server.use(
      http.get(`${API_BASE_URL}/invites/:token`, ({ params }) => {
        requestedToken = String(params.token);
        return HttpResponse.json(PREVIEW);
      }),
    );
    const renderer = await renderScreen("good-token");

    expect(requestedToken).toBe("good-token");
    expect(screenText(renderer)).toContain("Carla Coach");
    expect(screenText(renderer)).toContain("Força e hipertrofia há 10 anos.");
    await press(renderer, "CRIAR MINHA CONTA");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(auth)/sign-up",
      params: { inviteToken: "good-token" },
    });
  });

  describe("with a student already signed in", () => {
    beforeEach(() => {
      server.use(http.get(`${API_BASE_URL}/invites/:token`, () => HttpResponse.json(PREVIEW)));
      useAuthStore.setState({ isAuthenticated: true });
    });

    it("asks to sign out first and goes home on Voltar", async () => {
      const renderer = await renderScreen("good-token");
      expect(screenText(renderer)).toContain("Você já está conectado");
      expect(screenText(renderer)).toContain("Para aceitar este convite, saia da conta atual.");
      expect(screenText(renderer)).not.toContain("CRIAR MINHA CONTA");
      await press(renderer, "Voltar");
      expect(router.replace).toHaveBeenCalledWith("/");
    });

    it("signs out through the sync guard and then shows the invite", async () => {
      const signOut = jest.fn(async (): Promise<void> => {
        useAuthStore.setState({ isAuthenticated: false });
      });
      useAuthStore.setState({ signOut });
      const renderer = await renderScreen("good-token");
      await press(renderer, "Sair e continuar");
      await flush();
      await flush();
      expect(syncUserData).toHaveBeenCalled();
      expect(signOut).toHaveBeenCalled();
      expect(screenText(renderer)).toContain("Carla Coach");
      expect(screenText(renderer)).toContain("CRIAR MINHA CONTA");
    });
  });

  it("leaves the email open when the invite has none", async () => {
    server.use(
      http.get(`${API_BASE_URL}/invites/:token`, () =>
        HttpResponse.json({
          ...PREVIEW,
          athleteEmail: null,
          coachBio: null,
          coachAvatarUrl: "https://cdn.test/a.png",
        }),
      ),
    );
    const renderer = await renderScreen("open-token");
    await press(renderer, "CRIAR MINHA CONTA");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(auth)/sign-up",
      params: { inviteToken: "open-token" },
    });
    await press(renderer, "Recusar convite");
    expect(router.replace).toHaveBeenCalledWith("/(auth)/welcome");
  });

  it.each([
    [400, "INVALID_INVITE", "Este convite não é válido. Peça um novo link ao seu personal."],
    [400, "INVITE_EXPIRED", "Este convite expirou. Peça um novo link ao seu personal."],
    [429, "RATE_LIMITED", "Muitas tentativas. Tente de novo em alguns minutos."],
  ])("maps %i %s to its pt-BR message, never the API one", async (status, code, message) => {
    server.use(http.get(`${API_BASE_URL}/invites/:token`, () => errorResponse(status, code)));
    const renderer = await renderScreen("bad-token");
    expect(screenText(renderer)).toContain(message);
    expect(screenText(renderer)).not.toContain("mensagem crua da API");
    await press(renderer, "Ir para o início");
    expect(router.replace).toHaveBeenCalledWith("/(auth)/welcome");
  });

  it("shows a generic message when the API fails without an error code", async () => {
    server.use(
      http.get(`${API_BASE_URL}/invites/:token`, () => new HttpResponse(null, { status: 500 })),
    );
    const renderer = await renderScreen("broken-token");
    expect(screenText(renderer)).toContain(
      "Não foi possível concluir agora. Tente de novo em instantes.",
    );
  });

  it("offers a retry when the network fails and loads the invite on retry", async () => {
    server.use(http.get(`${API_BASE_URL}/invites/:token`, () => HttpResponse.json(PREVIEW)));
    server.use(
      http.get(`${API_BASE_URL}/invites/:token`, () => HttpResponse.error(), { once: true }),
    );
    const renderer = await renderScreen("flaky-token");
    expect(screenText(renderer)).toContain("Sem conexão. Verifique a internet e tente de novo.");

    await press(renderer, "Tentar de novo");
    await flush();
    await flush();
    expect(screenText(renderer)).toContain("Carla Coach");
  });

  it("never asks the API about an empty token", async () => {
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => requests.push(request.url));
    const renderer = await renderScreen(undefined);
    server.events.removeAllListeners();
    expect(requests).toEqual([]);
    expect(screenText(renderer)).toContain(
      "Este convite não é válido. Peça um novo link ao seu personal.",
    );
  });
});
