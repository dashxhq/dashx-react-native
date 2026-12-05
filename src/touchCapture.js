import { Component, createElement } from 'react';
import { Platform, TextInput, View } from 'react-native';

export const AUTOCAPTURE_EVENT = '$autocapture';

export const TAP_SLOP = 10;

export const DEFAULT_MAX_ELEMENTS = 20;

export const MAX_ELEMENTS_LIMIT = 100;

const MAX_FIBER_STEPS = 1000;

const MAX_SIBLING_VISITS = 10000;

// Only a guard against a corrupt sibling list; React's lists are finite and acyclic.
const MAX_SIBLING_VISITS_ABOVE_OWNER = 1000000;

const MAX_TEXT_FIBERS = 200;

const MAX_TEXT_LENGTH = 255;

// Text is collected past the cutoff so a number straddling it is still redacted.
const MAX_TEXT_LOOKAHEAD = 300;

const MAX_CLEAN_INPUT = 1024;

const MAX_TEXT_SCAN = 10000;

const NUMBER_SPAN = 25;

const WHITESPACE = /\s/;

const TRAILING_NUMBER = /\d[\d\s-]*$/;

const MAX_STYLE_VISITS = 100;

const MAX_TOUCHES = 20;

const HOST_ROOT_TAG = 3;

const HOST_PORTAL_TAG = 4;

const OFFSCREEN_TAGS = new Set([22, 23]);

// Card numbers and US social security numbers, bounded by non-digits rather than word boundaries
// so a number glued to letters still matches. Hermes has no lookbehind.
const SENSITIVE_TEXT =
  /(?:^|\D)\d(?:[ -]?\d){12,18}(?!\d)|(?:^|\D)\d{3}-\d{2}-\d{4}(?!\d)/;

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
  'adjustable',
  'option',
  'treeitem',
]);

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

function isTextInputType(type, depth = 0) {
  if (!type || !TextInput || depth > 3) return false;
  if (type === TextInput || type === TextInput.render) return true;
  return (
    typeof type === 'object' &&
    (isTextInputType(type.render, depth + 1) ||
      isTextInputType(type.type, depth + 1))
  );
}

function isInput(fiber) {
  const type = fiber.type;
  if (typeof type === 'string') {
    if (/textinput/i.test(type)) return true;
  } else if (isTextInputType(fiber.elementType) || isTextInputType(type)) {
    return true;
  }
  const props = propsOf(fiber);
  return props !== null && Boolean(props.secureTextEntry);
}

function optedOut(fiber) {
  const props = propsOf(fiber);
  return props !== null && Boolean(props['dx-no-capture']);
}

function styleHides(style) {
  let display;
  let visibility;
  let visits = 0;
  const stack = [style];
  while (stack.length > 0 && visits < MAX_STYLE_VISITS) {
    const item = stack.pop();
    visits += 1;
    if (Array.isArray(item)) {
      for (let i = 0; i < item.length && i < MAX_STYLE_VISITS; i++) {
        stack.push(item[i]);
      }
    } else if (item && typeof item === 'object') {
      if (display === undefined && 'display' in item) display = item.display;
      if (visibility === undefined && 'visibility' in item) {
        visibility = item.visibility;
      }
    }
  }
  return display === 'none' || visibility === 'hidden';
}

// Suspense keeps the primary children of a shown fallback mounted inside a hidden Offscreen fiber.
function isHidden(fiber) {
  const props = propsOf(fiber);
  if (OFFSCREEN_TAGS.has(fiber.tag)) {
    return (
      (fiber.memoizedState !== null && fiber.memoizedState !== undefined) ||
      (props !== null && props.mode === 'hidden')
    );
  }
  return (
    typeof fiber.type === 'string' &&
    props !== null &&
    (props.hidden === true || styleHides(props.style))
  );
}

function rendersElsewhere(fiber) {
  return (
    fiber.tag === HOST_PORTAL_TAG ||
    (typeof fiber.type === 'string' && /modalhostview/i.test(fiber.type))
  );
}

// `_targetInst` and the Fabric fallback can hold the stale copy of a fiber after a re-render,
// whose props and return pointers lag the committed tree. Only the root's `current` and the
// committed child lists below it are authoritative, so each ancestor is re-resolved from the top
// down. Below the capture owner the scan fails closed at a fixed budget.
export function committedPath(fiber, owner = null) {
  const path = [];
  for (let f = fiber; f; f = f.return) {
    if (path.length >= MAX_FIBER_STEPS) return null;
    path.push(f);
  }
  const top = path[path.length - 1];
  if (!top || top.tag !== HOST_ROOT_TAG || !top.stateNode) return null;
  let current = top.stateNode.current;
  if (!current || (current !== top && current !== top.alternate)) return null;

  const ownerIndex = owner ? path.findIndex((f) => f.stateNode === owner) : -1;
  const resolved = [current];
  let visits = 0;
  for (let i = path.length - 2; i >= 0; i--) {
    const wanted = path[i];
    const alternate = wanted.alternate;
    const limit =
      i >= ownerIndex && ownerIndex !== -1
        ? MAX_SIBLING_VISITS_ABOVE_OWNER
        : MAX_SIBLING_VISITS;
    let child = current.child;
    let scanned = 0;
    while (child && child !== wanted && child !== alternate) {
      scanned += 1;
      if (i < ownerIndex || ownerIndex === -1) visits += 1;
      if (scanned > limit || visits > MAX_SIBLING_VISITS) return null;
      child = child.sibling;
    }
    if (!child) return null;
    current = child;
    resolved.push(child);
  }
  return resolved.reverse();
}

