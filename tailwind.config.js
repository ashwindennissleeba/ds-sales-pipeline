/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { 50: '#eef2fb', 100: '#d9e1f5', 200: '#b3c3ea', 300: '#7f98d6', 400: '#4a6bbd', 500: '#2a4a9e', 600: '#1c3680', 700: '#152a66', 800: '#0f1f4d', 900: '#0b1f4b', 950: '#060f26' },
        brand: { red: '#c8102e', redDark: '#9e0c24' },
      },
      fontFamily: {
        sans: ['Inter', 'IBM Plex Sans Arabic', 'system-ui', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      boxShadow: { card: '0 1px 2px rgba(11,31,75,.06), 0 4px 16px rgba(11,31,75,.06)' },
    },
  },
  plugins: [],
};
