// React 19's `act()` needs this flag, or it prints "not configured to support act(...)". Testing
// Library would set it; this package doesn't use it.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
