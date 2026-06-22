/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          base: '#0A0A0F',
          surface: '#131318',
          elevated: '#1C1C24',
        },
        border: '#2A2A38',
        accent: {
          DEFAULT: '#6366F1',
          hover: '#4F46E5',
        },
        live: '#EF4444',
        muted: '#8585A0',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
