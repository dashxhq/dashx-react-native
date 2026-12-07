import Foundation

class DashXEventEmitter {
    static let instance = DashXEventEmitter()
    static let maxPendingNotificationClicks = 10

    private static let notificationClickedEvent = "notificationClicked"

    private let lock = NSLock()
    private weak var eventEmitter: DashXReactNative?
    private var hasObservers = false
    private var notificationClickListenerReady = false
    private var flushingNotificationClicks = false
    private var pendingNotificationClicks: [Any?] = []

    private init() {}

    func registerEventEmitter(eventEmitter: DashXReactNative) {
        lock.lock()
        self.eventEmitter = eventEmitter
        self.hasObservers = false
        self.notificationClickListenerReady = false
        lock.unlock()
    }

    func unregisterEventEmitter(_ eventEmitter: DashXReactNative) {
        lock.lock()
        if self.eventEmitter === eventEmitter {
            self.eventEmitter = nil
            self.hasObservers = false
            self.notificationClickListenerReady = false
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
              self.notificationClickListenerReady,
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
               self.notificationClickListenerReady,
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

            guard let emitter = emitterToSend else { return }

            if emitter.callableJSModules == nil {
                lock.lock()
                if self.pendingNotificationClicks.count < Self.maxPendingNotificationClicks {
                    self.pendingNotificationClicks.insert(bodyToSend, at: 0)
                }
                if let nextEmitter = self.eventEmitter,
                   nextEmitter !== emitter,
                   self.hasObservers,
                   self.notificationClickListenerReady,
                   nextEmitter.callableJSModules != nil {
                    lock.unlock()
                    continue
                }
                self.flushingNotificationClicks = false
                lock.unlock()
                return
            }

            emitter.sendEvent(withName: Self.notificationClickedEvent, body: bodyToSend)
        }
    }
}