function describeFiber(fiber, props) {
  // Host fibers (RCTView, RCTText) repeat the props of the component that rendered them.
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
    parts: [{ fiber, props, isTarget, accessibilityLabel }],
  };
}

function shares(inner, outer, key) {
  return present(inner[key]) && inner[key] === outer[key];
}

function sharesHandler(innerProps, outerProps) {
  return PRESS_HANDLERS.some(
    (key) =>
      typeof innerProps[key] === 'function' &&
      innerProps[key] === outerProps[key]
  );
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
      sharesHandler(inner.props, outer.props) ||
      (!inner.hasHandler && shares(inner, outer, 'role')))
  );
}

function absorb(run, outer) {
  for (const key of ATTRIBUTION_FIELDS) {
    if (present(outer[key])) run[key] = outer[key];
  }
  run.props = outer.props;
  run.hasHandler = run.hasHandler || outer.hasHandler;
  run.isTarget = run.isTarget || outer.isTarget;
  run.notable = run.notable || outer.notable;
  for (const part of outer.parts) run.parts.push(part);
}

function conflicts(a, b) {
  return present(a) && present(b) && a !== b;
}

// Consent and text belong to the nearest touch target and to fibers it provably forwards to or
// from: one props object or one press handler. A shared role is not proof.
function consentGroup(target) {
  const nearest = target.parts.find((part) => part.isTarget);
  return target.parts.filter(
    (part) =>
      part === nearest ||
      (!conflicts(part.props.testID, nearest.props.testID) &&
        !conflicts(part.props.nativeID, nearest.props.nativeID) &&
        (part.props === nearest.props ||
          sharesHandler(part.props, nearest.props)))
  );
}

function labelOf(entry) {
  return entry.explicitLabel || entry.name;
}

function selectorPart(entry) {
  const label = clean(labelOf(entry)) || clean(entry.name) || 'Unknown';
  const testID = clean(entry.testID);
  return testID ? `${label}[testID=${testID}]` : label;
}

// Whether the digits at the end of the collected text may go on past the cut: the next character
// that is not a space or hyphen is a digit, or none is found nearby.
function continuesNumber(raw, from, moreNodes) {
  for (let i = from; i < raw.length && i < from + NUMBER_SPAN; i++) {
    const ch = raw[i];
    if (ch >= '0' && ch <= '9') return true;
    if (ch !== '-' && !WHITESPACE.test(ch)) return false;
  }
  return from + NUMBER_SPAN <= raw.length || moreNodes;
}

// Raw text is the only fiber whose memoizedProps is a string. Raw text under one native text block
// (nested Text is inline) is joined as is; separate blocks get a space. Opted-out, input, hidden
// and portal subtrees are pruned before anything under them is read. Whitespace is collapsed as it
// is read, so the read-ahead budget counts visible characters.
function textOf(fiber) {
  let text = '';
  let lastBlock;
  let visited = 0;
  let scanned = 0;
  const stack = fiber.child ? [[fiber.child, null]] : [];
  while (stack.length > 0) {
    // Stopping at the node limit could cut a number in half and hide it from redaction.
    if (visited >= MAX_TEXT_FIBERS) return undefined;
    const [node, block] = stack.pop();
    visited += 1;
    if (node.sibling) stack.push([node.sibling, block]);
    const props = node.memoizedProps;
    if (typeof props === 'string' || typeof props === 'number') {
      const raw = String(props);
      if (text && block !== lastBlock && !text.endsWith(' ')) text += ' ';
      lastBlock = block;
      for (let i = 0; i < raw.length; i++) {
        if (text.length >= MAX_TEXT_LOOKAHEAD || scanned >= MAX_TEXT_SCAN) {
          const cutInNumber =
            TRAILING_NUMBER.test(text.slice(-NUMBER_SPAN)) &&
            continuesNumber(raw, i, stack.length > 0);
          return cutInNumber ? undefined : text || undefined;
        }
        scanned += 1;
        const ch = raw[i];
        if (!WHITESPACE.test(ch)) text += ch;
        else if (text && !text.endsWith(' ')) text += ' ';
      }
    } else if (
      node.child &&
      !optedOut(node) &&
      !isInput(node) &&
      !isHidden(node) &&
      !rendersElsewhere(node)
    ) {
      const opensBlock =
        typeof node.type === 'string' && node.type !== 'RCTVirtualText';
      stack.push([node.child, opensBlock ? node : block]);
    }
  }
  return text || undefined;
}

