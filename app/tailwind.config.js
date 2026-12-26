/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#070b14',
        ink: '#0b1120',
        brand: { DEFAULT: '#6366f1', dark: '#4f46e5', light: '#e0e7ff' },
        mint: { DEFAULT: '#34d399', dark: '#059669' },
      },
      fontFamily: {
        sans: ["'Inter Variable'", 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(52,211,153,.55), 0 18px 44px -14px rgba(16,185,129,.45)',
        lift: '0 22px 44px -18px rgba(0,0,0,.7)',
      },
    },
  },
  plugins: [],
};
