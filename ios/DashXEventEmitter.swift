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
    // Bumped when observing stops, so an activation deferred before that
    // cannot apply to listeners added after it.
    private var observingGeneration = 0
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
        self.observingGeneration += 1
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
                self.observingGeneration += 1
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
        // Native hears of the listener before JS has registered its callback, and a current
        // bundle sends the explicit signal instead, so the listener counts as ready only later.
        lock.lock()
        let isLegacy = self.eventEmitter === emitter && !self.explicitReadinessUsed
        let generation = self.observingGeneration
        lock.unlock()

        guard isLegacy else { return }

        DispatchQueue.main.async { [weak self, weak emitter] in
            guard let self = self, let emitter = emitter else { return }
            self.activateLegacyNotificationClickListener(for: emitter, generation: generation)
        }
    }

    private func activateLegacyNotificationClickListener(for emitter: DashXReactNative, generation: Int) {
        var shouldDrain = false

        lock.lock()
        if self.eventEmitter === emitter,
           self.hasObservers,
           self.observingGeneration == generation,
           !self.explicitReadinessUsed {
            self.legacyListenerReady = true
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
