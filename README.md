<p align="center">
    <br />
    <a href="https://dashx.com"><img src="https://raw.githubusercontent.com/dashxhq/dashx-brand-book/master/assets/logo-black-text-color-icon@2x.png" alt="DashX" height="40" /></a>
    <br />
    <br />
    <strong>Your All-in-One Product Stack</strong>
</p>

<div align="center">
  <h4>
    <a href="https://dashx.com">Website</a>
    <span> | </span>
    <a href="https://docs.dashx.com">Documentation</a>
  </h4>
</div>

<br />

# @dashx/react-native

[![npm version](https://img.shields.io/npm/v/@dashx/react-native.svg)](https://www.npmjs.com/package/@dashx/react-native)
[![license](https://img.shields.io/npm/l/@dashx/react-native.svg)](https://github.com/dashxhq/dashx-react-native/blob/main/LICENSE)
[![platforms](https://img.shields.io/badge/platforms-Android%20%7C%20iOS-brightgreen.svg)](#install)

_DashX SDK for React Native_

## Install

Requires **React Native 0.74+**, **iOS 13.0+**, **Android SDK 26+**, and **Node.js 16+**.

Supports both the **Old Architecture** (bridge) and **New Architecture** (TurboModule) from a single install.

> **Note:** This SDK uses native modules and is **not compatible with Expo Go**. Use a [development build](https://docs.expo.dev/develop/development-builds/introduction/) if you are using Expo.

```sh
npm install @dashx/react-native
```

or

```sh
yarn add @dashx/react-native
```

## Documentation

For detailed documentation, visit [React Native SDK documentation](https://docs.dashx.com/sdks/client-side/react-native-sdk).

## Automatic events

### App lifecycle

On iOS and Android, call `enableLifecycleTracking()` after `configure` to send these events:

- `Application Installed` and `Application Updated` on the first launch of a new install or build
- `Application Opened` on launch and when returning to the foreground (`from_background`)
- `Application Backgrounded` when the app leaves the foreground (`session_length`, in seconds)
- `Application Crashed` on an uncaught native exception (iOS only)

```js
DashX.configure({ publicKey: 'YOUR_PUBLIC_KEY' });
DashX.enableLifecycleTracking();
```

### Screen views with React Navigation

React Native screens are routes rather than native screens, so track them from the navigation container. `trackNavigation` sends `DashX.screen(route.name)`, recorded as `$screen` with the route name in `$screen_name`, for the first route and then whenever a different route instance gains focus. Instances are told apart by `route.key`, so opening a second instance of a screen, or going back to the first, counts as a new view; changing params does not. Route params are not sent. Call it from `onReady` so the first screen is captured; it returns a function that stops tracking.

```jsx
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import DashX from '@dashx/react-native';

export default function App() {
  const navigationRef = useNavigationContainerRef();

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => DashX.trackNavigation(navigationRef)}
    >
      {/* ... */}
    </NavigationContainer>
  );
}
```

### Taps

Wrap your app's root in `DashXTouchCapture` to send each tap on a touchable element as `$autocapture`. It listens in the capture phase and never blocks, delays or changes touch handling, and errors inside it never reach your app. Nothing is sent until `DashX.configure` has been called.

The wrapper renders a `View` with `flex: 1` around its children, so place it at the app root, outside every other component, where a full-size view changes nothing. Inside a component that does not fill the screen, the extra view can change layout, and only taps inside it are seen. Its `style` prop is merged over `{ flex: 1 }`. With expo-router, wrap the root layout's content, outside `SafeAreaProvider`:

```jsx
// app/_layout.tsx
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DashX, { DashXTouchCapture } from '@dashx/react-native';

DashX.configure({ publicKey: 'YOUR_PUBLIC_KEY' });

export default function RootLayout() {
  return (
    <DashXTouchCapture maskAllText>
      <SafeAreaProvider>
        <Stack />
      </SafeAreaProvider>
    </DashXTouchCapture>
  );
}
```

With React Navigation, wrap the providers and the `NavigationContainer` the same way:

```jsx
<DashXTouchCapture>
  <SafeAreaProvider>
    <NavigationContainer>{/* ... */}</NavigationContainer>
  </SafeAreaProvider>
</DashXTouchCapture>
```

A tap is a single finger that never moves more than 10 points from where it went down. Drags, scrolls and swipes are ignored, even one that ends where it started, and so is any gesture in which a second finger appears in any touch event. Native move events can be coalesced, so a quick out-and-back may not be seen as a drag; the distance between where the finger went down and where it lifted is always checked as well. The tapped element is the nearest component with a press handler (`onPress`, `onLongPress`, `onPressIn`, `onPressOut`) or an interactive accessibility role (`button`, `link`, `switch`, `tab`, ...). A tap on nothing touchable sends nothing. The event data is flat strings:

| Key | Value |
| --- | --- |
| `eventType` | `touch` |
| `label` | The element's `dx-label`, or its component name, e.g. `Pressable` |
| `text` | Text rendered inside the element, up to 255 characters |
| `testID`, `nativeID` | The element's props |
| `accessibilityLabel`, `role` | `accessibilityLabel` or `aria-label`, `accessibilityRole` or `role` |
| `selector` | The tapped element and the labelled or touchable components around it, outermost first, e.g. `Home > Pressable[testID=book-btn] > Text` |
| `screen` | The last screen name passed to `DashX.screen` (or sent by `trackNavigation`), cleared when `configure` is called with a different public key, environment or base URI |
| `x`, `y` | The touch's React Native `pageX` and `pageY` when the finger lifted, rounded to whole numbers |

`text` is read only from text rendered inside the element, never from its props. Nested `Text` is joined inline and separate `Text` elements are separated by a space. Text inside a hidden view (`display: 'none'`, a suspended Suspense boundary), a portal or a `Modal` is skipped, and taps inside a hidden view send nothing.

#### Privacy

Text and accessibility labels are captured by default. These are skipped automatically:

- Inputs built on React Native's `TextInput` (including components that wrap it), native views whose name contains `TextInput`, and any component with `secureTextEntry`. A tap inside one sends neither `text` nor `accessibilityLabel`, and their text is never read for a touchable around them.
- Anything inside `DashXNoCapture` or an element with `dx-no-capture`.
- Text and accessibility labels containing a card number (13 to 19 digits, optionally separated by single spaces or hyphens, e.g. `4111 1111 1111 1111`) or a US social security number written with hyphens (`123-45-6789`), wherever it appears, including directly after letters (`SSN123-45-6789`), as long as it is not part of a longer run of digits. Up to 300 visible characters are read (whitespace runs count as one) and checked before being cut to 255, so a number across the cutoff is caught. Longer text is cut to its first 255 characters, except that no text is sent when reading stops where a number could continue, or when the element has more than 200 components to read. Other numbers, such as a nine-digit number without hyphens, are not detected.

Fields that show typed or sensitive values outside a `TextInput` are not detected: OTP and code fields that render each digit in their own views, masked card displays, and custom inputs. Wrap them in `DashXNoCapture`, or turn on `maskAllText` and add `dx-capture-text` to the buttons you want text for.

```jsx
<DashXNoCapture>
  <OtpInput length={6} onComplete={verify} />
</DashXNoCapture>
```

For apps that handle health, financial or other personal data, use `maskAllText`.

Options:

- `maskAllText` (default `false`): leave out `text` and `accessibilityLabel`.
- `ignoreLabels`: labels to leave out of `selector` and never report as the tapped element, e.g. `['Pressable']`.
- `maxElements` (default `20`, at most `100`): most elements in `selector`. The touchable is always included, then the components around it, outwards; components inside it, such as the tapped `Text`, are added only while room remains. With `maxElements={1}`, a tap on a `Text` inside a `Pressable` gives the selector `Pressable`.

Props on any element inside it:

- `dx-no-capture`: send nothing for taps inside this element, and never read its text for a touchable around it.
- `dx-label="Book slot"`: the name used for this element in `label` and `selector`.
- `dx-capture-text`: with `maskAllText`, send the text rendered inside this element, and its own accessibility label. When several components make up one touchable, the label comes from the innermost one that has both `dx-capture-text` and its own label. Set it on the touchable itself, or on a component that passes it the same `onPress` or the same props. It does not reach a component that only shares a role, or one with a different `testID` or `nativeID`.

For an opt-out boundary, use `DashXNoCapture` rather than `dx-no-capture` on a plain `View`. React Native flattens a layout-only `View` out of the native hierarchy, and a tap on its own area (not on a child) then lands on the nearest native ancestor, outside the boundary. `DashXNoCapture` renders a `View` with `collapsable={false}` and `dx-no-capture`, and passes every other prop through. Setting `collapsable={false}` yourself works too.

```jsx
import { DashXNoCapture } from '@dashx/react-native';

<Pressable dx-label="Book slot" dx-capture-text onPress={book}>
  <Text>Book now</Text>
</Pressable>

<DashXNoCapture style={styles.card}>
  <CardNumberField />
</DashXNoCapture>
```

Taps are read from React Native's own touch events, so a control that handles touches natively, such as React Native's `Switch`, is not captured. Gesture-handler buttons are captured unless a native gesture cancels the touch first. React Native Web is not supported: on web, `DashXTouchCapture` renders its children in a plain `View` and captures nothing.

## Deep linking and push navigation

See the [Deep Linking & Push Navigation](https://docs.dashx.com/apps/messaging/deep-linking) guide for setup instructions, payload fields, and code examples.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup and workflow.

## License

MIT
