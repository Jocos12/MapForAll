import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Semantic tokens driven by CSS vars — supports opacity modifiers (bg-bg/50, etc.)
        bg:       'rgb(var(--color-bg)       / <alpha-value>)',
        surface:  'rgb(var(--color-surface)  / <alpha-value>)',
        surface2: 'rgb(var(--color-surface2) / <alpha-value>)',
        surface3: 'rgb(var(--color-surface3) / <alpha-value>)',
        text:     'rgb(var(--color-text)     / <alpha-value>)',
        text2:    'rgb(var(--color-text2)    / <alpha-value>)',
        text3:    'rgb(var(--color-text3)    / <alpha-value>)',
        border:   'rgb(var(--color-border)   / <alpha-value>)',
        // Fixed accent colors — same in both themes
        gold:       { DEFAULT: '#0A84FF', light: '#3D9BFF', dim: '#003F7F' },
        terracotta: { DEFAULT: '#0066CC', light: '#4DA6FF', dim: '#003F7F' },
        cream:      { DEFAULT: '#EEF3F9', deep: '#DDE6F1' },
        ink:        { DEFAULT: '#08122B', soft: '#141F38' },
        green:      { DEFAULT: '#00C47A', dim: '#0A4A36' },
        danger:     { DEFAULT: '#FF5A57', dim: '#7A1F1D' },
        brand:      { DEFAULT: '#0A84FF', dark: '#0066CC' },
        // Login "Path & Paper" palette; values are defined on .pp-root in
        // app/login/path-paper.css, so these only resolve inside that page.
        pp: {
          paper: 'var(--paper)',
          'paper-dark': 'var(--paper-dark)',
          ink: 'var(--ink)',
          'ink-soft': 'var(--ink-soft)',
          clay: 'var(--clay)',
          gold: 'var(--gold)',
          line: 'var(--line)',
          field: 'var(--field)',
          error: 'var(--error)',
        },
        // ConnectRwanda AI: the `amber` scale (used across the app) is re-anchored on the
        // landing page's blue so every portal shares one brand colour (`amber-600` = #0A84FF).
        amber: {
          50:  '#EEF6FF',
          100: '#D9EBFF',
          200: '#B8DBFF',
          300: '#85C2FF',
          400: '#4DA6FF',
          500: '#2A93FF',
          600: '#0A84FF',
          700: '#0066CC',
          800: '#0052A3',
          900: '#003F7F',
          950: '#022A55',
        },
      },
      fontFamily: {
        display: ['var(--font-playfair)', '"Playfair Display"', 'Georgia', 'serif'],
        mono:    ['var(--font-dm-mono)', '"DM Mono"', 'Menlo', 'monospace'],
        sans:    ['var(--font-outfit)', 'Outfit', 'system-ui', 'sans-serif'],
      },
      // Entrance/loop animation classes live in app/globals.css (single source —
      // see the "Motion system" section there). This file previously duplicated
      // slide-in-right / fade-up / pulse_dot as unused near-duplicates; removed.
    },
  },
  plugins: [],
}

export default config
