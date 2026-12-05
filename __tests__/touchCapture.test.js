const mockNativeModule = {
  configure: jest.fn(),
  track: jest.fn(),
  screen: jest.fn(),
};

const mockState = { nativeModule: mockNativeModule };

jest.mock('react-native', () => ({
  View: 'View',
  NativeModules: {
    get DashXReactNative() {
      return mockState.nativeModule;
    },
  },
  NativeEventEmitter: jest.fn(),
  Platform: {
    OS: 'ios',
    select: jest.fn((obj) => obj.default || ''),
  },
  TurboModuleRegistry: { get: jest.fn(() => null) },
}));

jest.mock('../src/NativeDashXReactNative', () => ({
  __esModule: true,
  default: null,
}));

const {
  AUTOCAPTURE_EVENT,
  committedPath,
  createTouchCapture,
  describeTouch,
  fiberFromEvent,
  isTap,
  touchPayload,
} = require('../src/touchCapture');

function fiber(type, props, children = []) {
  const node = {
    type,
    elementType: type,
    memoizedProps: props,
    stateNode: null,
    alternate: null,
    child: null,
    sibling: null,
    return: null,
  };
  children.forEach((child, i) => {
    child.return = node;
    if (i === 0) node.child = child;
    else children[i - 1].sibling = child;
  });
  return node;
}

const rawText = (text) => fiber(null, text);

function mount(child) {
  const root = fiber(null, null, [child]);
  root.tag = 3;
  root.stateNode = { current: root };
  return root;
}

// Commits a new version of every fiber the way React double-buffers: each fiber's alternate is
// reused (or created) as the new current one, and the stale copies keep return pointers into the
// old tree.
function rerender(root, propsFor = (node) => node.memoizedProps) {
  const copy = (node, parent) => {
    const next = Object.assign(node.alternate || {}, node, {
      memoizedProps: propsFor(node),
      alternate: node,
      return: parent,
      child: null,
      sibling: null,
    });
    node.alternate = next;
    let previous = null;
    for (let child = node.child; child; child = child.sibling) {
      const nextChild = copy(child, next);
      if (previous) previous.sibling = nextChild;
      else next.child = nextChild;
      previous = nextChild;
    }
    return next;
  };
  const nextRoot = copy(root, null);
  root.stateNode.current = nextRoot;
  return nextRoot;
}

function App() {}
function HomeScreen() {}
function Text() {}
function View() {}
function TextInput() {}
function BookButton() {}
function Owner() {}
const Pressable = {
  $$typeof: Symbol.for('react.memo'),
  displayName: 'Pressable',
  type: { $$typeof: Symbol.for('react.forward_ref'), render: function P() {} },
};
const ThemeProvider = {
  $$typeof: Symbol.for('react.provider'),
  _context: {},
};

// App > HomeScreen > Pressable (memo + forwardRef) > View > RCTView > Text > RCTText > "Book now"
function bookButtonTree({
  pressableProps = {},
  textProps = {},
  screenProps = {},
  owner = null,
} = {}) {
  const onPress = () => {};
  const shared = { testID: 'book-btn', onPress, ...pressableProps };
  const leaf = fiber('RCTText', { children: 'Book now' }, [
    rawText('Book now'),
  ]);
  const screen = fiber(HomeScreen, screenProps, [
    fiber(Pressable, shared, [
      fiber(Pressable.type, shared, [
        fiber(View, { testID: shared.testID }, [
          fiber('RCTView', { testID: shared.testID }, [
            fiber(Text, { children: 'Book now', ...textProps }, [leaf]),
          ]),
        ]),
      ]),
    ]),
  ]);
  let top = fiber(App, {}, [screen]);
  if (owner) {
    top = fiber(Owner, {}, [top]);
    top.stateNode = owner;
  }
  return { root: mount(top), screen, leaf };
}

function pressableTree(children, props = {}) {
  const leaf = fiber(View, {});
  mount(fiber(Pressable, { onPress: () => {}, ...props }, [leaf, ...children]));
  return leaf;
}

