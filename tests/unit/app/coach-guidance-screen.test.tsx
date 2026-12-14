import CoachGuidanceScreen from "@app/coach-guidance";
import { router } from "expo-router";
import { Alert, type AlertButton, Linking } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { isDisabled, press, screenText } from "../../support/screen";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const mockGuard = { syncing: false, signOut: jest.fn().mockResolvedValue(undefined) };
let mockOnSignedOut: () => void = () => undefined;
jest.mock("@features/auth/sign-out-guard", () => ({
  useSignOutWithSyncGuard: (onSignedOut: () => void) => {
    mockOnSignedOut = onSignedOut;
    return mockGuard;
  },
}));

let mockPanelUrl: string | null = "https://ironforge.app";
jest.mock("@shared/config/web-panel", () => ({
  get WEB_PANEL_URL() {
    return mockPanelUrl;
  },
}));

const renderScreen = async (): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(<CoachGuidanceScreen />);
  });
  if (!renderer) throw new Error("screen did not render");
  return renderer;
};

describe("CoachGuidanceScreen", () => {
  beforeEach(() => {
    mockGuard.syncing = false;
    mockPanelUrl = "https://ironforge.app";
    jest.clearAllMocks();
  });

  it("opens the web panel in the browser", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    const renderer = await renderScreen();
    expect(screenText(renderer)).toContain("Acompanhamento no painel web");
    await press(renderer, "Abrir painel web no navegador");
    expect(openURL).toHaveBeenCalledWith("https://ironforge.app");
  });

  it("says the link did not open when the system refuses it", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no handler"));
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const renderer = await renderScreen();
    await press(renderer, "Abrir painel web no navegador");
    expect(alert).toHaveBeenCalledWith("Não foi possível abrir este link.");
  });

  it("hides the panel link when the panel URL is invalid", async () => {
    mockPanelUrl = null;
    const renderer = await renderScreen();
    expect(
      renderer.root.findAll(
        (node) => node.props.accessibilityLabel === "Abrir painel web no navegador",
      ),
    ).toHaveLength(0);
  });

  it("asks before signing out and returns to welcome afterwards", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const renderer = await renderScreen();
    await press(renderer, "Sair da conta");
    const buttons: AlertButton[] = alert.mock.calls[0]?.[2] ?? [];
    expect(buttons.map((button) => button.text)).toEqual(["Cancelar", "Sair"]);
    await act(async () => buttons[1]?.onPress?.());
    expect(mockGuard.signOut).toHaveBeenCalled();
    mockOnSignedOut();
    expect(router.replace).toHaveBeenCalledWith("/(auth)/welcome");
  });

  it("blocks signing out while pending work syncs", async () => {
    mockGuard.syncing = true;
    const renderer = await renderScreen();
    expect(isDisabled(renderer, "Sair da conta")).toBe(true);
  });
});
