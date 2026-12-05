import { Component, createElement } from 'react';
import { View } from 'react-native';

export const AUTOCAPTURE_EVENT = '$autocapture';

export const TAP_SLOP = 10;

export const DEFAULT_MAX_ELEMENTS = 20;

export const MAX_ELEMENTS_LIMIT = 100;

const MAX_FIBER_STEPS = 1000;

const MAX_SIBLING_VISITS = 10000;

const MAX_TEXT_FIBERS = 50;

const MAX_TEXT_LENGTH = 255;

const MAX_CLEAN_INPUT = 1024;

const HOST_ROOT_TAG = 3;

// Card numbers and US social security numbers, with or without separators.
const SENSITIVE_TEXT = /\b(?:\d[ -]?){13,19}\b|\b\d{3}-\d{2}-\d{4}\b/;

const PRESS_HANDLERS = ['onPress', 'onLongPress', 'onPressIn', 'onPressOut'];

const INTERACTIVE_ROLES = new Set([
  'button',
  'link',
  'imagebutton',
  'togglebutton',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'tab',
  'checkbox',
  'radio',
  'switch',
  'option',
  'treeitem',
]);

const INPUT_PROPS = [
  'value',
  'defaultValue',
  'onChangeText',
  'secureTextEntry',
  'editable',
];

const ATTRIBUTION_FIELDS = [
  'name',
  'explicitLabel',
  'testID',
  'nativeID',
  'accessibilityLabel',
  'role',
];

const ROOT_STYLE = { flex: 1 };

function clean(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value)
    .slice(0, MAX_CLEAN_INPUT)
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || SENSITIVE_TEXT.test(text)) return undefined;
  return text.slice(0, MAX_TEXT_LENGTH);
}

function compact(object) {
  const result = {};
  for (const key of Object.keys(object)) {
    if (object[key] !== undefined) result[key] = object[key];
  }
  return result;
}

function propsOf(fiber) {
  const props = fiber.memoizedProps;
  return props !== null && typeof props === 'object' ? props : null;
}

function nameOf(type, depth = 0) {
  if (typeof type === 'function') {
    return type.displayName || type.name || undefined;
  }
  if (type && typeof type === 'object' && depth < 3) {
    return (
      (typeof type.displayName === 'string' && type.displayName) ||
      nameOf(type.render, depth + 1) ||
      nameOf(type.type, depth + 1)
    );
  }
  return undefined;
}

function present(value) {
  return value !== undefined && value !== null && value !== '';
}

function isContextType(type) {
  return (
    type !== null &&
    typeof type === 'object' &&
    ('_context' in type ||
      type.$$typeof === Symbol.for('react.context') ||
      type.$$typeof === Symbol.for('react.provider'))
  );
}

// Context providers also take a `value` prop.
function isInput(fiber) {
  const type = fiber.type;
  if (typeof type === 'string') {
    if (/textinput/i.test(type) || type === 'input' || type === 'textarea') {
      return true;
    }
  } else if (isContextType(type)) {
    return false;
  }
  const props = propsOf(fiber);
  return props !== null && INPUT_PROPS.some((key) => key in props);
}

function optedOut(fiber) {
  const props = propsOf(fiber);
  return props !== null && Boolean(props['dx-no-capture']);
}

// `_targetInst` and the fallbacks can hold the stale copy of a fiber after a re-render, whose
// props and return pointers lag the committed tree. Only the root's `current` and the committed
// child lists below it are authoritative, so each ancestor is re-resolved from the top down.
export function committedPath(fiber) {
  const path = [];
  for (let f = fiber; f; f = f.return) {
    if (path.length >= MAX_FIBER_STEPS) return null;
    path.push(f);
  }
  const top = path[path.length - 1];
  if (!top || top.tag !== HOST_ROOT_TAG || !top.stateNode) return null;
  let current = top.stateNode.current;
  if (!current || (current !== top && current !== top.alternate)) return null;

  const resolved = [current];
  let visits = 0;
  for (let i = path.length - 2; i >= 0; i--) {
    const wanted = path[i];
    let child = current.child;
    while (child && child !== wanted && child !== wanted.alternate) {
      visits += 1;
      if (visits > MAX_SIBLING_VISITS) return null;
      child = child.sibling;
    }
    if (!child) return null;
    current = child;
    resolved.push(child);
  }
  return resolved.reverse();
}

