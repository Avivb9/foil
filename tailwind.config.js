/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Barlow', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Barlow Condensed"', '"Barlow Condensed Fallback"', 'Barlow', 'ui-sans-serif', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        type: ['"Barlow Condensed"', '"Barlow Condensed Fallback"', 'Barlow', 'ui-sans-serif', 'sans-serif'],
      },
      colors: {
        // Match Day navy: pitch-side panels, text and rules
        ember: { 50: '#eef1fa', 100: '#dde2f2', 200: '#c3cbe6', 300: '#9faad4', 400: '#6f7fb8', 500: '#3a4c86', 600: '#22326a', 700: '#1b2a5c', 800: '#101c45', 900: '#0a1330' },
        // Stock families remapped to the slip's inks so existing utilities stay in-world
        emerald: { 50: '#eaf5ee', 100: '#d3ebdb', 200: '#a9d6b8', 300: '#74ba8c', 400: '#3f9a60', 500: '#1f8546', 600: '#1b7a3d', 700: '#166433', 800: '#124f29', 900: '#0e3d20' },
        amber: { 50: '#fffbe8', 100: '#fdf4bf', 200: '#faea8c', 300: '#f3da54', 400: '#e3c22a', 500: '#c9a514', 600: '#a1830b', 700: '#7a6208', 800: '#5c4a06', 900: '#433604' },
        red: { 50: '#fff0f3', 100: '#ffdbe3', 200: '#ffb3c4', 300: '#ff7f9c', 400: '#ff5279', 500: '#ff2e5b', 600: '#e0204a', 700: '#b8173b', 800: '#8f1430', 900: '#6b0f24' },
        violet: { 50: '#f1ecf9', 100: '#e2d8f3', 200: '#c6b2e6', 300: '#a587d4', 400: '#8461c0', 500: '#6b48ab', 600: '#5a3a9c', 700: '#4a2f82', 800: '#3b2568', 900: '#2e1d51' },
        sky: { 50: '#eef1fa', 100: '#dde2f2', 200: '#c3cbe6', 300: '#9faad4', 400: '#6f7fb8', 500: '#3a4c86', 600: '#22326a', 700: '#1b2a5c', 800: '#101c45', 900: '#0a1330' },
        // Broadcast yellow
        canary: { 50: '#fffbe0', 100: '#fff6b8', 200: '#ffee85', 300: '#ffe14d', 400: '#ffd21a' },
        // Referee's cards and result inks
        stamp: {
          red: '#e0204a',
          green: '#1b7a3d',
          violet: '#5a3a9c',
          ink: '#0a1330',
        },
        sand: {
          50: '#f8f9fb',
          100: '#f1f3f6',
          200: '#e4e7ec',
          300: '#d0d5dd',
          400: '#98a2b3',
          500: '#667085',
          600: '#475467',
          700: '#344054',
          800: '#1d2939',
          900: '#101828',
          950: '#0b111d',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(10,19,48,0.06)',
        lift: '0 18px 40px -14px rgba(24,37,87,0.30), 0 4px 10px -4px rgba(24,37,87,0.10)',
        sheet: '0 1px 0 rgba(24,37,87,0.06), 0 10px 30px -12px rgba(24,37,87,0.28)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        blink: { '0%,100%': { opacity: '1' }, '50%': { opacity: '0' } },
        thump: {
          '0%': { opacity: '0', transform: 'scale(1.35) rotate(var(--r, -6deg))', filter: 'blur(1.5px)' },
          '60%': { opacity: '1', transform: 'scale(0.97) rotate(var(--r, -6deg))', filter: 'blur(0)' },
          '100%': { opacity: '1', transform: 'scale(1) rotate(var(--r, -6deg))' },
        },
        rise: { '0%': { opacity: '0', transform: 'translateY(10px)' }, '100%': { opacity: '1', transform: 'none' } },
      },
      animation: {
        shimmer: 'shimmer 1.4s infinite',
        blink: 'blink 1s step-end infinite',
        thump: 'thump 340ms cubic-bezier(0.23, 1, 0.32, 1) both',
        rise: 'rise 520ms cubic-bezier(0.23, 1, 0.32, 1) both',
      },
    },
  },
  plugins: [],
};
