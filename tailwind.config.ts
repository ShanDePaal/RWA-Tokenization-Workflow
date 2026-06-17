import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "#0a0a0a",
        panel: "#111111",
        "panel-hover": "#1a1a1a",
        border: "#262626",
        "border-light": "#333333",
        muted: "#888888",
        "muted-light": "#a1a1a1",
        accent: "#0070f3",
        "accent-hover": "#3291ff",
        success: "#0cce6b",
        warning: "#f5a623",
        danger: "#ff4d4f",
        info: "#7928ca",
      },
      fontFamily: {
        sans: ["var(--font-geist)", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
