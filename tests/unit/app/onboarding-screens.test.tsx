import OnboardingDemoVideos from "@app/(onboarding)/demo-videos";
import OnboardingGoal from "@app/(onboarding)/goal";
import OnboardingRestrictions from "@app/(onboarding)/restrictions";
import { useAuthStore } from "@features/auth/store";
import { useOnboardingDraftStore } from "@features/auth/store/onboarding-draft.store";
import { API_BASE_URL } from "@shared/lib/api/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router } from "expo-router";
import { HttpResponse, http } from "msw";
import { Alert } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { server } from "../../msw/server";
import { isDisabled, press, screenText, typeText } from "../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));

const render = async (element: React.ReactElement): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(element);
  });
  if (!renderer) throw new Error("screen did not render");
  return renderer;
};

describe("onboarding", () => {
  const completeOnboarding = jest.fn();

  beforeEach(() => {
    useOnboardingDraftStore.getState().reset();
    useAuthStore.setState({ completeOnboarding });
    jest.clearAllMocks();
  });

  it("continues only after experience and goal are picked, keeping the unit", async () => {
    const renderer = await render(<OnboardingGoal />);

    expect(isDisabled(renderer, "CONTINUAR")).toBe(true);
    await press(renderer, "Avançadomais de 3 anos");
    expect(isDisabled(renderer, "CONTINUAR")).toBe(true);
    await press(renderer, "Força pura");
    await press(renderer, "lb");
    expect(isDisabled(renderer, "CONTINUAR")).toBe(false);

    await press(renderer, "CONTINUAR");
    expect(useOnboardingDraftStore.getState()).toMatchObject({
      goal: "strength",
      experienceLevel: "advanced",
      unitSystem: "lb",
    });
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/restrictions");
  });

  it("keeps restrictions and a comma bodyweight in the draft, then asks about demo videos", async () => {
    useOnboardingDraftStore
      .getState()
      .setStep1({ goal: "cutting", experienceLevel: "beginner", unitSystem: "kg" });
    const renderer = await render(<OnboardingRestrictions />);

    await typeText(renderer, "72,5");
    await press(renderer, "Lombar");
    await press(renderer, "Joelho direito");
    await press(renderer, "Joelho direito");
    await press(renderer, "CONCLUIR");

    expect(useOnboardingDraftStore.getState()).toMatchObject({
      goal: "cutting",
      bodyweightKg: 72.5,
      restrictions: ["lombar"],
    });
    expect(completeOnboarding).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith("/(onboarding)/demo-videos");
  });

  it("keeps the restrictions content off the screen edges", async () => {
    const renderer = await render(<OnboardingRestrictions />);

    expect(
      renderer.root.findAll((node) => typeof node.props.contentContainerClassName === "string"),
    ).toHaveLength(0);
    expect(
      renderer.root.findAll((node) => String(node.props.className).includes("px-5 pt-8 pb-10")),
    ).not.toHaveLength(0);
  });

  it("drops an unreadable bodyweight and cleared restrictions", async () => {
    const renderer = await render(<OnboardingRestrictions />);

    await press(renderer, "Cervical");
    await press(renderer, "Nenhuma restrição por enquanto");
    await typeText(renderer, "abc");
    await press(renderer, "CONCLUIR");

    expect(useOnboardingDraftStore.getState()).toMatchObject({
      bodyweightKg: null,
      restrictions: [],
    });
  });
});

describe("onboarding demo videos", () => {
  const completeOnboarding = jest.fn();
  let alertSpy: jest.SpyInstance;
  const patchBodies: unknown[] = [];

  const renderDemoVideos = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OnboardingDemoVideos />
      </QueryClientProvider>,
    );

  beforeEach(() => {
    useOnboardingDraftStore.getState().reset();
    useAuthStore.setState({ completeOnboarding });
    jest.clearAllMocks();
    patchBodies.length = 0;
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    server.use(
      http.patch(`${API_BASE_URL}/athletes/me`, async ({ request }) => {
        patchBodies.push(await request.json());
        return HttpResponse.json({
          goal: "hypertrophy",
          experienceLevel: "intermediate",
          unitSystem: "kg",
          gender: "female",
          onboardingCompleted: false,
        });
      }),
    );
  });

  afterEach(() => alertSpy.mockRestore());

  it("skips without saving and opens the app with the draft defaults", async () => {
    const renderer = await renderDemoVideos();

    expect(screenText(renderer)).toContain("Opcional. Você pode mudar depois no perfil.");
    await press(renderer, "Pular");

    expect(patchBodies).toEqual([]);
    expect(completeOnboarding).toHaveBeenCalledWith({
      goal: "hypertrophy",
      experienceLevel: "intermediate",
      unitSystem: "kg",
      bodyweightKg: null,
      restrictions: [],
      onboardingCompleted: true,
    });
    expect(useOnboardingDraftStore.getState().goal).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("continues without saving when nothing was picked", async () => {
    const renderer = await renderDemoVideos();

    await press(renderer, "Continuar");

    expect(patchBodies).toEqual([]);
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("saves the picked gender before opening the app, with no performer choice", async () => {
    const renderer = await renderDemoVideos();

    expect(screenText(renderer)).not.toContain("Tanto faz");
    await press(renderer, "Feminino");
    await press(renderer, "Continuar");

    expect(patchBodies).toEqual([{ gender: "female" }]);
    expect(completeOnboarding).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });

  it("still opens the app when the save fails, with the fixed warning", async () => {
    server.use(
      http.patch(`${API_BASE_URL}/athletes/me`, () =>
        HttpResponse.json({ error: { code: "INTERNAL", message: "boom" } }, { status: 500 }),
      ),
    );
    const renderer = await renderDemoVideos();

    await press(renderer, "Masculino");
    await press(renderer, "Continuar");

    expect(alertSpy).toHaveBeenCalledWith(
      "Não foi possível salvar sua preferência. Tente de novo.",
    );
    expect(completeOnboarding).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/(app)");
  });
});
