// kbach-icons: the icon set itself, for any code that draws it its own way. The components are
// subpaths, so each brings only what it needs:
//
//   kbach-icons/react         <Icon> for React on the web
//   kbach-icons/react-native  <Icon> for Expo (react-native-svg on phones, a plain <svg> on the web)
//   kbach-icons/element       defineIconElement(): <kb-icon> for a bundled page
//   the package's CDN script   <kb-icon> for a plain HTML page
export { ICON_PATHS, iconNames, iconGroups } from './paths';
export type { IconName } from './paths';
export { ICON_KINDS } from './meta.generated';
export { ICON_STROKE, ICON_VARIANTS, iconParts } from './drawing';
export { iconPlan } from './plan';
export { SOLID_STROKE } from './solidPlan';
export { iconSvg } from './svg';
export type { IconSvgOptions } from './svg';
export type { IconVariant, IconNode, IconRole } from './drawing';
export type { PlanOptions } from './plan';
export { ICON_ANIMATIONS, ICON_TRIGGERS, ANIMATION_DEFAULTS } from './motion';
export { ICON_MOTION_CSS, iconMotionCss } from './motionCss';
export type { IconAnimation, IconTrigger, MotionOptions } from './motion';
