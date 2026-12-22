import type { Config } from 'tailwindcss';

const rgb = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        paper: rgb('--paper'),
        surface: rgb('--surface'),
        raised: rgb('--raised'),
        ink: rgb('--ink'),
        muted: rgb('--muted'),
        faint: rgb('--faint'),
        rule: rgb('--rule'),
        accent: rgb('--accent'),
        'accent-deep': rgb('--accent-deep'),
        'accent-soft': rgb('--accent-soft'),
        sea: rgb('--sea'),
        'sea-low': rgb('--sea-low'),
        'sea-ink': rgb('--sea-ink'),
        state: rgb('--state'),
        'state-soft': rgb('--state-soft'),
        care: rgb('--care'),
        'care-ink': rgb('--care-ink'),
        good: rgb('--good'),
        critical: rgb('--critical'),
        warn: rgb('--warn'),
        // Sequential ramp. Magnitude only — never used for identity.
        land: {
          50: rgb('--land-50'),
          100: rgb('--land-100'),
          200: rgb('--land-200'),
          300: rgb('--land-300'),
          400: rgb('--land-400'),
          500: rgb('--land-500'),
          600: rgb('--land-600'),
          700: rgb('--land-700'),
        },
      },
      fontFamily: {
        display: ['var(--letter)'],
        sans: ['var(--ui)'],
      },
      fontSize: {
        '2xs': ['var(--t-note)', { lineHeight: '1.45' }],
        xs: ['var(--t-note)', { lineHeight: '1.45' }],
        sm: ['var(--t-small)', { lineHeight: '1.5' }],
        opener: ['var(--t-h2)', { lineHeight: '1.08', letterSpacing: '-0.015em' }],
        figure: ['var(--t-h2)', { lineHeight: '1', letterSpacing: '-0.02em' }],
      },
      maxWidth: { measure: '62ch', reading: '72ch' },
      transitionTimingFunction: { out: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        'fade-up': { from: { opacity: '0', transform: 'translateY(14px)' }, to: { opacity: '1', transform: 'none' } },
        halo: { '0%': { transform: 'scale(0.7)', opacity: '0.75' }, '100%': { transform: 'scale(2.6)', opacity: '0' } },
        draw: { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
      },
      animation: {
        rise: 'rise 380ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-up': 'fade-up 260ms cubic-bezier(0.16, 1, 0.3, 1) both',
        halo: 'halo 2.4s cubic-bezier(0.16, 1, 0.3, 1) infinite',
        draw: 'draw 640ms cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
};

export default config;
