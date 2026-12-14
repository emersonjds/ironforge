import { parseWebPanelUrl } from "@shared/config/web-panel";

describe("parseWebPanelUrl", () => {
  it("accepts an https URL", () => {
    expect(parseWebPanelUrl("https://ironforge.app")).toBe("https://ironforge.app");
  });

  it.each([undefined, "", "ironforge.app", "http://ironforge.app", "javascript:alert(1)"])(
    "disables the panel for %p",
    (raw) => {
      expect(parseWebPanelUrl(raw)).toBeNull();
    },
  );
});
