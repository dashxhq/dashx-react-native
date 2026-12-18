import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  configure(options: Object): void;
  identify(options: Object | null): void;
  setIdentity(uid: string | null, token: string | null): void;
  reset(): void;
  track(event: string, data: Object | null): void;
  screen(screenName: string, data: Object | null): void;
  setCampaign(campaign: Object): void;
  setCampaignFromUrl(url: string): void;
  clearCampaign(): void;
  fetchRecord(urn: string, options: Object | null): Promise<Object>;
  searchRecords(resource: string, options: Object | null): Promise<Object[]>;
  fetchStoredPreferences(): Promise<Object>;
  saveStoredPreferences(preferenceData: Object): Promise<Object>;
  subscribe(): void;
  unsubscribe(): Promise<Object>;
  setLogLevel(level: number): void;
  uploadAsset(
    filePath: string,
    resource: string,
    attribute: string
  ): Promise<Object>;
  fetchAsset(assetId: string): Promise<Object>;
  enableLifecycleTracking(): void;
  enableAdTracking(): void;
  processURL(
    url: string,
    source: string | null,
    forwardToLinkHandler: boolean
  ): void;
  trackNotificationNavigation(
    action: Object | null,
    notificationId: string | null
  ): void;
  requestNotificationPermission(fallbackToSettings: boolean): Promise<number>;
  getNotificationPermissionStatus(): Promise<number>;

  setNotificationClickListenerReady(ready: boolean): void;

  setupLiveNotifications(): Promise<void>;
  startLiveNotification(
    notificationKey: string,
    attributes: Object,
    state: Object,
    notificationType: string | null,
    options: Object | null
  ): Promise<Object>;
  isLiveNotificationDismissed(notificationKey: string): Promise<boolean>;
  updateLiveNotification(notificationKey: string, state: Object): Promise<void>;
  endLiveNotification(
    notificationKey: string,
    state: Object | null,
    dismissPolicy: Object | null
  ): Promise<void>;
  canPostPromotedNotifications(): Promise<boolean>;
  openPromotedNotificationSettings(): Promise<void>;

  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('DashXReactNative');
