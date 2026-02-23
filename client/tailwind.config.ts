import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // ChatGPT-like dark palette
        surface: {
          DEFAULT: "#212121",
          secondary: "#2f2f2f",
          tertiary: "#3c3c3c",
          input: "#424242",
        },
        accent: {
          DEFAULT: "#10a37f",
          hover: "#0d8a6c",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "monospace"],
      },
      animation: {
        "fade-in": "fadeIn 0.15s ease-in-out",
        blink: "blink 1s step-end infinite",
        "spin-slow": "spin 2s linear infinite",
      },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        blink: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0" } },
      },
      typography: {
        invert: {
          css: {
            "--tw-prose-body": "#ececec",
            "--tw-prose-headings": "#ffffff",
            "--tw-prose-code": "#ececec",
            "--tw-prose-pre-bg": "#1e1e1e",
          },
        },
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
