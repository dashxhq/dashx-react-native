const mockNativeModule = {
  configure: jest.fn(),
  track: jest.fn(),
  screen: jest.fn(),
};

const mockState = { nativeModule: mockNativeModule };

const mockTextInput = {
  $$typeof: Symbol.for('react.forward_ref'),
  displayName: 'TextInput',
  render: function InternalTextInput() {},
};

jest.mock('react-native', () => ({
  View: 'View',
  TextInput: mockTextInput,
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

const { Platform } = require('react-native');
const {
  AUTOCAPTURE_EVENT,
  DashXNoCapture,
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

const label = (text) =>
  fiber(Text, {}, [fiber('RCTText', {}, [rawText(text)])]);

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
const TextInput = mockTextInput;
function AuthProvider() {}
function PasswordField() {}
function SearchBar() {}
function Screen() {}
function Switch() {}
function Slider() {}
function BookButton() {}
function Owner() {}
const Pressable = {
  $$typeof: Symbol.for('react.memo'),
  displayName: 'Pressable',
  type: { $$typeof: Symbol.for('react.forward_ref'), render: function P() {} },
};

// App > HomeScreen > Pressable (memo + forwardRef) > View > RCTView > Text > RCTText > "Book now"
function bookButtonTree({
  pressableProps = {},
  textProps = {},
  screenProps = {},
  owner = null,
  ownerProps = {},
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
    top = fiber(Owner, ownerProps, [top]);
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

    it('always keeps the touch target, counting outward from it', () => {
      const leaf = fiber(Text, {}, []);
      mount(
        fiber(Screen, { 'dx-label': 'Checkout' }, [
          fiber(Pressable, { onPress: () => {}, testID: 'pay' }, [
            fiber(View, { testID: 'row' }, [leaf]),
          ]),
        ])
      );
      const selectorAt = (maxElements) =>
        describeTouch(leaf, { maxElements }).selector;
      expect(describeTouch(leaf, { maxElements: 1 })).toMatchObject({
        label: 'Pressable',
        testID: 'pay',
        selector: 'Pressable[testID=pay]',
      });
      expect(selectorAt(2)).toBe('Checkout > Pressable[testID=pay]');
      expect(selectorAt(3)).toBe(
        'Checkout > Pressable[testID=pay] > View[testID=row]'
      );
      expect(selectorAt(4)).toBe(
        'Checkout > Pressable[testID=pay] > View[testID=row] > Text'
      );
    });

    it('gives a Text tapped inside a Pressable the Pressable alone at maxElements 1', () => {
      const { leaf } = bookButtonTree();
      expect(describeTouch(leaf, { maxElements: 1 })).toMatchObject({
        label: 'Pressable',
        selector: 'Pressable[testID=book-btn]',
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
        selector: 'View[testID=row] > Pressable[testID=card]',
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

    it('resolves past a long sibling list above the owner, not inside it', () => {
      const crowd = (n) => Array.from({ length: n }, () => fiber(View, {}));
      const tree = (above, inside) => {
        const owner = {};
        const leaf = fiber(Pressable, { onPress: () => {} });
        const ownerFiber = fiber(Owner, {}, [...crowd(inside), leaf]);
        ownerFiber.stateNode = owner;
        mount(fiber(App, {}, [...crowd(above), ownerFiber]));
        return { owner, leaf };
      };

      const crowdedAbove = tree(20000, 0);
      expect(
        describeTouch(crowdedAbove.leaf, {}, crowdedAbove.owner)
      ).toMatchObject({ label: 'Pressable' });
      expect(describeTouch(crowdedAbove.leaf)).toBeNull();

      const crowdedInside = tree(0, 20000);
      expect(committedPath(crowdedInside.leaf, crowdedInside.owner)).toBeNull();
    });

    it('requires the owner in the committed ancestry', () => {
      const owner = {};
      const { leaf } = bookButtonTree({ owner });
      expect(describeTouch(leaf, {}, owner)).not.toBeNull();
      expect(describeTouch(leaf, {}, {})).toBeNull();
    });
  });

  describe('hidden content', () => {
    const offscreen = (props, state, children) => {
      const node = fiber(null, props, children);
      node.tag = 22;
      node.memoizedState = state;
      return node;
    };

    it('drops a tap inside a hidden branch', () => {
      const tapIn = (wrap) => {
        const leaf = fiber(Pressable, { onPress: () => {} });
        mount(wrap([leaf]));
        return describeTouch(leaf);
      };
      expect(
        tapIn((c) => offscreen({ mode: 'visible' }, null, c))
      ).not.toBeNull();
      expect(tapIn((c) => offscreen({ mode: 'hidden' }, null, c))).toBeNull();
      expect(tapIn((c) => offscreen({}, { cachePool: null }, c))).toBeNull();
      expect(
        tapIn((c) => fiber('RCTView', { style: [{ display: 'none' }] }, c))
      ).toBeNull();
    });

    it('prunes hidden, portal and modal content from text', () => {
      const portal = fiber(null, {}, [label('Toast')]);
      portal.tag = 4;
      const leaf = pressableTree([
        offscreen({ mode: 'hidden' }, {}, [label('Loading')]),
        fiber(
          'RCTView',
          { style: [{ display: 'flex' }, [{ display: 'none' }]] },
          [label('Gone')]
        ),
        fiber('RCTView', { style: { visibility: 'hidden' } }, [label('Ghost')]),
        fiber(
          'RCTView',
          { style: [{ display: 'none' }, { display: 'flex' }] },
          [label('Shown')]
        ),
        portal,
        fiber('RCTModalHostView', {}, [label('Dialog')]),
      ]);
      expect(describeTouch(leaf).text).toBe('Shown');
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

    it('sends no text when the node limit cuts the read short', () => {
      const tapAfter = (emptyViews) =>
        describeTouch(
          pressableTree([
            label('Pay'),
            ...Array.from({ length: emptyViews }, () => fiber(View, {})),
            label('4111'),
          ])
        ).text;
      expect(tapAfter(10)).toBe('Pay 4111');
      expect(tapAfter(250)).toBeUndefined();
    });

    it('drops card numbers and dashed SSNs, nothing broader', () => {
      const tap = (text) =>
        describeTouch(pressableTree([fiber(Text, {}, [rawText(text)])])).text;
      expect(tap('4111 1111 1111 1111')).toBeUndefined();
      expect(tap('4111-1111-1111-1111')).toBeUndefined();
      expect(tap('4111111111111')).toBeUndefined();
      expect(tap('SSN 123-45-6789')).toBeUndefined();
      expect(tap('SSN123-45-6789')).toBeUndefined();
      expect(tap('Card4111 1111 1111 1111')).toBeUndefined();
      expect(tap('Card4111111111111111end')).toBeUndefined();
      expect(tap('ref 12345678901234567890')).toBe('ref 12345678901234567890');
      expect(tap('id1234-56-78901')).toBe('id1234-56-78901');
      expect(tap('Ticket 123-45-67890')).toBe('Ticket 123-45-67890');
      expect(tap('Order 123456789')).toBe('Order 123456789');
      expect(tap('Call 555-123-4567')).toBe('Call 555-123-4567');
    });

    it('joins inline text without spaces and separate blocks with one', () => {
      const leaf = pressableTree([
        fiber('RCTText', {}, [
          rawText('Book '),
          rawText(3),
          rawText(' items for $'),
          fiber('RCTVirtualText', {}, [rawText('5')]),
        ]),
        label('Today'),
      ]);
      expect(describeTouch(leaf).text).toBe('Book 3 items for $5 Today');
    });

    it('does not let whitespace spend the read-ahead budget before a card number', () => {
      const fragments = Array.from({ length: 58 }, () => rawText('     '));
      const leaf = pressableTree([
        fiber('RCTText', {}, [...fragments, rawText('4111111111111111')]),
      ]);
      expect(describeTouch(leaf).text).toBeUndefined();

      const spaced = pressableTree([
        fiber('RCTText', {}, [rawText(' '.repeat(1000)), rawText('Pay')]),
      ]);
      expect(describeTouch(spaced).text).toBe('Pay');
    });

    it('keeps a long label cut mid-word at the read-ahead budget', () => {
      const text = describeTouch(
        pressableTree([label('abcdefg '.repeat(60))])
      ).text;
      expect(text).toHaveLength(255);
      expect(text.startsWith('abcdefg abcdefg')).toBe(true);
    });

    it('keeps a label cut right after a complete short number', () => {
      const tap = (tail) =>
        describeTouch(
          pressableTree([label(`${'a'.repeat(292)} Room 12${tail}`)])
        ).text;
      expect(tap(' and more words follow it here and there')).toHaveLength(255);
      expect(tap(' 3456 7890 1234')).toBeUndefined();
      expect(tap('3456 7890')).toBeUndefined();
    });

    it('sends no text when a number may continue past a cut between text nodes', () => {
      const head = `${'a'.repeat(290)} 4111 1111`;
      expect(
        describeTouch(pressableTree([label(head), label('1111 1111')])).text
      ).toBeUndefined();
      expect(
        describeTouch(
          pressableTree([
            fiber('RCTText', {}, [
              rawText(head),
              rawText('   '),
              rawText('1111 1111'),
            ]),
          ])
        ).text
      ).toBeUndefined();
    });

    it('redacts a card number that crosses the 255 character cutoff', () => {
      const tap = (text) => describeTouch(pressableTree([label(text)])).text;
      expect(tap(`${'a'.repeat(250)} 4111 1111 1111 1111`)).toBeUndefined();
      expect(
        describeTouch(
          pressableTree([
            label('a'.repeat(250)),
            fiber('RCTText', {}, [
              rawText('4111 '),
              rawText('1111 '),
              rawText('1111 1111'),
            ]),
          ])
        ).text
      ).toBeUndefined();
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

    it('checks accessibility labels for card numbers and SSNs too', () => {
      const tap = (accessibilityLabel) => {
        const leaf = fiber(View, {});
        mount(
          fiber(Pressable, { onPress: () => {}, accessibilityLabel }, [leaf])
        );
        return describeTouch(leaf).accessibilityLabel;
      };
      expect(tap('Pay with Card4111 1111 1111 1111')).toBeUndefined();
      expect(tap('SSN123-45-6789')).toBeUndefined();
      expect(tap('Pay now')).toBe('Pay now');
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

    it('takes the label from the nearest consenting part that has one', () => {
      const onPress = () => {};
      const leaf = fiber(View, {});
      mount(
        fiber(
          BookButton,
          {
            onPress,
            'accessibilityLabel': 'Book a slot',
            'dx-capture-text': true,
          },
          [fiber(Pressable, { onPress, accessibilityLabel: 'Inner' }, [leaf])]
        )
      );
      expect(
        describeTouch(leaf, { maskAllText: true }).accessibilityLabel
      ).toBe('Book a slot');
      expect(describeTouch(leaf).accessibilityLabel).toBe('Inner');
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
            label('Open'),
          ]),
          label('Badge'),
        ])
      );
      const masked = describeTouch(leaf, { maskAllText: true });
      expect(masked.text).toBe('Open Badge');
      expect(masked.accessibilityLabel).toBeUndefined();
      expect(describeTouch(leaf).text).toBe('Open');
    });

    it('does not take consent or labels from a component merged only by role', () => {
      const leaf = fiber(Text, {}, []);
      mount(
        fiber(
          BookButton,
          {
            'accessibilityRole': 'button',
            'accessibilityLabel': 'Section 4471',
            'dx-capture-text': true,
          },
          [
            fiber(View, { accessibilityRole: 'button' }, [leaf]),
            label('Balance 1,024'),
          ]
        )
      );
      const description = describeTouch(leaf);
      expect(description.label).toBe('BookButton');
      expect(description.accessibilityLabel).toBeUndefined();
      expect(describeTouch(leaf, { maskAllText: true }).text).toBeUndefined();
    });

    it('does not take consent from a merged component with a different testID', () => {
      const onPress = () => {};
      const leaf = fiber(View, {});
      mount(
        fiber(BookButton, { onPress, 'testID': 'a', 'dx-capture-text': true }, [
          fiber(Pressable, { onPress, testID: 'b' }, [leaf, label('Open')]),
        ])
      );
      expect(describeTouch(leaf, { maskAllText: true }).text).toBeUndefined();
      expect(describeTouch(leaf).text).toBe('Open');
    });
  });

  describe('inputs', () => {
    function tapInside(wrap, leafType = 'RCTView') {
      const leaf = fiber(leafType, {});
      mount(
        fiber(Pressable, { onPress: () => {}, accessibilityLabel: 'Search' }, [
          wrap([leaf]),
          label('Search'),
        ])
      );
      return describeTouch(leaf);
    }

    it('sends no text or label for a tap inside a TextInput, however it is found', () => {
      const cases = [
        [(c) => fiber(TextInput, {}, [fiber(TextInput.render, {}, c)])],
        [(c) => fiber(TextInput.render, {}, c)],
        [
          (c) =>
            fiber(
              { $$typeof: Symbol.for('react.memo'), type: TextInput },
              {},
              c
            ),
        ],
        [
          (c) =>
            fiber(
              {
                $$typeof: Symbol.for('react.forward_ref'),
                render: function SearchField() {},
              },
              {},
              [fiber(TextInput, {}, c)]
            ),
        ],
        [(c) => c[0], 'RCTSinglelineTextInputView'],
        [(c) => c[0], 'RCTMultilineTextInputView'],
        [(c) => c[0], 'AndroidTextInput'],
        [(c) => c[0], 'AcmeTextInput'],
        [(c) => fiber(PasswordField, { secureTextEntry: true }, c)],
      ];
      for (const [wrap, leafType] of cases) {
        const description = tapInside(wrap, leafType);
        expect(description.label).toBe('Pressable');
        expect(description.text).toBeUndefined();
        expect(description.accessibilityLabel).toBeUndefined();
      }
    });

    it('sends no text or label when a TextInput sits above the touchable', () => {
      const leaf = fiber(View, {});
      mount(
        fiber(TextInput, {}, [
          fiber(Pressable, { onPress: () => {}, accessibilityLabel: 'Go' }, [
            leaf,
            label('Go'),
          ]),
        ])
      );
      const description = describeTouch(leaf);
      expect(description.text).toBeUndefined();
      expect(description.accessibilityLabel).toBeUndefined();
    });

    it('keeps text and label for a button beside a TextInput in a search bar', () => {
      const leaf = fiber(View, {});
      mount(
        fiber(SearchBar, { value: 'shoes', onChangeText: () => {} }, [
          fiber(TextInput, { value: 'shoes', onChangeText: () => {} }, [
            fiber(TextInput.render, {}, [
              fiber('RCTSinglelineTextInputView', {}),
            ]),
          ]),
          fiber(
            Pressable,
            { onPress: () => {}, accessibilityLabel: 'Clear search' },
            [leaf, label('Clear')]
          ),
        ])
      );
      expect(describeTouch(leaf)).toMatchObject({
        label: 'Pressable',
        text: 'Clear',
        accessibilityLabel: 'Clear search',
      });
    });

    it('does not treat a value prop on a wrapper as an input', () => {
      const leaf = fiber(View, {});
      mount(
        fiber(
          AuthProvider,
          {
            value: { user: 'u1' },
            defaultValue: null,
            editable: true,
            onChangeText: () => {},
          },
          [
            fiber(Pressable, { onPress: () => {}, accessibilityLabel: 'Go' }, [
              leaf,
              label('Continue'),
            ]),
          ]
        )
      );
      expect(describeTouch(leaf)).toMatchObject({
        text: 'Continue',
        accessibilityLabel: 'Go',
      });
    });

    it('keeps the label of a Switch or Slider', () => {
      const tap = (type, props) => {
        const leaf = fiber('RCTView', {});
        mount(fiber(type, props, [leaf]));
        return describeTouch(leaf);
      };
      expect(
        tap(Switch, {
          value: true,
          onValueChange: () => {},
          accessibilityRole: 'switch',
          accessibilityLabel: 'Notifications',
        })
      ).toMatchObject({ label: 'Switch', accessibilityLabel: 'Notifications' });
      expect(
        tap(Slider, {
          value: 0.5,
          defaultValue: 0,
          accessibilityRole: 'adjustable',
          accessibilityLabel: 'Volume',
        })
      ).toMatchObject({ label: 'Slider', accessibilityLabel: 'Volume' });
    });

    it('prunes nested text inputs from the text it reads', () => {
      const leaf = pressableTree([
        label('Name:'),
        fiber(TextInput, {}, [
          fiber(TextInput.render, {}, [
            fiber('RCTSinglelineTextInputView', {}, [rawText('typed')]),
          ]),
        ]),
        fiber('RCTMultilineTextInputView', {}, [rawText('notes')]),
        fiber('AndroidTextInput', {}, [rawText('native')]),
        fiber('AcmeTextInput', {}, [rawText('custom')]),
        fiber(PasswordField, { secureTextEntry: true }, [label('hunter2')]),
        fiber(View, { editable: false, value: 'x' }, [label('Kept')]),
      ]);
      expect(describeTouch(leaf).text).toBe('Name: Kept');
    });
  });
});

describe('fiberFromEvent', () => {
  it('prefers _targetInst, then the Fabric instance handle', () => {
    const f = {};
    expect(fiberFromEvent({ _targetInst: f, target: 12 })).toBe(f);
    expect(fiberFromEvent({ target: { __internalInstanceHandle: f } })).toBe(f);
    expect(fiberFromEvent({ target: 12 })).toBeNull();
  });
});

describe('DashXNoCapture', () => {
  it('renders an unflattenable opted-out View with the given props', () => {
    const child = { type: 'Child' };
    const element = DashXNoCapture({
      style: { padding: 4 },
      collapsable: true,
      testID: 'card',
      children: child,
    });
    expect(element.type).toBe('View');
    expect(element.props).toEqual({
      'style': { padding: 4 },
      'testID': 'card',
      'children': child,
      'collapsable': false,
      'dx-no-capture': true,
    });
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

function touchEvent(
  leaf,
  {
    x = 50,
    y = 60,
    id = 0,
    others = [],
    changedOthers = [],
    lifted = false,
  } = {}
) {
  const touch = { identifier: id, pageX: x, pageY: y };
  return {
    _targetInst: leaf,
    nativeEvent: {
      ...touch,
      touches: [
        ...(lifted ? [] : [touch]),
        ...others.map((identifier) => ({ identifier })),
      ],
      changedTouches: [
        touch,
        ...changedOthers.map((identifier) => ({ identifier })),
      ],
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
    view.onTouchEndCapture(touchEvent(leaf, { x: 53, y: 64, lifted: true }));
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
    const options = { maskAllText: true, ignoreLabels: ['Text'] };
    const { view, leaf } = mountCapture(options, { ownerProps: options });
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
    const data = track.mock.calls[0][1];
    expect(data.text).toBeUndefined();
    expect(data.selector).toBe('Pressable[testID=book-btn]');
  });

  it('reads options from the committed props, not the instance', () => {
    const { view, leaf } = mountCapture(
      { maskAllText: false, maxElements: 5 },
      { ownerProps: { maskAllText: true, maxElements: 1 } }
    );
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

  it('ignores a multi-touch gesture, whichever finger lifts first', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf, { id: 0 }));
    view.onTouchStartCapture(touchEvent(leaf, { id: 1, others: [0] }));
    view.onTouchEndCapture(
      touchEvent(leaf, { id: 1, others: [0], lifted: true })
    );
    view.onTouchEndCapture(touchEvent(leaf, { id: 0, lifted: true }));

    view.onTouchStartCapture(touchEvent(leaf, { id: 0 }));
    view.onTouchStartCapture(touchEvent(leaf, { id: 1, others: [0] }));
    view.onTouchEndCapture(
      touchEvent(leaf, { id: 0, others: [1], lifted: true })
    );
    view.onTouchEndCapture(touchEvent(leaf, { id: 1, lifted: true }));
    expect(track).not.toHaveBeenCalled();

    view.onTouchStartCapture(touchEvent(leaf, { id: 2 }));
    view.onTouchEndCapture(touchEvent(leaf, { id: 2, lifted: true }));
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('ignores a gesture whose other finger shows up in any touch list', () => {
    const { view, leaf } = mountCapture();
    const gestures = [
      [{ others: [7] }, {}, {}],
      [{ changedOthers: [7] }, {}, {}],
      [{}, { others: [7] }, {}],
      [{}, { changedOthers: [7] }, {}],
      [{}, {}, { others: [7] }],
      [{}, {}, { changedOthers: [7] }],
    ];
    for (const [start, move, end] of gestures) {
      view.onTouchStartCapture(touchEvent(leaf, start));
      view.onTouchMoveCapture(touchEvent(leaf, move));
      view.onTouchEndCapture(touchEvent(leaf, { lifted: true, ...end }));
    }
    expect(track).not.toHaveBeenCalled();
  });

  it('starts over after a cancelled touch', () => {
    const { view, leaf } = mountCapture();
    view.onTouchStartCapture(touchEvent(leaf));
    view.onTouchCancelCapture(touchEvent(leaf));
    view.onTouchEndCapture(touchEvent(leaf));
    expect(track).not.toHaveBeenCalled();
  });

  it('finds the fiber through the Fabric instance handle', () => {
    const { view, leaf } = mountCapture();
    const fabricEvent = () => {
      const event = touchEvent(leaf);
      delete event._targetInst;
      event.target = { __internalInstanceHandle: leaf };
      return event;
    };
    view.onTouchStartCapture(fabricEvent());
    view.onTouchEndCapture(fabricEvent());
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('renders a plain view without capture on web', () => {
    Platform.OS = 'web';
    try {
      const child = { type: 'Child' };
      const element = new TouchCapture({ children: child }).render();
      expect(element.type).toBe('View');
      expect(element.props.children).toBe(child);
      expect(element.props.style).toEqual({ flex: 1 });
      expect(element.props.onTouchStartCapture).toBeUndefined();
      expect(element.props.onTouchEndCapture).toBeUndefined();
    } finally {
      Platform.OS = 'ios';
    }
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
