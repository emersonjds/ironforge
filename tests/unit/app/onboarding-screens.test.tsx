import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { TextInput } from "react-native";
import { router } from "expo-router";
import { useAuthStore } from "@features/auth/store";
import { useOnboardingDraftStore } from "@features/auth/store/onboarding-draft.store";
import OnboardingGoal from "@app/(onboarding)/goal";
import OnboardingRestrictions from "@app/(onboarding)/restrictions";
import { isDisabled, press, screenText } from "../../support/screen";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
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

  it("saves restrictions and a comma bodyweight, then opens the app", async () => {
    useOnboardingDraftStore.getState().setStep1({ goal: "cutting", experienceLevel: "beginner", unitSystem: "kg" });
    const renderer = await render(<OnboardingRestrictions />);

    await act(async () => renderer.root.findByType(TextInput).props.onChangeText("72,5"));
    await press(renderer, "Lombar");
    await press(renderer, "Joelho direito");
    await press(renderer, "Joelho direito");
    await press(renderer, "CONCLUIR");

    expect(completeOnboarding).toHaveBeenCalledWith({
      goal: "cutting",
      experienceLevel: "beginner",
      unitSystem: "kg",
      bodyweightKg: 72.5,
      restrictions: ["lombar"],
      onboardingCompleted: true,
    });
    expect(useOnboardingDraftStore.getState().goal).toBeNull();
    expect(router.replace).toHaveBeenCalledWith("/(app)");
    expect(screenText(renderer)).toContain("Salvando…");
  });

  it("falls back to defaults when the student skips everything", async () => {
    const renderer = await render(<OnboardingRestrictions />);

    await press(renderer, "Cervical");
    await press(renderer, "Nenhuma restrição por enquanto");
    await act(async () => renderer.root.findByType(TextInput).props.onChangeText("abc"));
    await press(renderer, "CONCLUIR");

    expect(completeOnboarding).toHaveBeenCalledWith(
      expect.objectContaining({ goal: "hypertrophy", experienceLevel: "intermediate", bodyweightKg: null, restrictions: [] }),
    );
  });
});
