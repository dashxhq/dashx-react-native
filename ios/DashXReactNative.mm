//
// AUTO-GENERATED FROM DashXReactNative.swift — DO NOT EDIT.
// Regenerate with `yarn sync-bridge-shim` after editing the Swift file.
//
// The Swift class's @objc method declarations are the source of truth.
// This file mirrors them so old-arch React Native consumers (which discover
// methods via RCT_EXTERN_METHOD) and new-arch consumers (which dispatch via
// the codegen-generated TurboModule spec) both find consistent signatures.
//

#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

#ifdef RCT_NEW_ARCH_ENABLED
#import "RNDashXReactNativeSpec.h"
#endif

@interface RCT_EXTERN_MODULE(DashXReactNative, RCTEventEmitter)

RCT_EXTERN_METHOD(configure:(NSDictionary *)options);

RCT_EXTERN_METHOD(identify:(NSDictionary *)options);

RCT_EXTERN_METHOD(setIdentity:(id _Nullable)uid token:(id _Nullable)token);

RCT_EXTERN_METHOD(reset);

RCT_EXTERN_METHOD(track:(NSString *)event data:(id _Nullable)data);

RCT_EXTERN_METHOD(screen:(NSString *)screenName data:(id _Nullable)data);

RCT_EXTERN_METHOD(setCampaign:(NSDictionary *)campaign);

RCT_EXTERN_METHOD(setCampaignFromUrl:(NSString *)url);

RCT_EXTERN_METHOD(clearCampaign);

RCT_EXTERN_METHOD(fetchRecord:(NSString *)urn options:(id _Nullable)options resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(searchRecords:(NSString *)resource options:(id _Nullable)options resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(fetchStoredPreferences:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(saveStoredPreferences:(NSDictionary *)preferenceData resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(subscribe);

RCT_EXTERN_METHOD(unsubscribe:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(setLogLevel:(double)level);

RCT_EXTERN_METHOD(uploadAsset:(NSString *)filePath resource:(NSString *)resource attribute:(NSString *)attribute resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(fetchAsset:(NSString *)assetId resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(enableLifecycleTracking);

RCT_EXTERN_METHOD(enableAdTracking);

RCT_EXTERN_METHOD(processURL:(NSString *)url source:(id _Nullable)source forwardToLinkHandler:(BOOL)forwardToLinkHandler);

RCT_EXTERN_METHOD(trackNotificationNavigation:(id _Nullable)action notificationId:(id _Nullable)notificationId);

RCT_EXTERN_METHOD(requestNotificationPermission:(BOOL)fallbackToSettings resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(getNotificationPermissionStatus:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(setNotificationClickListenerReady:(BOOL)ready);

RCT_EXTERN_METHOD(setupLiveNotifications:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(startLiveNotification:(NSString *)notificationKey attributes:(NSDictionary *)attributes state:(NSDictionary *)state notificationType:(id _Nullable)notificationType options:(id _Nullable)options resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(isLiveNotificationDismissed:(NSString *)notificationKey resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(updateLiveNotification:(NSString *)notificationKey state:(NSDictionary *)state resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(endLiveNotification:(NSString *)notificationKey state:(id _Nullable)state dismissPolicy:(id _Nullable)dismissPolicy resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(canPostPromotedNotifications:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

RCT_EXTERN_METHOD(openPromotedNotificationSettings:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject);

@end

#ifdef RCT_NEW_ARCH_ENABLED
@interface DashXReactNative () <NativeDashXReactNativeSpec>
@end

@implementation DashXReactNative (TurboModule)

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeDashXReactNativeSpecJSI>(params);
}

@end
#endif
