/**
 * Adds `className?: string` to React Native's prop types, so `<View className="...">` passes `tsc`
 * and the editor.
 *
 * scripts/append-classname-types.mjs appends this file to dist/index.d.ts and dist/index.web.d.ts
 * after the build (an import gets dropped by the d.ts rollup). Importing anything from
 * '@kbach/react-native' brings it in.
 *
 * Each interface below is an empty `export interface XProps extends Readonly<...> {}` in React
 * Native's types, so adding a member is safe. `ImageProps`, `TouchableOpacityProps` and
 * `ModalProps` are type aliases, which can't be merged ("Duplicate identifier"). They don't need
 * it: Image, TouchableOpacity, TouchableHighlight, Modal and SafeAreaView already accept
 * `className` through `ViewProps` or `TouchableWithoutFeedbackProps`.
 */
export {};

declare module 'react-native' {
  interface ViewProps {
    className?: string;
  }
  interface TextProps {
    className?: string;
  }
  interface ScrollViewProps {
    className?: string;
  }
  interface PressableProps {
    className?: string;
  }
  interface TextInputProps {
    className?: string;
  }
  interface TouchableHighlightProps {
    className?: string;
  }
  interface TouchableWithoutFeedbackProps {
    className?: string;
  }
  interface SwitchProps {
    className?: string;
  }
  interface KeyboardAvoidingViewProps {
    className?: string;
  }
  interface FlatListProps<ItemT> {
    className?: string;
  }
  interface SectionListProps<ItemT, SectionT> {
    className?: string;
  }
}