describe('describeTouch', () => {
  it('describes the nearest touchable and the chain around it', () => {
    const { leaf } = bookButtonTree();
    expect(describeTouch(leaf)).toEqual({
      label: 'Pressable',
      text: 'Book now',
      testID: 'book-btn',
      selector: 'Pressable[testID=book-btn] > Text',
    });
  });

  it('reads accessibility props and dx-label, and records identified ancestors', () => {
    const { leaf } = bookButtonTree({
      pressableProps: {
        'dx-label': 'Book',
        'aria-label': 'Book this slot',
        'role': 'button',
        'nativeID': 'book',
      },
      screenProps: { 'dx-label': 'Home' },
    });
    expect(describeTouch(leaf)).toEqual({
      label: 'Book',
      text: 'Book now',
      testID: 'book-btn',
      accessibilityLabel: 'Book this slot',
      role: 'button',
      nativeID: 'book',
      selector: 'Home > Book[testID=book-btn] > Text',
    });
  });

  it('credits a component that forwards its press handler to the one it renders', () => {
    const onPress = () => {};
    const leaf = fiber(Text, {}, [rawText('Go')]);
    mount(
      fiber(BookButton, { onPress }, [
        fiber(Pressable, { onPress, testID: 'go' }, [leaf]),
      ])
    );
    expect(describeTouch(leaf)).toMatchObject({
      label: 'BookButton',
      testID: 'go',
      text: 'Go',
      selector: 'BookButton[testID=go] > Text',
    });
  });

  it('names a memo-wrapped element by its display name', () => {
    const props = { children: 'Hi' };
    const leaf = fiber(Pressable.type, props, [rawText('Hi')]);
    mount(
      fiber(BookButton, { onPress: () => {} }, [
        fiber(Pressable, props, [leaf]),
      ])
    );
    expect(describeTouch(leaf).selector).toBe('BookButton > Pressable');
  });

  it('treats an interactive role as a touch target', () => {
    const leaf = fiber(View, { accessibilityRole: 'switch' }, [
      rawText('Notifications'),
    ]);
    mount(fiber(App, {}, [leaf]));
    expect(describeTouch(leaf)).toMatchObject({
      label: 'View',
      role: 'switch',
      text: 'Notifications',
    });
  });

  it('folds a role forwarded to the rendered view into the touchable', () => {
    const leaf = fiber(Text, {}, [rawText('Save')]);
    mount(
      fiber(Pressable, { onPress: () => {}, accessibilityRole: 'button' }, [
        fiber(View, { accessibilityRole: 'button' }, [leaf]),
      ])
    );
    expect(describeTouch(leaf)).toMatchObject({
      label: 'Pressable',
      role: 'button',
      selector: 'Pressable > Text',
    });
  });

  it('sends nothing for a tap on nothing touchable', () => {
    const leaf = fiber(Text, {}, [rawText('Just text')]);
    mount(fiber(View, { testID: 'container' }, [leaf]));
    expect(describeTouch(leaf)).toBeNull();
  });

  it('sends nothing inside a dx-no-capture ancestor, however far up', () => {
    const { root, leaf } = bookButtonTree({
      screenProps: { 'dx-label': 'Home' },
    });
    expect(describeTouch(leaf, { maxElements: 1 })).not.toBeNull();
    root.child.memoizedProps = { 'dx-no-capture': true };
    expect(describeTouch(leaf, { maxElements: 1 })).toBeNull();
  });

  it('leaves ignored labels out of the chain', () => {
    const { leaf } = bookButtonTree({ screenProps: { 'dx-label': 'Home' } });
    expect(describeTouch(leaf, { ignoreLabels: ['Text', 'Home'] })).toEqual(
      expect.objectContaining({
        label: 'Pressable',
        selector: 'Pressable[testID=book-btn]',
      })
    );
  });

  describe('maxElements', () => {
    function deepTree(levels) {
      const inner = fiber(Pressable, { onPress: () => {} }, []);
      let top = inner;
      for (let i = 0; i < levels; i++) {
        top = fiber(View, { testID: `level-${i}` }, [top]);
      }
      mount(top);
      return inner;
    }

    it('caps the selector, keeping the innermost elements', () => {
      const inner = deepTree(30);
      const description = describeTouch(inner);
      expect(description.selector.split(' > ')).toHaveLength(20);
      expect(
        description.selector.endsWith('View[testID=level-0] > Pressable')
      ).toBe(true);
      expect(describeTouch(inner, { maxElements: 2 }).selector).toBe(
        'View[testID=level-0] > Pressable'
      );
    });

    it('finds the touch target beyond the cap', () => {
      const leaf = fiber(Text, {}, []);
      mount(
        fiber(Pressable, { onPress: () => {}, testID: 'pay' }, [
          fiber(View, { testID: 'row' }, [leaf]),
        ])
      );
      expect(describeTouch(leaf, { maxElements: 1 })).toMatchObject({
        label: 'Pressable',
        testID: 'pay',
        selector: 'Text',
      });
    });

    it('holds an unbounded cap to a finite limit', () => {
      const inner = deepTree(150);
      expect(
        describeTouch(inner, { maxElements: Infinity }).selector.split(' > ')
      ).toHaveLength(100);
    });

    it('lets nothing beyond the cap change the recorded elements', () => {
      const leaf = fiber(Text, {}, []);
      mount(
        fiber(BookButton, { testID: 'card' }, [
          fiber(View, { testID: 'row' }, [
            fiber(Pressable, { onPress: () => {}, testID: 'card' }, [leaf]),
          ]),
        ])
      );
      expect(describeTouch(leaf, { maxElements: 2 })).toMatchObject({
        label: 'Pressable',
        selector: 'Pressable[testID=card] > Text',
      });
    });
  });

  describe('committed fibers', () => {
    it('reads the committed props when the event holds the stale fiber', () => {
      const { root, screen, leaf } = bookButtonTree();
      rerender(root, (node) =>
        node === screen ? { 'dx-no-capture': true } : node.memoizedProps
      );
      expect(describeTouch(leaf)).toBeNull();
    });

    it('captures once a committed render removes dx-no-capture', () => {
      const { root, screen, leaf } = bookButtonTree({
        screenProps: { 'dx-no-capture': true },
      });
      expect(describeTouch(leaf)).toBeNull();
      rerender(root, (node) => (node === screen ? {} : node.memoizedProps));
      expect(describeTouch(leaf)).toMatchObject({ label: 'Pressable' });
      expect(describeTouch(leaf.alternate)).toMatchObject({
        label: 'Pressable',
      });
    });

    it('reads text from the committed tree', () => {
      const { root, leaf } = bookButtonTree();
      rerender(root, (node) =>
        node.memoizedProps === 'Book now' ? 'Booked' : node.memoizedProps
      );
      expect(describeTouch(leaf).text).toBe('Booked');
    });

    it('resolves through alternates after several commits', () => {
      const { root, screen, leaf } = bookButtonTree();
      const second = rerender(root);
      const staleLeaf = leaf.alternate;
      rerender(second, (node) =>
        node.alternate === screen
          ? { 'dx-no-capture': true }
          : node.memoizedProps
      );
      expect(committedPath(staleLeaf)[0]).toBe(leaf);
      expect(describeTouch(staleLeaf)).toBeNull();
      expect(describeTouch(leaf)).toBeNull();
    });

    it('drops a fiber that is no longer in the committed tree', () => {
      const { root, leaf } = bookButtonTree();
      const next = rerender(root);
      next.child.child.child = null;
      expect(committedPath(leaf)).toBeNull();
      expect(describeTouch(leaf)).toBeNull();
    });

    it('drops a fiber whose ancestry does not reach a committed root', () => {
      const leaf = fiber(Pressable, { onPress: () => {} });
      fiber(App, {}, [leaf]);
      expect(describeTouch(leaf)).toBeNull();

      const { root, leaf: other } = bookButtonTree();
      root.stateNode.current = fiber(null, null);
      expect(describeTouch(other)).toBeNull();
    });

    it('drops the event when the walk hits the step limit', () => {
      const cyclic = fiber(Pressable, { onPress: () => {} });
      cyclic.return = cyclic;
      expect(describeTouch(cyclic)).toBeNull();

      let top = fiber(Pressable, { onPress: () => {} });
      const inner = top;
      for (let i = 0; i < 1000; i++) top = fiber(View, {}, [top]);
      mount(top);
      expect(describeTouch(inner)).toBeNull();
    });

    it('requires the owner in the committed ancestry', () => {
      const owner = {};
      const { leaf } = bookButtonTree({ owner });
      expect(describeTouch(leaf, {}, owner)).not.toBeNull();
      expect(describeTouch(leaf, {}, {})).toBeNull();
    });
  });

  describe('text', () => {
    it('reads only rendered text, never props.children', () => {
      const leaf = fiber(View, {});
      mount(
        fiber(Pressable, { onPress: () => {}, children: 'Secret' }, [
          leaf,
          fiber(Text, { 'dx-no-capture': true, 'children': 'Secret' }, [
            rawText('Secret'),
          ]),
        ])
      );
      expect(describeTouch(leaf).text).toBeUndefined();
    });

    it('skips text inside a dx-no-capture descendant', () => {
      const leaf = pressableTree([
        fiber(Text, { 'dx-no-capture': true }, [rawText('$1,024.00')]),
        fiber(Text, {}, [rawText('Pay')]),
      ]);
      expect(describeTouch(leaf).text).toBe('Pay');
    });

    it('stops at 255 collected characters without reading the rest', () => {
      const huge = 'a'.repeat(1000000);
      const leaf = pressableTree([
        fiber(Text, {}, [rawText(huge)]),
        fiber(Text, {}, [rawText('tail')]),
      ]);
      expect(describeTouch(leaf).text).toBe('a'.repeat(255));
    });

    it('reads a bounded number of nodes', () => {
      const words = Array.from({ length: 200 }, () => rawText('w'));
      const leaf = pressableTree([fiber(Text, {}, words)]);
      const count = describeTouch(leaf).text.split(' ').length;
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThan(50);
    });

    it('drops card numbers and dashed SSNs, nothing broader', () => {
      const tap = (text) =>
        describeTouch(pressableTree([fiber(Text, {}, [rawText(text)])])).text;
      expect(tap('4111 1111 1111 1111')).toBeUndefined();
      expect(tap('4111-1111-1111-1111')).toBeUndefined();
      expect(tap('4111111111111')).toBeUndefined();
      expect(tap('SSN 123-45-6789')).toBeUndefined();
      expect(tap('Order 123456789')).toBe('Order 123456789');
      expect(tap('Call 555-123-4567')).toBe('Call 555-123-4567');
    });

    it('collapses whitespace and truncates', () => {
      const tap = (text) =>
        describeTouch(pressableTree([fiber(Text, {}, [rawText(text)])])).text;
      expect(tap('  Book \n now ')).toBe('Book now');
      expect(tap('x'.repeat(300))).toHaveLength(255);
    });
  });

  describe('maskAllText', () => {
    it('drops text and accessibility labels', () => {
      const { leaf } = bookButtonTree({
        pressableProps: { accessibilityLabel: 'Book' },
      });
      const description = describeTouch(leaf, { maskAllText: true });
      expect(description.text).toBeUndefined();
      expect(description.accessibilityLabel).toBeUndefined();
      expect(description).toMatchObject({
        label: 'Pressable',
        testID: 'book-btn',
      });
    });

    it('keeps text for an element with dx-capture-text', () => {
      const { leaf } = bookButtonTree({
        pressableProps: {
          'dx-capture-text': true,
          'accessibilityLabel': 'Book',
        },
      });
      expect(describeTouch(leaf, { maskAllText: true })).toMatchObject({
        text: 'Book now',
        accessibilityLabel: 'Book',
      });
    });

    it('does not extend consent to a label on a merged component', () => {
      const onPress = () => {};
      const leaf = fiber(View, {});
      mount(
        fiber(BookButton, { onPress, accessibilityLabel: 'Account 4471' }, [
          fiber(Pressable, { onPress, 'dx-capture-text': true }, [
            leaf,
            fiber(Text, {}, [rawText('Open')]),
          ]),
        ])
      );
      const masked = describeTouch(leaf, { maskAllText: true });
      expect(masked).toMatchObject({ label: 'BookButton', text: 'Open' });
      expect(masked.accessibilityLabel).toBeUndefined();
      expect(describeTouch(leaf).accessibilityLabel).toBe('Account 4471');
    });

    it('reads text only under the component that consents', () => {
      const onPress = () => {};
      const leaf = fiber(View, {});
      mount(
        fiber(BookButton, { onPress, 'dx-capture-text': true }, [
          fiber(Pressable, { onPress, accessibilityLabel: 'Inner' }, [
            leaf,
            fiber(Text, {}, [rawText('Open')]),
          ]),
          fiber(Text, {}, [rawText('Badge')]),
        ])
      );
      const masked = describeTouch(leaf, { maskAllText: true });
      expect(masked.text).toBe('Open Badge');
      expect(masked.accessibilityLabel).toBeUndefined();
      expect(describeTouch(leaf).text).toBe('Open');
    });
  });

  describe('inputs', () => {
    it('sends no text or accessibility label for a tap inside an input', () => {
      const leaf = fiber('RCTSinglelineTextInputView', {}, [
        rawText('4111 2222 3333'),
      ]);
      mount(
        fiber(Pressable, { onPress: () => {}, accessibilityLabel: 'Search' }, [
          fiber(TextInput, { value: 'hello', onChangeText: () => {} }, [leaf]),
          fiber(Text, {}, [rawText('Search')]),
        ])
      );
      const description = describeTouch(leaf);
      expect(description.label).toBe('Pressable');
      expect(description.text).toBeUndefined();
      expect(description.accessibilityLabel).toBeUndefined();
    });

    it('prunes inputs from the text it reads', () => {
      const leaf = pressableTree([
        fiber(Text, {}, [rawText('Name:')]),
        fiber(TextInput, { defaultValue: 'x' }, [rawText('typed')]),
        fiber(View, { editable: false }, [rawText('locked')]),
        fiber(View, { secureTextEntry: true }, [rawText('hunter2')]),
        fiber('AndroidTextInput', {}, [rawText('native')]),
        fiber('input', {}, [rawText('web')]),
      ]);
      expect(describeTouch(leaf).text).toBe('Name:');
    });

    it('does not mistake a context provider for an input', () => {
      const leaf = pressableTree([
        fiber(ThemeProvider, { value: { dark: true } }, [
          fiber(Text, {}, [rawText('Go')]),
        ]),
      ]);
      expect(describeTouch(leaf).text).toBe('Go');
    });
  });
});

