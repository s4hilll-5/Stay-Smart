/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        neel: {
          50: '#EEF0F8', 100: '#DADFF0', 200: '#B3BCE0', 300: '#8592C8', 400: '#5A69AE',
          500: '#3B4A92', 600: '#2B3877', 700: '#222D63', DEFAULT: '#1B2559', 800: '#1B2559', 900: '#121A42', 950: '#0C1230',
        },
        marigold: { 50: '#FFF7E6', 100: '#FDEBC4', 200: '#FBD889', 300: '#F8C14F', DEFAULT: '#F5A524', 400: '#F5A524', 500: '#E58F0B', 600: '#C27306', 700: '#975809' },
        peacock: { 50: '#E7F5F3', 100: '#C5E8E3', DEFAULT: '#0F766E', 500: '#0F766E', 600: '#0B5F58', 700: '#094B46' },
        sindoor: { 50: '#FDECEE', DEFAULT: '#C8102E', 500: '#C8102E', 600: '#A50D26' },
        paper: '#F6F7FB',
        ink: { DEFAULT: '#12142B', soft: '#3A3F5C', muted: '#5B6178', faint: '#8A90A6' },
        line: '#E3E6EF',
      },
      fontFamily: {
        display: ['"Yatra One"', 'Georgia', 'serif'],
        sans: ['Mukta', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        lift: '0 18px 40px -18px rgba(18, 26, 66, 0.35)',
        pop: '0 8px 24px -10px rgba(18, 26, 66, 0.28)',
      },
      maxWidth: { page: '1200px' },
      keyframes: {
        'ticket-in': { '0%': { opacity: 0, transform: 'translateY(16px) rotate(-1deg)' }, '100%': { opacity: 1, transform: 'translateY(0) rotate(0)' } },
        pulsedot: { '0%': { boxShadow: '0 0 0 0 rgba(15,118,110,.55)' }, '100%': { boxShadow: '0 0 0 14px rgba(15,118,110,0)' } },
      },
      animation: {
        'ticket-in': 'ticket-in .6s cubic-bezier(.2,.8,.2,1) both',
        pulsedot: 'pulsedot 1.6s ease-out infinite',
      },
    },
  },
  plugins: [],
};
