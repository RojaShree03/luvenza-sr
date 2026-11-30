const burgundy = "#50243B";
const ivory = "#F8F5F2";
const ink = "#241820";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: { extend: {
    colors: {
      plum: {
        50: "#faf2f4", 100: "#f2e3e9", 200: "#e5cbd5", 300: "#d4a8b8",
        400: "#ac7289", 500: "#8a506a", 600: "#70394f", 700: burgundy,
        800: "#432033", 900: "#321c29", 950: ink
      },
      stone: { 400: "#756a6e", 500: "#655b60", 600: "#554b50" },
      burgundy, ivory, ink, cream: ivory,
      "antique-gold": "#d5b98e",
      "dusty-rose": "#e5cbd5"
    },
    fontFamily: {
      display: ["Georgia", "Cambria", "serif"],
      sans: ['"Segoe UI"', "Helvetica", "Arial", "sans-serif"]
    },
    boxShadow: { soft: "0 3px 16px rgba(51,28,40,.06)" }
  }},
  plugins: []
};
