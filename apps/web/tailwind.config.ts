import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        strym: {
          base: '#0f0f0f',
          elevated: '#18181b',
          interactive: '#27272a',
          border: '#2e2e32',
          red: '#e50914',
          redHover: '#f6121d',
          talent: '#14b8a6',
          success: '#22c55e',
          gold: '#f59e0b',
          text: '#f9fafb',
          muted: '#a1a1aa',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-jakarta)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
