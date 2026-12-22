import type { Config } from "tailwindcss";

/**
 * Three colour families: ruby (actions), pine (success and nature) and mist
 * (text and surfaces). Shared components live in app/globals.css.
 */
const config: Config = {
  content: ["./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ruby: {
          50: "#fdf2f2",
          100: "#fce7e7",
          200: "#f9d0d0",
          300: "#f4a9a9",
          600: "#c93030",
          700: "#a82626",
          800: "#8b2222",
          900: "#742222",
        },
        pine: {
          50: "#f1f8f3",
          100: "#dcefe1",
          200: "#bbdfc6",
          600: "#23704a",
          700: "#1d5c3d",
          800: "#184a33",
          900: "#123826",
          950: "#0a2217",
        },
        mist: {
          50: "#fafaf9",
          100: "#f5f5f4",
          200: "#e7e5e4",
          300: "#d6d3d1",
          400: "#a8a29e",
          500: "#78716c",
          600: "#57534e",
          700: "#44403c",
          800: "#292524",
          900: "#1c1917",
          950: "#0c0a09",
        },
        amber: {
          50: "#fffbeb",
          300: "#fcd34d",
          600: "#d97706",
          900: "#78350f",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        serif: ["var(--font-playfair)", "Georgia", "serif"],
      },
    },
  },
};

export default config;
