// Efeito de destaque ao passar o mouse (faixa que cresce por trás do texto, invertendo as cores) + seta que gira.
export const hoverHighlightClasses =
  'group relative inline-flex items-center px-2 -mx-2 ' +
  "before:pointer-events-none before:absolute before:bottom-[calc(50%-0.7em)] before:left-0 before:z-[1] before:h-0 before:w-full before:bg-white before:content-[''] before:mix-blend-difference " +
  'before:transition-all before:duration-300 before:ease-[cubic-bezier(0.4,0,0.2,1)] hover:before:h-[1.4em] focus-visible:before:h-[1.4em] ' +
  'motion-reduce:before:transition-none'

export function HoverArrow() {
  return (
    <svg
      className="ml-[0.6em] size-[0.55em] translate-y-1 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:rotate-45 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      fill="none"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <path d="M1.004 9.166 9.337.833m0 0v8.333m0-8.333H1.004" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
