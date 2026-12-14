import type { Measurement, ProgressPhoto } from "@entities/athlete";
import { ProgressPhotosCard } from "@features/progress";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { press, screenText } from "../../../support/screen";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));

interface QueryState<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: jest.Mock;
}
const query = <T,>(): QueryState<T> => ({
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: jest.fn(),
});

const mockMeasurements = query<Measurement[]>();
const mockPhotos = { before: query<ProgressPhoto[]>(), after: query<ProgressPhoto[]>() };

jest.mock("@entities/athlete", () => ({
  ...jest.requireActual("@entities/athlete"),
  useMeasurements: () => mockMeasurements,
  useMeasurementPhotos: (measurementId: string) =>
    measurementId === "before" ? mockPhotos.before : mockPhotos.after,
}));

const measurement = (id: string, measuredAt: string): Measurement => ({
  id,
  athleteId: "user-1",
  recordedBy: "coach-1",
  measuredAt,
  weightKg: 80,
  bodyFatPercent: null,
  chestCm: null,
  waistCm: null,
  hipCm: null,
  rightArmCm: null,
  leftArmCm: null,
  rightThighCm: null,
  leftThighCm: null,
  calfCm: null,
  notes: null,
  version: 1,
  createdAt: measuredAt,
  updatedAt: measuredAt,
});

const photo = (overrides: Partial<ProgressPhoto>): ProgressPhoto => ({
  id: "photo-1",
  athleteId: "user-1",
  measurementId: "before",
  angle: "front",
  status: "ready",
  takenAt: "2026-09-01T12:00:00.000Z",
  url: "https://cdn/front.jpg",
  createdAt: "2026-09-01T12:00:00.000Z",
  ...overrides,
});

const renderCard = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<ProgressPhotosCard />);
  });
  if (!renderer) throw new Error("card did not render");
  return renderer;
};

describe("ProgressPhotosCard", () => {
  beforeEach(() => {
    for (const state of [mockMeasurements, mockPhotos.before, mockPhotos.after]) {
      Object.assign(state, { data: undefined, isLoading: false, isError: false });
    }
    mockMeasurements.data = [
      measurement("after", "2026-12-01T12:00:00.000Z"),
      measurement("before", "2026-09-01T12:00:00.000Z"),
    ];
    jest.clearAllMocks();
  });

  it("stays hidden until there are two measurements to compare", async () => {
    mockMeasurements.data = [measurement("before", "2026-09-01T12:00:00.000Z")];
    const renderer = await renderCard();

    expect(screenText(renderer)).toBe("");
  });

  it("offers a retry when the photos cannot load", async () => {
    mockPhotos.after.isError = true;
    const renderer = await renderCard();

    expect(screenText(renderer)).toContain("Não foi possível carregar suas fotos");
    await press(renderer, "Tentar de novo");
    expect(mockPhotos.before.refetch).toHaveBeenCalled();
    expect(mockPhotos.after.refetch).toHaveBeenCalled();
  });

  it("waits for the photos and then says there are none yet", async () => {
    mockPhotos.before.isLoading = true;
    const loading = await renderCard();
    expect(screenText(loading)).not.toContain("Sem fotos ainda");

    mockPhotos.before.isLoading = false;
    const empty = await renderCard();
    expect(screenText(empty)).toContain("Sem fotos ainda");
  });

  it("compares before and after by angle, with processing and missing slots", async () => {
    mockPhotos.before.data = [
      photo({}),
      photo({ id: "photo-2", angle: "back", url: null, status: "pending" }),
    ];
    mockPhotos.after.data = [photo({ id: "photo-3", measurementId: "after", angle: "side" })];
    const renderer = await renderCard();

    expect(screenText(renderer)).toContain("ANTES · DEPOIS");
    expect(screenText(renderer)).toContain("Sem foto");
    await press(renderer, "Ver Costas");
    expect(screenText(renderer)).toContain("Processando…");
    await press(renderer, "Ver Lado");
    expect(screenText(renderer)).not.toContain("Processando…");
  });
});