// `_targetInst` is set by both React Native renderers. Without it, a Fabric public instance holds
// its fiber in `__internalInstanceHandle`.
export function fiberFromEvent(event) {
  if (!event) return null;
  if (event._targetInst) return event._targetInst;
  const target = event.target;
  if (!target || typeof target !== 'object') return null;
  return target.__internalInstanceHandle || null;
}

function maxElementsOf(value) {
  if (typeof value !== 'number' || !(value >= 1)) return DEFAULT_MAX_ELEMENTS;
  return Math.min(Math.floor(value), MAX_ELEMENTS_LIMIT);
}

// With an owner, options come from its committed props: a render that suspends before commit has
// already updated the instance's `this.props`.
export function describeTouch(fiber, options = {}, owner = null) {
  const path = committedPath(fiber, owner);
  if (!path) return null;
  if (owner) {
    const ownerFiber = path.find((f) => f.stateNode === owner);
    if (!ownerFiber) return null;
    options = propsOf(ownerFiber) || {};
  }
  if (path.some((f) => optedOut(f) || isHidden(f))) return null;

  const maxElements = maxElementsOf(options.maxElements);
  const ignored = new Set(
    Array.isArray(options.ignoreLabels) ? options.ignoreLabels : []
  );
  const inner = [];
  const outer = [];
  let target = null;
  const finish = (entry) => {
    if (ignored.has(labelOf(entry))) return;
    if (target) {
      if (outer.length < maxElements) outer.push(entry);
    } else if (entry.isTarget) {
      target = entry;
      outer.push(entry);
    } else {
      inner.push(entry);
      if (inner.length > maxElements) inner.shift();
    }
  };

  let run = null;
  for (const f of path) {
    if (target && outer.length >= maxElements) break;
    const props = propsOf(f);
    if (!props) continue;
    const entry = describeFiber(f, props);
    if (!entry) continue;
    if (run && sameElement(run, entry)) {
      absorb(run, entry);
    } else if (!run || entry.notable) {
      if (run) finish(run);
      run = entry;
    }
  }
  if (run) finish(run);
  if (!target) return null;

  let text;
  let accessibilityLabel;
  if (!path.some(isInput)) {
    const group = consentGroup(target);
    const textPart = options.maskAllText
      ? group.find((part) => part.props['dx-capture-text'])
      : group.find((part) => part.isTarget);
    text = textPart ? clean(textOf(textPart.fiber)) : undefined;

    const labelPart = group.find(
      (part) =>
        present(part.accessibilityLabel) &&
        (!options.maskAllText || part.props['dx-capture-text'])
    );
    if (labelPart) accessibilityLabel = clean(labelPart.accessibilityLabel);
  }

  const selector = [];
  for (let i = outer.length - 1; i >= 0; i--) {
    selector.push(selectorPart(outer[i]));
  }
  const room = maxElements - outer.length;
  for (let i = inner.length - 1; i >= 0 && i >= inner.length - room; i--) {
    selector.push(selectorPart(inner[i]));
  }
  return compact({
    label: clean(labelOf(target)) || clean(target.name) || 'Unknown',
    text,
    testID: clean(target.testID),
    accessibilityLabel,
    role: clean(target.role),
    nativeID: clean(target.nativeID),
    selector: selector.join(' > '),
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
  return nativeEvent && typeof nativeEvent.pageX === 'number'
    ? nativeEvent
    : null;
}

function hasOtherTouch(nativeEvent, identifier) {
  for (const list of [nativeEvent.touches, nativeEvent.changedTouches]) {
    if (!list || typeof list.length !== 'number') continue;
    for (let i = 0; i < list.length && i < MAX_TOUCHES; i++) {
      const touch = list[i];
      if (touch && touch.identifier !== identifier) return true;
    }
  }
  return false;
}

export function DashXNoCapture(props) {
  return createElement(View, {
    ...props,
    'collapsable': false,
    'dx-no-capture': true,
  });
}

export function createTouchCapture({ isEnabled, currentScreen, track }) {
  class DashXTouchCapture extends Component {
    gesture = null;

    onTouchStart = (event) => {
      try {
        const nativeEvent = event && event.nativeEvent;
        const touch = touchOf(nativeEvent);
        if (!touch) return;
        const multi = hasOtherTouch(nativeEvent, touch.identifier);
        if (multi && this.gesture) {
          this.gesture.rejected = true;
          return;
        }
        this.gesture = {
          pageX: touch.pageX,
          pageY: touch.pageY,
          identifier: touch.identifier,
          rejected: multi,
        };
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
          !touch ||
          hasOtherTouch(nativeEvent, gesture.identifier) ||
          !isTap(gesture, touch)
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
        if (hasOtherTouch(nativeEvent, gesture.identifier)) {
          gesture.rejected = true;
        }
        this.gesture = null;
        // Native move events can be coalesced, so the end point is checked too.
        if (gesture.rejected || !isTap(gesture, touch)) return;
        if (!isEnabled()) return;

        const description = describeTouch(fiberFromEvent(event), {}, this);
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
      const rootStyle = style ? [ROOT_STYLE, style] : ROOT_STYLE;
      if (Platform.OS === 'web') {
        return createElement(View, { style: rootStyle }, children);
      }
      return createElement(
        View,
        {
          style: rootStyle,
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
