import Foundation
import UIKit
import UserNotifications
import DashX
import FirebaseMessaging

/// The result of handling a notification response.
/// Consumers can use `url` to navigate and `actionIdentifier` for custom action handling.
@objc(DashXNotificationResponseResult)
public final class DashXNotificationResponseResult: NSObject {
    @objc public let userInfo: [AnyHashable: Any]
    @objc public let actionIdentifier: String
    /// The DashX notification URL, if present in the payload.
    @objc public let url: URL?
    /// The resolved navigation intent for the tap / action button.
    /// Non-@objc (the enum isn't representable in Obj-C); read via Swift.
    public let navigationAction: NavigationAction?

    init(userInfo: [AnyHashable: Any], actionIdentifier: String, url: URL?, navigationAction: NavigationAction?) {
        self.userInfo = userInfo
        self.actionIdentifier = actionIdentifier
        self.url = url
        self.navigationAction = navigationAction
    }
}

@objc(DashXNotificationHandler)
public final class DashXNotificationHandler: NSObject {

    @objc
    public static func handleRemoteNotification(
        userInfo: [AnyHashable: Any],
        completionHandler: @escaping (UIBackgroundFetchResult) -> Void
    ) {
        Messaging.messaging().appDidReceiveMessage(userInfo)

        DashXEventEmitter.instance.dispatch(
            name: "messageReceived",
            body: bridgeSafePayload(from: userInfo)
        )

        // Alert pushes (aps.alert present) are displayed by iOS directly via
        // the Notification Service Extension. Skipping the silent-push
        // reconstruction prevents a duplicate `add()` from racing the
        // system-displayed banner and clobbering its NSE-attached image.
        if let aps = userInfo["aps"] as? [AnyHashable: Any], aps["alert"] != nil {
            completionHandler(.newData)
            return
        }

        guard let dashxData = userInfo.dashxNotificationData() else {
            completionHandler(.noData)
            return
        }

        // iOS may suspend the app once it has the fetch result, so that result
        // waits for the delivered request.
        let reportResult = trackDelivered(userInfo, before: completionHandler)

        // A `dashx` block with no title, body or image has nothing to show.
        guard dashxData.hasDisplayableContent else {
            reportResult(.noData)
            return
        }

        let content = UNMutableNotificationContent()
        content.sound = UNNotificationSound.default
        content.title = dashxData.title
        content.body = dashxData.body
        content.userInfo = userInfo.merging([DashXNotificationKeys.deliveryTracked: true]) { _, marked in marked }
        content.categoryIdentifier = Constants.DASHX_NOTIFICATION_CATEGORY_IDENTIFIER

        var actions: [UNNotificationAction] = []
        if let actionButtons = dashxData.actionButtons {
            for button in actionButtons {
                actions.append(
                    UNNotificationAction(
                        identifier: button.identifier,
                        title: button.label,
                        options: [.foreground]
                    )
                )
            }
        }

        let category = UNNotificationCategory(
            identifier: Constants.DASHX_NOTIFICATION_CATEGORY_IDENTIFIER,
            actions: actions,
            intentIdentifiers: [],
            options: .customDismissAction
        )
        UNUserNotificationCenter.current().setNotificationCategories([category])

        // Defer the completion handler until after the local notification has
        // actually been added. iOS suspends the process the moment we call
        // `completionHandler`, so firing it before the async download + add
        // chain finishes was dropping notifications mid-flight. The 25s budget
        // sits comfortably under iOS's ~30s background-push limit. Scheduling
        // was not confirmed by then, so it reports `.failed`, cancels the image
        // download and submits nothing further; a request already handed to
        // the notification center may still be shown. `.newData` is kept for a
        // notification that was scheduled.
        let delivery = NotificationDelivery(reportResult)
        DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(25)) {
            delivery.complete(.failed)
        }

