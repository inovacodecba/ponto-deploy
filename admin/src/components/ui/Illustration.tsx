// Ilustração do Ponto Code: pessoa batendo ponto com o celular. Usa as cores do tema (claro/escuro).
import { clsx } from 'clsx'

export function PunchIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 180" className={clsx('select-none', className)} role="img" aria-label="Pessoa batendo ponto com o celular">
      {/* fundo */}
      <ellipse cx="128" cy="160" rx="92" ry="10" className="fill-overlay/10" />
      <circle cx="150" cy="78" r="64" className="fill-primary/10" />
      <circle cx="196" cy="34" r="6" className="fill-warning/60" />
      <circle cx="44" cy="58" r="4" className="fill-primary/40" />
      <path d="M30 120c10-6 18-6 26 0" className="stroke-primary/30" strokeWidth="3" fill="none" strokeLinecap="round" />

      {/* placa com QR Code */}
      <rect x="168" y="58" width="50" height="62" rx="8" className="fill-surface stroke-border" strokeWidth="2" />
      <rect x="176" y="66" width="34" height="34" rx="3" className="fill-surface-2" />
      {[0, 1, 2].map(r => [0, 1, 2].map(c => (
        (r + c) % 2 === 0 && <rect key={`${r}${c}`} x={179 + c * 10} y={69 + r * 10} width="8" height="8" rx="1.5" className="fill-fg" />
      )))}
      <rect x="180" y="106" width="26" height="4" rx="2" className="fill-primary/40" />

      {/* pessoa */}
      <path d="M92 150l6-46h30l6 46" className="fill-primary" />
      <rect x="96" y="148" width="14" height="8" rx="3" className="fill-fg" />
      <rect x="116" y="148" width="14" height="8" rx="3" className="fill-fg" />
      <path d="M88 108c0-20 12-34 25-34s25 14 25 34z" className="fill-primary-hover" />
      <circle cx="113" cy="56" r="16" className="fill-warning-soft" />
      <path d="M97 54c0-12 8-18 16-18s17 6 17 16c-6-4-14-6-22-4-4 1-8 4-11 6z" className="fill-fg" />
      <circle cx="119" cy="57" r="1.8" className="fill-fg" />
      <path d="M116 64c2 1.6 5 1.6 7 0" className="stroke-fg" strokeWidth="1.6" fill="none" strokeLinecap="round" />

      {/* braço com celular */}
      <path d="M134 88c10 2 18 0 26-6" className="stroke-primary-hover" strokeWidth="9" fill="none" strokeLinecap="round" />
      <rect x="154" y="66" width="16" height="26" rx="3" transform="rotate(-12 162 79)" className="fill-fg" />
      <rect x="157" y="70" width="10" height="16" rx="1.5" transform="rotate(-12 162 79)" className="fill-primary-soft" />
      {/* feixe de leitura */}
      <path d="M170 74l8-4M171 80l9 0M170 86l8 4" className="stroke-success" strokeWidth="2" strokeLinecap="round" />
      <circle cx="96" cy="96" r="5" className="fill-warning-soft" />
    </svg>
  )
}