function describeFiber(fiber, props) {
  // Host fibers (RCTView, RCTText, div) repeat the props of the component that rendered them.
  if (typeof fiber.type === 'string') return null;

  const explicitLabel =
    typeof props['dx-label'] === 'string' && props['dx-label']
      ? props['dx-label']
      : undefined;
  const name = nameOf(fiber.elementType) || nameOf(fiber.type);
  if (!explicitLabel && !name) return null;

  const role = props.accessibilityRole ?? props.role;
  const accessibilityLabel = props.accessibilityLabel ?? props['aria-label'];
  const hasHandler = PRESS_HANDLERS.some(
    (key) => typeof props[key] === 'function'
  );
  const isTarget = hasHandler || INTERACTIVE_ROLES.has(role);
  return {
    props,
    name,
    explicitLabel,
    testID: props.testID,
    nativeID: props.nativeID,
    accessibilityLabel,
    role,
    hasHandler,
    isTarget,
    notable:
      isTarget ||
      present(props.testID) ||
      present(props.nativeID) ||
      present(accessibilityLabel) ||
      present(explicitLabel),
    parts: [
      {
        fiber,
        isTarget,
        accessibilityLabel,
        captureText: Boolean(props['dx-capture-text']),
      },
    ],
  };
}

function shares(inner, outer, key) {
  return present(inner[key]) && inner[key] === outer[key];
}

// Components forward their props to the views they render (Pressable to View, a custom button to
// Pressable), and memo and forwardRef wrappers share one props object, so one element the app
// wrote shows up as a run of fibers carrying the same values.
function sameElement(inner, outer) {
  if (inner.props === outer.props) return true;
  return (
    outer.notable &&
    (shares(inner, outer, 'testID') ||
      shares(inner, outer, 'nativeID') ||
      shares(inner, outer, 'accessibilityLabel') ||
      shares(inner, outer, 'explicitLabel') ||
      PRESS_HANDLERS.some(
        (key) =>
          typeof inner.props[key] === 'function' &&
          inner.props[key] === outer.props[key]
      ) ||
      (!inner.hasHandler && shares(inner, outer, 'role')))
  );
}

// Merging only attributes the element. Text and accessibility labels, and the consent to send
// them, stay on the parts that carry them.
function merge(inner, outer) {
  const merged = {
    ...outer,
    hasHandler: inner.hasHandler || outer.hasHandler,
    isTarget: inner.isTarget || outer.isTarget,
    notable: inner.notable || outer.notable,
    parts: inner.parts.concat(outer.parts),
  };
  for (const key of ATTRIBUTION_FIELDS) {
    if (!present(merged[key])) merged[key] = inner[key];
  }
  return merged;
}

function labelOf(entry) {
  return entry.explicitLabel || entry.name;
}

function selectorPart(entry) {
  const label = clean(labelOf(entry)) || clean(entry.name) || 'Unknown';
  const testID = clean(entry.testID);
  return testID ? `${label}[testID=${testID}]` : label;
}