        if let imageURL = dashxData.imageURL {
            createNotificationWithImage(id: dashxData.id, imageURL: imageURL, content: content, delivery: delivery)
        } else {
            _ = createNotification(id: dashxData.id, content: content, delivery: delivery)
        }
    }

    /// Reports one fetch result for a push, from whichever of the download,
    /// scheduling and timeout callbacks comes first, and stops the work that
    /// is still pending at that point.
    private final class NotificationDelivery {
        private let lock = NSLock()
        private let completionHandler: (UIBackgroundFetchResult) -> Void
        private var finished = false
        private var downloadTask: URLSessionDownloadTask?

        init(_ completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
            self.completionHandler = completionHandler
        }

        func start(_ task: URLSessionDownloadTask) {
            lock.lock()
            let alreadyFinished = finished
            if !alreadyFinished {
                downloadTask = task
            }
            lock.unlock()

            if alreadyFinished {
                task.cancel()
            } else {
                task.resume()
            }
        }

        /// Runs `submit` unless a result was already reported, and returns whether it ran.
        func submitIfPending(_ submit: () -> Void) -> Bool {
            lock.lock()
            defer { lock.unlock() }
            guard !finished else { return false }
            submit()
            return true
        }

        func complete(_ result: UIBackgroundFetchResult) {
            lock.lock()
            guard !finished else {
                lock.unlock()
                return
            }
            finished = true
            let task = downloadTask
            downloadTask = nil
            lock.unlock()

            task?.cancel()
            completionHandler(result)
        }
    }

    /// How long a fetch result waits for the delivered request. Covers a
    /// request that is only queued until `DashX.configure`.
    private static let deliveredTrackingTimeout: DispatchTimeInterval = .seconds(3)

    /// Tracks `userInfo` as delivered and returns a completion handler that
    /// reports its fetch result once that request has finished or
    /// `deliveredTrackingTimeout` has passed.
    private static func trackDelivered(
        _ userInfo: [AnyHashable: Any],
        before completionHandler: @escaping (UIBackgroundFetchResult) -> Void
    ) -> (UIBackgroundFetchResult) -> Void {
        let tracking = DispatchGroup()
        tracking.enter()

        // Both callers run on the main queue.
        var finished = false
        let finish = {
            guard !finished else { return }
            finished = true
            tracking.leave()
        }

        DashX.trackMessage(message: userInfo, event: .delivered) { _ in finish() }
        DispatchQueue.main.asyncAfter(deadline: .now() + deliveredTrackingTimeout, execute: finish)

        return { result in
            tracking.notify(queue: .main) { completionHandler(result) }
        }
    }

    private static let imageDownloadSession: URLSession = {
        let configuration = URLSessionConfiguration.default
        // Leaves time to schedule the notification without its image before the 25s budget ends.
        configuration.timeoutIntervalForResource = 20
        return URLSession(configuration: configuration)
    }()

    @objc
    @discardableResult
    public static func handleNotificationResponse(_ response: UNNotificationResponse) -> DashXNotificationResponseResult {
        let userInfo = response.notification.request.content.userInfo

        Messaging.messaging().appDidReceiveMessage(userInfo)

        DashXEventEmitter.instance.dispatch(
            name: "messageReceived",
            body: bridgeSafePayload(from: userInfo)
        )

        if response.actionIdentifier == UNNotificationDismissActionIdentifier {
            DashX.trackMessage(message: userInfo, event: .dismissed)
        } else {
            DashX.trackMessage(message: userInfo, event: .clicked)
        }

        let notificationUrl = userInfo.dashxNotificationUrl()
        let dashxData = userInfo.dashxNotificationData()
        let navigationAction = dashxData?.navigationAction(forActionIdentifier: response.actionIdentifier)

        if response.actionIdentifier != UNNotificationDismissActionIdentifier, dashxData != nil {
            let tapURL: URL?
            switch navigationAction {
            case .deepLink(let url), .richLanding(let url):
                tapURL = url
            case .screen, .clickAction:
                tapURL = nil
            case nil:
                tapURL = response.actionIdentifier == UNNotificationDefaultActionIdentifier ? notificationUrl : nil
            }
            if let tapURL {
                DashX.setCampaign(from: tapURL)
            }
            DashXEventEmitter.instance.dispatch(
                name: "notificationClicked",
                body: [
                    "notification": bridgeSafePayload(from: userInfo),
                    "action": jsonDictionary(from: navigationAction) ?? NSNull(),
                    "actionIdentifier": response.actionIdentifier,
                ]
            )
        }

        return DashXNotificationResponseResult(
            userInfo: userInfo,
            actionIdentifier: response.actionIdentifier,
            url: notificationUrl,
            navigationAction: navigationAction
        )
    }

    // MARK: - Device Token

    /// Bridges the APNS device token to Firebase Cloud Messaging and registers
    /// the FCM token with DashX. Call this from
    /// `application(_:didRegisterForRemoteNotificationsWithDeviceToken:)`.
    @objc
    public static func handleDeviceToken(_ deviceToken: Data) {
        // Force the APNs environment explicitly rather than using `.unknown`
        // (auto-detect). Firebase's auto-detection reads the token's aps
        // entitlement from the signed binary and sometimes mis-tags dev
        // builds as production, producing an FCM token whose pushes silently
        // fail at APNs with 410 Unregistered.
        #if DEBUG
        Messaging.messaging().setAPNSToken(deviceToken, type: .sandbox)
        #else
        Messaging.messaging().setAPNSToken(deviceToken, type: .prod)
        #endif
        Messaging.messaging().token { token, error in
            if let token = token {
                DashX.setFCMToken(to: token)
            }
        }
    }

    // MARK: - Foreground Notification

    /// Handles a notification that arrived while the app is in the foreground.
    /// Tracks the delivery event, emits `messageReceived` to JS, forwards to
    /// Firebase analytics, and presents the notification as a banner with sound.
    /// Call this from `userNotificationCenter(_:willPresent:withCompletionHandler:)`.
    @objc
    public static func handleForegroundNotification(
        _ notification: UNNotification,
        completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        let userInfo = notification.request.content.userInfo

        Messaging.messaging().appDidReceiveMessage(userInfo)

        // Already tracked: when its silent push arrived, for a notification this
        // handler scheduled, or by the Notification Service Extension.
        if (userInfo[DashXNotificationKeys.deliveryTracked] as? Bool) != true {
            DashX.trackMessage(message: userInfo, event: .delivered)
        }

        DashXEventEmitter.instance.dispatch(
            name: "messageReceived",
            body: bridgeSafePayload(from: userInfo)
        )

        completionHandler([.banner, .sound])
    }

    // MARK: - Private Helpers

    private static func createNotification(
        id: String,
        content: UNMutableNotificationContent,
        delivery: NotificationDelivery
    ) -> Bool {
        let request = UNNotificationRequest(identifier: id, content: content, trigger: nil)
        return delivery.submitIfPending {
            UNUserNotificationCenter.current().add(request) { error in
                if let error = error {
                    DashXLog.d(tag: #function, "Failed to schedule notification: \(error.localizedDescription)")
                    delivery.complete(.failed)
                    return
                }
                delivery.complete(.newData)
            }
        }
    }

    private static func createNotificationWithImage(
        id: String,
        imageURL: URL,
        content: UNMutableNotificationContent,
        delivery: NotificationDelivery
    ) {
        let task = imageDownloadSession.downloadTask(with: imageURL) { location, response, error in
            // A 4xx or 5xx answer still downloads a file: its error page.
            let statusOK = (response as? HTTPURLResponse).map { (200..<300).contains($0.statusCode) } ?? true
            var attachedFile: URL?
            if let location = location, error == nil, statusOK {
                let tmpFile = FileManager.default.temporaryDirectory
                    .appendingPathComponent(UUID().uuidString + ".png")
                var moved = false
                do {
                    try FileManager.default.moveItem(at: location, to: tmpFile)
                    moved = true
                    content.attachments = [
                        try UNNotificationAttachment(identifier: "\(id)-attachment", url: tmpFile, options: nil)
                    ]
                    attachedFile = tmpFile
                } catch {
                    if moved {
                        try? FileManager.default.removeItem(at: tmpFile)
                    }
                    DashXLog.d(tag: #function, "Failed to attach notification image: \(error.localizedDescription)")
                }
            }

            // An image-only push whose image could not be attached has nothing left to show.
            if content.attachments.isEmpty, content.title.isEmpty, content.body.isEmpty {
                delivery.complete(.failed)
                return
            }
            let submitted = createNotification(id: id, content: content, delivery: delivery)
            // The notification center takes the file over only with a submitted request.
            if !submitted, let attachedFile = attachedFile {
                try? FileManager.default.removeItem(at: attachedFile)
            }
        }
        delivery.start(task)
    }

    /// Serializes a ``NavigationAction`` into the JS-bridge shape mirrored by
    /// `NavigationAction` in `index.d.ts`. Returns `nil` for `nil` input.
    private static func jsonDictionary(from action: NavigationAction?) -> [String: Any]? {
        guard let action else { return nil }
        switch action {
        case .deepLink(let url):
            return ["type": "deepLink", "url": url.absoluteString]
        case .screen(let name, let data):
            var dict: [String: Any] = ["type": "screen", "name": name]
            if let data { dict["data"] = data }
            return dict
        case .richLanding(let url):
            return ["type": "richLanding", "url": url.absoluteString]
        case .clickAction(let actionString):
            return ["type": "clickAction", "action": actionString]
        }
    }

    private static func bridgeSafePayload(from userInfo: [AnyHashable: Any]) -> [String: Any] {
        userInfo.reduce(into: [String: Any]()) { result, pair in
            let key = String(describing: pair.key)
            let value = pair.value
            if let str = value as? String {
                result[key] = str
            } else if let num = value as? NSNumber {
                result[key] = num
            } else if let dict = value as? [AnyHashable: Any] {
                result[key] = bridgeSafePayload(from: dict)
            } else if let arr = value as? [Any] {
                result[key] = arr.map { item -> Any in
                    if let str = item as? String { return str }
                    if let num = item as? NSNumber { return num }
                    if let d = item as? [AnyHashable: Any] { return bridgeSafePayload(from: d) }
                    return "\(item)"
                }
            } else {
                result[key] = "\(value)"
            }
        }
    }
}
