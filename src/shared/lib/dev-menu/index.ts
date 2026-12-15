import { requireOptionalNativeModule } from "expo";

type DevMenuPreferences = {
  setPreferencesAsync: (preferences: { showFloatingActionButton: boolean }) => Promise<void>;
};

export const hideDevMenuButton = () => {
  const devMenuPreferences = requireOptionalNativeModule<DevMenuPreferences>("DevMenuPreferences");
  devMenuPreferences?.setPreferencesAsync({ showFloatingActionButton: false });
};
