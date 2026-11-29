// One component the Vite and Next.js apps both build: variant groups (in a plain className, in
// a template literal's branches, and with a trailing !) next to compose names (kbach.config.mjs).
export function Card({ active }) {
  return (
    <div className="card hover:(bg-blue-7 shadow-lg) dark:(text-white hover:underline)">
      <button className={`btn-primary md:btn px-8 ${active ? 'md:(py-3)' : 'focus:(ring-2 ring-sky-6)'}`}>Save</button>
      <p className="sm:(text-lg font-bold)!">x</p>
    </div>
  );
}
