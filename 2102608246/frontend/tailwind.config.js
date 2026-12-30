/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        // Editorial Ink palette — remapped seamlessly across all components (zero blue-navy glow)
        navy: {
          50: '#F5F5F4',
          100: '#EAEAE7',
          200: '#D6D6D2',
          600: '#3F3F46',
          700: '#27272A',
          800: '#1C1C1F',
          900: '#161618',
          950: '#0E0E10',
        },
        // Refined Forest green (used strictly for positive money / settled states — no neon emerald)
        emerald: {
          50: '#F0F9F3',
          100: '#DCF2E3',
          400: '#4ADE80',
          500: '#16A34A',
          600: '#15803D',
          700: '#166534',
        },
        paper: '#F7F7F5',
        sidebar: '#F2F2EE',
        ink: '#111111',
        hairline: '#E5E5E2',
      },
      boxShadow: {
        card: '0 1px 2px rgba(17, 17, 17, 0.03)',
        'card-dark': '0 1px 2px rgba(0, 0, 0, 0.25)',
        elevated: '0 12px 28px -10px rgba(17, 17, 17, 0.14)',
      },
    },
  },
  plugins: [],
};
