import DietScreen from "@app/(app)/diet";
import type { Diet } from "@entities/diet";
import { RefreshControl } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../support/screen";

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

const mockDiet: {
  data: Diet | null | undefined;
  isLoading: boolean;
  isError: boolean;
  isRefetching: boolean;
  refetch: jest.Mock;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  isRefetching: false,
  refetch: jest.fn(),
};

jest.mock("@entities/diet", () => ({ useOwnDiet: () => mockDiet }));

const DIET: Diet = {
  id: "diet-1",
  athleteId: "athlete-1",
  coachId: "coach-1",
  templateId: null,
  name: "Cutting verão",
  content: "Café: ovos\nAlmoço: frango",
  version: 2,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-10T12:00:00.000Z",
};

const renderDiet = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<DietScreen />);
  });
  if (!renderer) throw new Error("diet did not render");
  return renderer;
};

describe("DietScreen", () => {
  beforeEach(() => {
    Object.assign(mockDiet, { data: undefined, isLoading: false, isError: false });
    jest.clearAllMocks();
  });

  it("shows only the heading while the diet loads", async () => {
    mockDiet.isLoading = true;
    const renderer = await renderDiet();
    expect(screenText(renderer)).toBe("DIETASua dieta");
  });

  it("offers a retry when the diet cannot load", async () => {
    mockDiet.isError = true;
    const renderer = await renderDiet();
    expect(screenText(renderer)).toContain("Não foi possível carregar sua dieta");
    await press(renderer, "Tentar de novo");
    expect(mockDiet.refetch).toHaveBeenCalled();
  });

  it("says no diet was assigned yet", async () => {
    mockDiet.data = null;
    const renderer = await renderDiet();
    expect(screenText(renderer)).toContain("Nenhuma dieta por aqui ainda");
    expect(screenText(renderer)).toContain("Sua dieta");
  });

  it("shows the diet name, content and update date", async () => {
    mockDiet.data = DIET;
    const renderer = await renderDiet();
    const text = screenText(renderer);
    expect(text).toContain("Cutting verão");
    expect(text).not.toContain("Sua dieta");
    expect(text).toContain("Café: ovos\nAlmoço: frango");
    expect(text).toContain("Atualizada em 10 de dez");
    expect(text).toContain("Dúvidas sobre a dieta? Fale com seu personal.");
  });

  it("refetches the diet on pull to refresh", async () => {
    mockDiet.data = DIET;
    const renderer = await renderDiet();
    await act(async () => {
      const { onRefresh } = renderer.root.findByType(RefreshControl).props;
      if (typeof onRefresh === "function") onRefresh();
    });
    expect(mockDiet.refetch).toHaveBeenCalled();
  });

  it("explains a diet with blank content", async () => {
    mockDiet.data = { ...DIET, content: "  \n " };
    const renderer = await renderDiet();
    expect(screenText(renderer)).toContain(
      "Seu personal ainda não escreveu os detalhes desta dieta.",
    );
  });
});
