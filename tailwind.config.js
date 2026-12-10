/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Archivo Variable"', 'Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Archivo Variable"', 'Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Courier Prime"', 'ui-monospace', 'monospace'],
        type: ['"Courier Prime"', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Form ink: every rule, caption and heading on the slip is printed in this one blue
        ember: {
          50: '#eef1fb',
          100: '#dde3f6',
          200: '#bcc7ee',
          300: '#8e9fe0',
          400: '#5d74cc',
          500: '#3953b6',
          600: '#2a42a0',
          700: '#213588',
          800: '#1c2c6e',
          900: '#182557',
        },
        // Stock families remapped to the slip's inks so existing utilities stay in-world
        emerald: { 50: '#eaf5ee', 100: '#d3ebdb', 200: '#a9d6b8', 300: '#74ba8c', 400: '#3f9a60', 500: '#1f8546', 600: '#1b7a3d', 700: '#166433', 800: '#124f29', 900: '#0e3d20' },
        amber: { 50: '#fffbe8', 100: '#fdf4bf', 200: '#faea8c', 300: '#f3da54', 400: '#e3c22a', 500: '#c9a514', 600: '#a1830b', 700: '#7a6208', 800: '#5c4a06', 900: '#433604' },
        red: { 50: '#fbecea', 100: '#f6d5d1', 200: '#eeaaa3', 300: '#e37a70', 400: '#d64e41', 500: '#c4281c', 600: '#ab2318', 700: '#8c1d14', 800: '#6f1710', 900: '#56120c' },
        violet: { 50: '#f1ecf9', 100: '#e2d8f3', 200: '#c6b2e6', 300: '#a587d4', 400: '#8461c0', 500: '#6b48ab', 600: '#5a3a9c', 700: '#4a2f82', 800: '#3b2568', 900: '#2e1d51' },
        sky: { 50: '#eef1fb', 100: '#dde3f6', 200: '#bcc7ee', 300: '#8e9fe0', 400: '#5d74cc', 500: '#3953b6', 600: '#2a42a0', 700: '#213588', 800: '#1c2c6e', 900: '#182557' },
        // Second sheet of the multipart form
        canary: {
          50: '#fffbe8',
          100: '#fdf4bf',
          200: '#faea8c',
          300: '#f3da54',
          400: '#e3c22a',
        },
        // Rubber-stamp inks
        stamp: {
          red: '#c4281c',
          green: '#1b7a3d',
          violet: '#5a3a9c',
          ink: '#2b2f3a',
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
        card: '0 1px 2px rgba(24,37,87,0.06)',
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
