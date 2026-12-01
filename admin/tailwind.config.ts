import type { Config } from 'tailwindcss'

const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`

// Paleta substitui a padrão do Tailwind: só existem as cores do tema (src/styles/tokens.css).
const colors = {
  transparent: 'transparent',
  current:     'currentColor',
  white:       '#ffffff',
  black:       '#000000',
  bg:          v('bg'),
  surface:     v('surface'),
  'surface-2': v('surface-2'),
  border:      v('border'),
  fg:          v('fg'),
  muted:       v('muted'),
  subtle:      v('subtle'),
  ring:        v('ring'),
  overlay:     v('overlay'),
  primary: {
    DEFAULT:   v('primary'),
    hover:     v('primary-hover'),
    fg:        v('primary-fg'),
    soft:      v('primary-soft'),
    'soft-fg': v('primary-soft-fg'),
  },
  success: {
    DEFAULT:   v('success'),
    hover:     v('success-hover'),
    fg:        v('success-fg'),
    soft:      v('success-soft'),
    'soft-fg': v('success-soft-fg'),
  },
  warning: {
    DEFAULT:   v('warning'),
    soft:      v('warning-soft'),
    'soft-fg': v('warning-soft-fg'),
  },
  danger: {
    DEFAULT:   v('danger'),
    hover:     v('danger-hover'),
    fg:        v('danger-fg'),
    soft:      v('danger-soft'),
    'soft-fg': v('danger-soft-fg'),
  },
}

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    colors,
    borderColor: { ...colors, DEFAULT: v('border') },
    ringColor:   { ...colors, DEFAULT: v('ring') },
    borderRadius: {
      none: '0',
      sm:   'var(--radius-sm)',
      DEFAULT: 'var(--radius-sm)',
      md:   'var(--radius)',
      lg:   'var(--radius-lg)',
      xl:   'var(--radius-xl)',
      full: '9999px',
    },
    boxShadow: {
      none: 'none',
      sm:   'var(--shadow-sm)',
      md:   'var(--shadow-md)',
      lg:   'var(--shadow-lg)',
    },
    fontFamily: {
      sans: ['var(--font-sans)'],
    },
    extend: {
      zIndex: { nav: '30', overlay: '50', toast: '60' },
      transitionTimingFunction: { out: 'var(--ease-out)' },
      transitionDuration: { DEFAULT: 'var(--duration)' },
      height: { nav: 'var(--nav-height)' },
    },
  },
  plugins: [],
}
export default config