describe('fiberFromEvent', () => {
  it('prefers _targetInst, then the Fabric handle, then a react-dom fiber key', () => {
    const f = {};
    expect(fiberFromEvent({ _targetInst: f, target: 12 })).toBe(f);
    expect(fiberFromEvent({ target: { __internalInstanceHandle: f } })).toBe(f);
    expect(fiberFromEvent({ target: { __reactFiber$abc123: f } })).toBe(f);
    expect(fiberFromEvent({ target: 12 })).toBeNull();
  });
});

describe('isTap', () => {
  it('allows up to 10 points of movement', () => {
    const start = { pageX: 100, pageY: 100 };
    expect(isTap(start, { pageX: 106, pageY: 108 })).toBe(true);
    expect(isTap(start, { pageX: 107, pageY: 108 })).toBe(false);
    expect(isTap(start, { pageX: 100, pageY: 89 })).toBe(false);
  });
});

describe('touchPayload', () => {
  it('is flat strings with the screen name and rounded page coordinates', () => {
    expect(
      touchPayload(
        { label: 'Pressable', selector: 'Pressable' },
        { pageX: 120.4, pageY: 80.6 },
        'Home'
      )
    ).toEqual({
      eventType: 'touch',
      label: 'Pressable',
      selector: 'Pressable',
      screen: 'Home',
      x: '120',
      y: '81',
    });
  });

  it('omits the screen before any screen view', () => {
    expect(
      touchPayload({ label: 'A', selector: 'A' }, { pageX: 0, pageY: 0 }, null)
    ).not.toHaveProperty('screen');
  });
});

