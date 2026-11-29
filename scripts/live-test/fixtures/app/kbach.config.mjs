// compose at the top level, and (card) under extend, which 1.1.1-beta.1 ignored
export default {
  darkMode: 'class',
  extend: {
    compose: { card: ['p-4 rounded-xl', 'dark:bg-slate-11'] },
  },
  compose: {
    btn: 'px-4 py-2 rounded-lg font-semibold',
    'btn-primary': ['btn bg-blue-6 text-white', 'hover:(bg-blue-7 shadow-lg) dark:bg-blue-5'],
  },
};
