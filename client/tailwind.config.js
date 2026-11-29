/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#08070d',
          900: '#0d0b13',
          850: '#110e18',
          800: '#15121d',
          750: '#1b1725',
          700: '#211c2c',
          600: '#302a3c',
          500: '#494056',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          soft: 'rgb(var(--accent) / 0.16)',
          dim: 'rgb(var(--accent) / 0.55)',
        },
      },
      fontFamily: {
        sans: ['Inter var', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: { xl2: '1.25rem' },
      boxShadow: {
        card: '0 1px 0 0 rgb(255 255 255 / 0.04) inset, 0 12px 32px -18px rgb(0 0 0 / 0.9)',
        lift: '0 24px 60px -28px rgb(0 0 0 / 0.85)',
        glow: '0 0 0 1px rgb(var(--accent) / 0.35), 0 12px 40px -12px rgb(var(--accent) / 0.45)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'slide-up': { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0)' } },
        'eq-1': { '0%,100%': { height: '22%' }, '50%': { height: '100%' } },
        'eq-2': { '0%,100%': { height: '60%' }, '50%': { height: '28%' } },
        'eq-3': { '0%,100%': { height: '35%' }, '50%': { height: '88%' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'spin-slow': { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        'fade-up': 'fade-up .35s cubic-bezier(.2,.8,.2,1) both',
        'fade-in': 'fade-in .25s ease both',
        'slide-up': 'slide-up .3s cubic-bezier(.2,.8,.2,1)',
        'eq-1': 'eq-1 .9s ease-in-out infinite',
        'eq-2': 'eq-2 1.1s ease-in-out infinite',
        'eq-3': 'eq-3 .75s ease-in-out infinite',
        'spin-slow': 'spin-slow 9s linear infinite',
      },
    },
  },
  plugins: [],
};
