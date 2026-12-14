import { Linking } from "react-native";
import { openExternalUrl } from "@shared/lib/open-external-url";

let mockPanelUrl: string | null = "https://panel.ironforge.app/login";
jest.mock("@shared/config/web-panel", () => ({
  get WEB_PANEL_URL() {
    return mockPanelUrl;
  },
}));

describe("openExternalUrl", () => {
  const openURL = jest.spyOn(Linking, "openURL");

  beforeEach(() => {
    mockPanelUrl = "https://panel.ironforge.app/login";
    openURL.mockReset().mockResolvedValue(true);
  });

  it("opens the web panel", async () => {
    await expect(openExternalUrl("https://panel.ironforge.app/students")).resolves.toBe("opened");
    expect(openURL).toHaveBeenCalledWith("https://panel.ironforge.app/students");
  });

  it.each([
    "https://youtube.com/watch?v=abc",
    "https://www.youtube.com/watch?v=abc",
    "https://m.youtube.com/watch?v=abc",
    "https://youtu.be/abc",
    "https://youtube-nocookie.com/embed/abc",
    "https://www.youtube-nocookie.com/embed/abc",
    "https://music.youtube.com/watch?v=abc",
  ])("opens YouTube link %s", async (url) => {
    await expect(openExternalUrl(url)).resolves.toBe("opened");
    expect(openURL).toHaveBeenCalledWith(url);
  });

  it.each([
    "https://evil.io/login",
    "http://youtube.com/watch?v=abc",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "intent://youtube.com#Intent;scheme=https;end",
    "https://youtube.com.evil.io/watch",
    "https://evilyoutube.com/watch",
    "https://evil-youtube.com/watch",
    "https://user@youtube.com/watch",
    "https://user:secret@youtube.com/watch",
    "not a url",
    "",
  ])("blocks %s", async (url) => {
    await expect(openExternalUrl(url)).resolves.toBe("blocked");
    expect(openURL).not.toHaveBeenCalled();
  });

  it("blocks panel links when the panel URL is not configured", async () => {
    mockPanelUrl = null;
    await expect(openExternalUrl("https://panel.ironforge.app/students")).resolves.toBe("blocked");
  });

  it("reports blocked when the system cannot open the link", async () => {
    openURL.mockRejectedValue(new Error("no handler"));
    await expect(openExternalUrl("https://youtu.be/abc")).resolves.toBe("blocked");
  });
});
