export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { neon: { DEFAULT: '#3dff8b', soft: '#9dffc4', deep: '#0f8f4a' }, coal: { 950: '#060707', 900: '#0b0c0d', 800: '#121415', 700: '#1a1d1f', 600: '#24282b', 500: '#33393d' }, hot: '#ff4d6d', volt: '#e8ff3d' },
      fontFamily: { display: ['"Chakra Petch"', 'system-ui', 'sans-serif'], sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { neon: '0 0 0 1px rgba(61,255,139,.5), 0 0 24px rgba(61,255,139,.25)', glow: '0 0 40px rgba(61,255,139,.35)' },
    },
  },
}