// Raw text is the only fiber whose memoizedProps is a string. Opted-out and input subtrees are
// pruned before anything under them is read.
function textOf(fiber) {
  const parts = [];
  let remaining = MAX_TEXT_LENGTH;
  let visited = 0;
  const stack = fiber.child ? [fiber.child] : [];
  while (stack.length > 0 && remaining > 0 && visited < MAX_TEXT_FIBERS) {
    const node = stack.pop();
    visited += 1;
    if (node.sibling) stack.push(node.sibling);
    const props = node.memoizedProps;
    if (typeof props === 'string' || typeof props === 'number') {
      const text = String(props).slice(0, remaining);
      parts.push(text);
      remaining -= text.length;
    } else if (node.child && !optedOut(node) && !isInput(node)) {
      stack.push(node.child);
    }
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

// `_targetInst` is set by both React Native renderers and by react-dom. Without it, a Fabric
// public instance holds its fiber in `__internalInstanceHandle` and a react-native-web DOM node
// in a `__reactFiber$<random>` key.
export function fiberFromEvent(event) {
  if (!event) return null;
  if (event._targetInst) return event._targetInst;
  const target = event.target;
  if (!target || typeof target !== 'object') return null;
  if (target.__internalInstanceHandle) return target.__internalInstanceHandle;
  const key = Object.keys(target).find((k) => k.startsWith('__reactFiber$'));
  return key ? target[key] : null;
}

function maxElementsOf(value) {
  if (typeof value !== 'number' || !(value >= 1)) return DEFAULT_MAX_ELEMENTS;
  return Math.min(Math.floor(value), MAX_ELEMENTS_LIMIT);
}

export function describeTouch(fiber, options = {}, owner = null) {
  const path = committedPath(fiber);
  if (!path) return null;
  if (owner && !path.some((f) => f.stateNode === owner)) return null;
  if (path.some(optedOut)) return null;

  const maxElements = maxElementsOf(options.maxElements);
  const ignored = new Set(
    Array.isArray(options.ignoreLabels) ? options.ignoreLabels : []
  );
  const chain = [];
  let target = null;
  const finish = (entry) => {
    if (ignored.has(labelOf(entry))) return;
    if (!target && entry.isTarget) target = entry;
    if (chain.length < maxElements) chain.push(entry);
  };

  let run = null;
  for (const f of path) {
    if (target && chain.length >= maxElements) break;
    const props = propsOf(f);
    if (!props) continue;
    const entry = describeFiber(f, props);
    if (!entry) continue;
    if (run && sameElement(run, entry)) {
      run = merge(run, entry);
    } else if (!run || entry.notable) {
      if (run) finish(run);
      run = entry;
    }
  }
  if (run) finish(run);
  if (!target) return null;

  const outermost = path.indexOf(target.parts[target.parts.length - 1].fiber);
  const inInput = path.slice(0, outermost + 1).some(isInput);
  let text;
  let accessibilityLabel;
  if (!inInput) {
    const textPart = options.maskAllText
      ? target.parts.find((part) => part.captureText)
      : target.parts.find((part) => part.isTarget);
    text = textPart ? clean(textOf(textPart.fiber)) : undefined;

    const labelPart = target.parts.find((part) =>
      present(part.accessibilityLabel)
    );
    if (labelPart && (!options.maskAllText || labelPart.captureText)) {
      accessibilityLabel = clean(labelPart.accessibilityLabel);
    }
  }

  return compact({
    label: clean(labelOf(target)) || clean(target.name) || 'Unknown',
    text,
    testID: clean(target.testID),
    accessibilityLabel,
    role: clean(target.role),
    nativeID: clean(target.nativeID),
    selector: chain.slice().reverse().map(selectorPart).join(' > '),
  });
}

export function isTap(start, end) {
  return (
    Math.hypot(end.pageX - start.pageX, end.pageY - start.pageY) <= TAP_SLOP
  );
}

// Android's bridge stringifies every value and cannot carry nested data, so the payload is flat
// strings on both platforms.
export function touchPayload(description, touch, screen) {
  return compact({
    eventType: 'touch',
    ...description,
    screen: typeof screen === 'string' && screen ? screen : undefined,
    x: String(Math.round(touch.pageX)),
    y: String(Math.round(touch.pageY)),
  });
}

function touchOf(nativeEvent) {
  if (!nativeEvent) return null;
  if (typeof nativeEvent.pageX === 'number') return nativeEvent;
  const touch = nativeEvent.changedTouches && nativeEvent.changedTouches[0];
  return touch && typeof touch.pageX === 'number' ? touch : null;
}

function activeTouches(nativeEvent) {
  const touches = nativeEvent && nativeEvent.touches;
  return touches && typeof touches.length === 'number' ? touches.length : 0;
}

export function createTouchCapture({ isEnabled, currentScreen, track }) {
  class DashXTouchCapture extends Component {
    gesture = null;

    onTouchStart = (event) => {
      try {
        const nativeEvent = event && event.nativeEvent;
        const touch = touchOf(nativeEvent);
        if (!touch) return;
        const fingers = activeTouches(nativeEvent) || 1;
        if (!this.gesture || fingers <= 1) {
          this.gesture = {
            pageX: touch.pageX,
            pageY: touch.pageY,
            ids: new Set(),
            rejected: false,
          };
        }
        this.gesture.ids.add(touch.identifier);
        if (fingers > 1 || this.gesture.ids.size > 1) {
          this.gesture.rejected = true;
        }
      } catch {
        this.gesture = null;
      }
    };

    // A drag is a scroll or swipe, not a tap on the element under the finger, even if it ends
    // back where it started.
    onTouchMove = (event) => {
      try {
        const gesture = this.gesture;
        if (!gesture || gesture.rejected) return;
        const nativeEvent = event && event.nativeEvent;
        const touch = touchOf(nativeEvent);
        if (
          activeTouches(nativeEvent) > 1 ||
          (touch && !isTap(gesture, touch))
        ) {
          gesture.rejected = true;
        }
      } catch {
        this.gesture = null;
      }
    };

    onTouchEnd = (event) => {
      try {
        const gesture = this.gesture;
        const nativeEvent = event && event.nativeEvent;
        const touch = touchOf(nativeEvent);
        if (!gesture || !touch) return;
        gesture.ids.delete(touch.identifier);
        if (activeTouches(nativeEvent) > 1) gesture.rejected = true;
        if (gesture.ids.size > 0) return;
        this.gesture = null;
        if (gesture.rejected || !isTap(gesture, touch)) return;
        if (!isEnabled()) return;

        const { maskAllText, ignoreLabels, maxElements } = this.props;
        const description = describeTouch(
          fiberFromEvent(event),
          { maskAllText, ignoreLabels, maxElements },
          this
        );
        if (!description) return;
        track(
          AUTOCAPTURE_EVENT,
          touchPayload(description, touch, currentScreen())
        );
      } catch {
        this.gesture = null;
      }
    };

    onTouchCancel = () => {
      this.gesture = null;
    };

    render() {
      const { style, children } = this.props;
      return createElement(
        View,
        {
          style: style ? [ROOT_STYLE, style] : ROOT_STYLE,
          onTouchStartCapture: this.onTouchStart,
          onTouchMoveCapture: this.onTouchMove,
          onTouchEndCapture: this.onTouchEnd,
          onTouchCancelCapture: this.onTouchCancel,
        },
        children
      );
    }
  }

  return DashXTouchCapture;
}
