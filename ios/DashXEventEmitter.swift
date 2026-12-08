import Foundation

class DashXEventEmitter {
    static let instance = DashXEventEmitter()
    static let maxPendingNotificationClicks = 10

    private static let notificationClickedEvent = "notificationClicked"

    private let lock = NSLock()
    private weak var eventEmitter: DashXReactNative?
    private var hasObservers = false
    private var notificationClickListenerReady = false
    // A JS bundle older than `setNotificationClickListenerReady` only adds its
    // listener, so that counts as ready until the first explicit signal.
    private var explicitReadinessUsed = false
    private var legacyListenerReady = false
    private var flushingNotificationClicks = false
    private var pendingNotificationClicks: [Any?] = []

    private init() {}

    func registerEventEmitter(eventEmitter: DashXReactNative) {
        lock.lock()
        self.eventEmitter = eventEmitter
        self.hasObservers = false
        self.notificationClickListenerReady = false
        self.explicitReadinessUsed = false
        self.legacyListenerReady = false
        lock.unlock()
    }

    func unregisterEventEmitter(_ eventEmitter: DashXReactNative) {
        lock.lock()
        if self.eventEmitter === eventEmitter {
            self.eventEmitter = nil
            self.hasObservers = false
            self.notificationClickListenerReady = false
            self.explicitReadinessUsed = false
            self.legacyListenerReady = false
        }
        lock.unlock()
    }

    func setObserving(_ observing: Bool, for emitter: DashXReactNative) {
        var shouldDrain = false

        lock.lock()
        if self.eventEmitter === emitter {
            self.hasObservers = observing
            if !observing {
                self.notificationClickListenerReady = false
                self.legacyListenerReady = false
            } else if canDrainNotificationClicksLocked() {
                self.flushingNotificationClicks = true
                shouldDrain = true
            }
        }
        lock.unlock()

        if shouldDrain {
            drainNotificationClicks()
        }
    }

    func setNotificationClickListenerReady(_ ready: Bool, for emitter: DashXReactNative) {
        var shouldDrain = false

        lock.lock()
        if self.eventEmitter === emitter {
            self.explicitReadinessUsed = true
            self.legacyListenerReady = false
            self.notificationClickListenerReady = ready
            if canDrainNotificationClicksLocked() {
                self.flushingNotificationClicks = true
                shouldDrain = true
            }
        }
        lock.unlock()

        if shouldDrain {
            drainNotificationClicks()
        }
    }

    func notificationClickListenerAdded(for emitter: DashXReactNative) {
        lock.lock()
        let isLegacy = self.eventEmitter === emitter && !self.explicitReadinessUsed
        if isLegacy {
            self.legacyListenerReady = true
        }
        lock.unlock()

        guard isLegacy else { return }
        // Native hears of the listener before JS has registered its callback, and a current
        // bundle follows up with the explicit signal, so buffered taps are flushed later.
        DispatchQueue.main.async { [weak self] in
            self?.flushNotificationClicksIfPossible()
        }
    }

    private func flushNotificationClicksIfPossible() {
        lock.lock()
        let shouldDrain = canDrainNotificationClicksLocked()
        if shouldDrain {
            self.flushingNotificationClicks = true
        }
        lock.unlock()

        if shouldDrain {
            drainNotificationClicks()
        }
    }

    private func isNotificationClickListenerReadyLocked() -> Bool {
        return self.explicitReadinessUsed ? self.notificationClickListenerReady : self.legacyListenerReady
    }

    func dispatch(name: String, body: Any?) {
        if name == Self.notificationClickedEvent {
            var shouldDrain = false

            lock.lock()
            if self.pendingNotificationClicks.count >= Self.maxPendingNotificationClicks {
                self.pendingNotificationClicks.removeFirst()
            }
            self.pendingNotificationClicks.append(body)
            if canDrainNotificationClicksLocked() {
                self.flushingNotificationClicks = true
                shouldDrain = true
            }
            lock.unlock()

            if shouldDrain {
                drainNotificationClicks()
            }
            return
        }

        var emitterToSend: DashXReactNative?
        lock.lock()
        if let emitter = self.eventEmitter, self.hasObservers, emitter.callableJSModules != nil {
            emitterToSend = emitter
        }
        lock.unlock()

        emitterToSend?.sendEvent(withName: name, body: body)
    }

    private func canDrainNotificationClicksLocked() -> Bool {
        guard !self.flushingNotificationClicks,
              !self.pendingNotificationClicks.isEmpty,
              let emitter = self.eventEmitter,
              self.hasObservers,
              isNotificationClickListenerReadyLocked(),
              emitter.callableJSModules != nil
        else {
            return false
        }
        return true
    }

    private func drainNotificationClicks() {
        while true {
            var emitterToSend: DashXReactNative?
            var bodyToSend: Any?

            lock.lock()
            if let emitter = self.eventEmitter,
               self.hasObservers,
               isNotificationClickListenerReadyLocked(),
               emitter.callableJSModules != nil,
               !self.pendingNotificationClicks.isEmpty {
                emitterToSend = emitter
                bodyToSend = self.pendingNotificationClicks.removeFirst()
            } else {
                self.flushingNotificationClicks = false
                lock.unlock()
                return
            }
            lock.unlock()

            emitterToSend?.sendEvent(withName: Self.notificationClickedEvent, body: bodyToSend)
        }
    }
}
