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
        navy: {
          DEFAULT: "#0B1F3A",
          50: "#EEF2F7",
          100: "#D5E0EC",
          200: "#AEC2D9",
          300: "#7E9EC2",
          400: "#4B76A5",
          500: "#275385",
          600: "#173B66",
          700: "#0F2B4D",
          800: "#0B1F3A",
          900: "#071426",
        },
        brand: {
          DEFAULT: "#1E6FFF",
          hover: "#1558D6",
          light: "#EBF2FF",
          soft: "#D6E5FF",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          canvas: "#F5F7FA",
          muted: "#EEF2F6",
        },
        accent: {
          DEFAULT: "#FFC93C",
          hover: "#F2B81E",
          light: "#FFF7DF",
          text: "#7A5800",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        display: ["var(--font-plus-jakarta)", "var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(11, 31, 58, 0.05), 0 1px 2px rgba(11, 31, 58, 0.03)",
        "card-hover": "0 8px 24px rgba(11, 31, 58, 0.08)",
        navy: "0 10px 30px rgba(11, 31, 58, 0.22)",
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.125rem",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.28s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
