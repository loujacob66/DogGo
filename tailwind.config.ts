import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        warm: {
          50: "#fdfaf6",
          100: "#f9f3eb",
          200: "#f0e6d6",
          300: "#e2d1bb",
          400: "#c4a882",
          500: "#a68960",
          600: "#8a6f4a",
          700: "#6e5638",
          800: "#5a4630",
          900: "#3d2f20",
        },
        sage: {
          50: "#f6f7f4",
          100: "#e8ebe3",
          200: "#d3d9c8",
          300: "#b5c0a1",
          400: "#97a87c",
          500: "#7a8f60",
          600: "#5f724a",
          700: "#4a593b",
          800: "#3d4832",
          900: "#343d2c",
        },
      },
    },
  },
  plugins: [],
};
export default config;
