/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/renderer/index.html",
    "./src/renderer/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Core branding/premium interface colors
        editor: {
          bg: '#1e1e1e',
          fg: '#d4d4d4',
        },
        zinc: {
          650: '#48484e',
          750: '#333338',
          850: '#202023',
        }
      }
    },
  },
  plugins: [],
}
