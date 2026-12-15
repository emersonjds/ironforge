import { hideDevMenuButton } from "@lib/dev-menu";
import { requireOptionalNativeModule } from "expo";

jest.mock("expo", () => ({ requireOptionalNativeModule: jest.fn() }));

const requireModule = jest.mocked(requireOptionalNativeModule);

describe("hideDevMenuButton", () => {
  it("turns off the floating dev menu button when the native module exists", () => {
    const setPreferencesAsync = jest.fn().mockResolvedValue(undefined);
    requireModule.mockReturnValue({ setPreferencesAsync });

    hideDevMenuButton();

    expect(requireModule).toHaveBeenCalledWith("DevMenuPreferences");
    expect(setPreferencesAsync).toHaveBeenCalledWith({ showFloatingActionButton: false });
  });

  it("does nothing when the native module is absent", () => {
    requireModule.mockReturnValue(null);

    expect(() => hideDevMenuButton()).not.toThrow();
  });
});