function touchEvent(leaf, { x = 50, y = 60, id = 0, touches = 1 } = {}) {
  return {
    _targetInst: leaf,
    nativeEvent: {
      pageX: x,
      pageY: y,
      identifier: id,
      touches: Array.from({ length: touches }),
    },
  };
}

describe('createTouchCapture', () => {
  const track = jest.fn();
  let enabled;
  const TouchCapture = createTouchCapture({
    isEnabled: () => enabled,
    currentScreen: () => 'Home',
    track,
  });

  function mountCapture(props = {}, treeOptions = {}) {
    const instance = new TouchCapture(props);
    const { leaf } = bookButtonTree({ owner: instance, ...treeOptions });
    return { view: instance.render().props, leaf };
  }

  beforeEach(() => {
    enabled = true;
    track.mockReset();
  });

  it('renders a full-size view with the given style and children', () => {
    const child = { type: 'Child' };
    const element = new TouchCapture({
      style: { backgroundColor: 'red' },
      children: child,
    }).render();
    expect(element.type).toBe('View');
    expect(element.props.style).toEqual([
      { flex: 1 },
      { backgroundColor: 'red' },
    ]);
    expect(element.props.children).toBe(child);
    expect(new TouchCapture({}).render().props.style).toEqual({ flex: 1 });
  });

  it('tracks a tap', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf, { x: 50, y: 60 }));
    view.onTouchMoveCapture(touchEvent(leaf, { x: 52, y: 62 }));
    view.onTouchEndCapture(touchEvent(leaf, { x: 53, y: 64, touches: 0 }));
    expect(track).toHaveBeenCalledWith(AUTOCAPTURE_EVENT, {
      eventType: 'touch',
      label: 'Pressable',
      text: 'Book now',
      testID: 'book-btn',
      selector: 'Pressable[testID=book-btn] > Text',
      screen: 'Home',
      x: '53',
      y: '64',
    });
  });

  it('sends nothing for a tree outside this instance', () => {
    const instance = new TouchCapture({});
    const view = instance.render().props;
    const { leaf } = bookButtonTree({ owner: new TouchCapture({}) });
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
    expect(track).not.toHaveBeenCalled();
  });

  it('passes options through', () => {
    const { view, leaf } = mountCapture({
      maskAllText: true,
      ignoreLabels: ['Text'],
    });
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
    const data = track.mock.calls[0][1];
    expect(data.text).toBeUndefined();
    expect(data.selector).toBe('Pressable[testID=book-btn]');
  });

  it('ignores a drag', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf, { x: 50, y: 60 }));
    view.onTouchEndCapture(touchEvent(leaf, { x: 50, y: 75 }));
    expect(track).not.toHaveBeenCalled();
  });

  it('ignores a drag that ends back where it started', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf, { x: 50, y: 60 }));
    view.onTouchMoveCapture(touchEvent(leaf, { x: 50, y: 90 }));
    view.onTouchMoveCapture(touchEvent(leaf, { x: 50, y: 61 }));
    view.onTouchEndCapture(touchEvent(leaf, { x: 50, y: 60 }));
    expect(track).not.toHaveBeenCalled();
  });

  it('ignores a multi-touch gesture until every finger is up', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf, { id: 0 }));
    view.onTouchStartCapture(touchEvent(leaf, { id: 1, touches: 2 }));
    view.onTouchEndCapture(touchEvent(leaf, { id: 1 }));
    view.onTouchEndCapture(touchEvent(leaf, { id: 0 }));
    expect(track).not.toHaveBeenCalled();

    view.onTouchStartCapture(touchEvent(leaf, { id: 2 }));
    view.onTouchEndCapture(touchEvent(leaf, { id: 2 }));
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('ignores a gesture whose second finger is only seen moving or ending', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf, { id: 0 }));
    view.onTouchMoveCapture(touchEvent(leaf, { id: 0, touches: 2 }));
    view.onTouchEndCapture(touchEvent(leaf, { id: 0 }));

    view.onTouchStartCapture(touchEvent(leaf, { id: 0 }));
    view.onTouchEndCapture(touchEvent(leaf, { id: 0, touches: 2 }));
    expect(track).not.toHaveBeenCalled();
  });

  it('starts over after a cancelled touch', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchCancelCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
    expect(track).not.toHaveBeenCalled();
  });

  it('reads the touch from changedTouches when the event has no pageX', () => {
    const { view, leaf } = mountCapture();
    const webEvent = (x) => ({
      target: { __reactFiber$xyz: leaf },
      nativeEvent: {
        touches: [{}],
        changedTouches: [{ pageX: x, pageY: 10, identifier: 7 }],
      },
    });
    view.onTouchStartCapture(webEvent(10));
    view.onTouchEndCapture(webEvent(12));
    expect(track).toHaveBeenCalledWith(
      AUTOCAPTURE_EVENT,
      expect.objectContaining({ label: 'Pressable', x: '12' })
    );
  });

  it('sends nothing until enabled', () => {
    enabled = false;
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
    expect(track).not.toHaveBeenCalled();
  });

  it('swallows errors from tracking and from malformed events', () => {
    track.mockImplementation(() => {
      throw new Error('boom');
    });
    const { view, leaf } = mountCapture();
    expect(() => {
      view.onTouchStartCapture(touchEvent(leaf));
      view.onTouchEndCapture(touchEvent(leaf));
      view.onTouchStartCapture(undefined);
      view.onTouchMoveCapture(undefined);
      view.onTouchEndCapture({ nativeEvent: null });
      view.onTouchStartCapture({
        nativeEvent: {
          get pageX() {
            throw new Error('bad event');
          },
        },
      });
    }).not.toThrow();
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('swallows errors from a hostile fiber', () => {
    const leaf = {
      get memoizedProps() {
        throw new Error('bad fiber');
      },
      get return() {
        throw new Error('bad fiber');
      },
    };
    const { view } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf));
    expect(() => view.onTouchEndCapture(touchEvent(leaf))).not.toThrow();
    expect(track).not.toHaveBeenCalled();
  });
});

