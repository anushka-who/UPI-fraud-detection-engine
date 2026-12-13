/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      colors: {
        brand: { 500: '#4f46e5', 600: '#4338ca', 700: '#3730a3' },
      },
    },
  },
  plugins: [],
};
