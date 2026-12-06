/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          900: '#0B1D3A',
          800: '#112D4E',
          700: '#1A3C5E',
          600: '#25506E',
          500: '#306B8E',
          400: '#5A89A6',
          300: '#8EB0C4',
          200: '#C5D7E2',
          100: '#E8EFF4',
          50: '#F4F8FA',
        },
        gold: {
          700: '#8F6B1A',
          600: '#B5892A',
          500: '#D4A843',
          400: '#E8C56D',
          300: '#F0D99E',
          200: '#F5E4C1',
          100: '#FAF0E0',
          50: '#FDF9F0',
        },
        success: {
          700: '#1B5E20',
          500: '#2E7D32',
          100: '#E8F5E9',
        },
        warning: {
          700: '#E65100',
          500: '#F57F17',
          100: '#FFF8E1',
        },
        error: {
          700: '#8E0000',
          600: '#B71C1C',
          500: '#C62828',
          100: '#FFEBEE',
        },
        info: {
          700: '#0D47A1',
          500: '#1565C0',
          100: '#E3F2FD',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
        'pulse-soft': 'pulseSoft 2s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.7' },
        },
      },
    },
  },
  plugins: [],
}