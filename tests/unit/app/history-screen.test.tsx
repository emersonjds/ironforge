import HistoryScreen from "@app/(app)/history";
import type { Session } from "@entities/session";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { isDisabled, press, screenText } from "../../support/screen";

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

const mockSessions: {
  data: { pages: { items: Session[] }[] } | undefined;
  isLoading: boolean;
  isError: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  refetch: jest.Mock;
  fetchNextPage: jest.Mock;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  refetch: jest.fn(),
  fetchNextPage: jest.fn(),
};

jest.mock("@entities/session", () => ({
  ...jest.requireActual("@entities/session"),
  useSessionsInfinite: () => mockSessions,
}));

const SESSION: Session = {
  id: "session-1",
  athleteId: "user-1",
  assignedPlanId: null,
  planDayId: null,
  startedAt: "2026-12-10T10:00:00.000Z",
  endedAt: "2026-12-10T11:05:00.000Z",
  bodyweightKg: null,
  perceivedFatigue: null,
  notes: null,
  syncedAt: null,
};

const renderHistory = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<HistoryScreen />);
  });
  if (!renderer) throw new Error("history did not render");
  return renderer;
};

describe("HistoryScreen", () => {
  beforeEach(() => {
    Object.assign(mockSessions, {
      data: undefined,
      isLoading: false,
      isError: false,
      hasNextPage: false,
      isFetchingNextPage: false,
    });
    jest.clearAllMocks();
  });

  it("shows only the heading while sessions load", async () => {
    mockSessions.isLoading = true;
    const renderer = await renderHistory();
    expect(screenText(renderer)).toBe("HISTÓRICOSessões passadas");
  });

  it("offers a retry when sessions cannot load", async () => {
    mockSessions.isError = true;
    const renderer = await renderHistory();
    expect(screenText(renderer)).toContain("Não foi possível carregar seu histórico");
    await press(renderer, "Tentar de novo");
    expect(mockSessions.refetch).toHaveBeenCalled();
  });

  it("shows the empty state when no session has ended", async () => {
    mockSessions.data = { pages: [{ items: [{ ...SESSION, endedAt: null }] }] };
    const renderer = await renderHistory();
    expect(screenText(renderer)).toContain("Forja ainda fria");
  });

  it("lists finished sessions and loads the next page", async () => {
    mockSessions.data = { pages: [{ items: [SESSION] }] };
    mockSessions.hasNextPage = true;
    const renderer = await renderHistory();
    expect(screenText(renderer)).toContain("Duração");
    await press(renderer, "Carregar mais");
    expect(mockSessions.fetchNextPage).toHaveBeenCalled();
  });

  it("disables loading more while the next page is on its way", async () => {
    mockSessions.data = { pages: [{ items: [SESSION] }] };
    Object.assign(mockSessions, { hasNextPage: true, isFetchingNextPage: true });
    const renderer = await renderHistory();
    expect(isDisabled(renderer, "Carregando…")).toBe(true);
  });

  it("hides load more on the last page", async () => {
    mockSessions.data = { pages: [{ items: [SESSION] }] };
    const renderer = await renderHistory();
    expect(screenText(renderer)).not.toContain("Carregar mais");
  });
});
