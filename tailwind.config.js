/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './client/index.html',
    './client/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#1A1025',
          900: '#241634',
          800: '#311F46',
          700: '#422B5C',
        },
        bang: {
          50: '#FFF0F6',
          100: '#FFE0ED',
          200: '#FFC2DC',
          400: '#FF5C9D',
          500: '#FF2E7E',
          600: '#E61E6B',
          700: '#C41258',
        },
        brand: {
          50: '#FFF0F6',
          100: '#FFE0ED',
          500: '#FF2E7E',
          600: '#E61E6B',
          700: '#C41258',
        },
        mint: {
          400: '#2DD4BF',
          500: '#14B8A6',
        },
        promo: {
          500: '#FF2E7E',
          600: '#E61E6B',
        },
      },
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Segoe UI"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 2px 10px rgba(255, 46, 126, 0.06), 0 1px 3px rgba(26, 16, 37, 0.04)',
        'card-hover': '0 14px 30px -8px rgba(255, 46, 126, 0.22), 0 4px 12px -4px rgba(51, 136, 187, 0.14)',
      },
    },
  },
  plugins: [],
};