describe('DashXTouchCapture from the package', () => {
  function load() {
    let pkg;
    jest.isolateModules(() => {
      pkg = require('../index');
    });
    return pkg;
  }

  function tap(DashXTouchCapture) {
    const instance = new DashXTouchCapture({});
    const { leaf } = bookButtonTree({ owner: instance });
    const view = instance.render().props;
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
  }

  const lastTrack = () =>
    mockNativeModule.track.mock.calls[
      mockNativeModule.track.mock.calls.length - 1
    ][1];

  beforeEach(() => {
    jest.clearAllMocks();
    mockNativeModule.screen.mockReset();
    mockState.nativeModule = mockNativeModule;
  });

  it('is a no-op before configure', () => {
    const { DashXTouchCapture } = load();
    tap(DashXTouchCapture);
    expect(mockNativeModule.track).not.toHaveBeenCalled();
  });

  it('tracks through the native module with the last screen once configured', () => {
    const { default: DashX, DashXTouchCapture } = load();
    DashX.configure({ publicKey: 'pk_test' });
    DashX.screen('Booking');
    tap(DashXTouchCapture);
    expect(mockNativeModule.track).toHaveBeenCalledWith(
      AUTOCAPTURE_EVENT,
      expect.objectContaining({
        eventType: 'touch',
        label: 'Pressable',
        screen: 'Booking',
      })
    );
  });

  it('forgets the screen when configured for a different destination', () => {
    const { default: DashX, DashXTouchCapture } = load();
    DashX.configure({ publicKey: 'pk_a' });
    DashX.screen('Booking');
    DashX.configure({ publicKey: 'pk_a' });
    tap(DashXTouchCapture);
    expect(lastTrack().screen).toBe('Booking');

    for (const options of [
      { publicKey: 'pk_b' },
      { publicKey: 'pk_b', targetEnvironment: 'staging' },
      { publicKey: 'pk_b', targetEnvironment: 'staging', baseURI: 'x' },
    ]) {
      DashX.screen('Booking');
      DashX.configure(options);
      tap(DashXTouchCapture);
      expect(lastTrack()).not.toHaveProperty('screen');
    }
  });

  it('keeps the previous screen when the native screen call throws', () => {
    const { default: DashX, DashXTouchCapture } = load();
    DashX.configure({ publicKey: 'pk_test' });
    DashX.screen('Home');
    mockNativeModule.screen.mockImplementation(() => {
      throw new Error('native');
    });
    expect(() => DashX.screen('Checkout')).toThrow('native');
    tap(DashXTouchCapture);
    expect(lastTrack().screen).toBe('Home');
  });

  it('is a no-op without a native module', () => {
    mockState.nativeModule = undefined;
    const { default: DashX, DashXTouchCapture } = load();
    expect(() => DashX.configure({ publicKey: 'pk_test' })).toThrow(
      "doesn't seem to be linked"
    );
    expect(() => tap(DashXTouchCapture)).not.toThrow();
  });
});
