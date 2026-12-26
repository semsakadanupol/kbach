// The little of react-native-svg that native.tsx draws with. The package is an optional peer:
// only apps that import @kbach/icons/react-native on a phone install it, so it isn't a
// dependency here.
declare module 'react-native-svg' {
  import type { ComponentType, ReactNode } from 'react';
  type Props = Record<string, unknown> & { children?: ReactNode };
  const Svg: ComponentType<Props>;
  export const Path: ComponentType<Props>;
  export const G: ComponentType<Props>;
  export const Mask: ComponentType<Props>;
  export const ClipPath: ComponentType<Props>;
  export const Rect: ComponentType<Props>;
  export const Defs: ComponentType<Props>;
  export default Svg;
}
