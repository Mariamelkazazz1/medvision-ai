/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#07111F",
        obsidian: "#05080D",
        cyan: { DEFAULT: "#00E5FF" },
        neon: "#287BFF",
        ice: "#F5FAFF",
        violet: { DEFAULT: "#765CFF" },
        silver: "#A8B8CA",
      },
      fontFamily: {
        display: ["'Space Grotesk'", "system-ui", "sans-serif"],
        sans: ["'Inter'", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      boxShadow: {
        neon: "0 0 40px -8px rgba(0,229,255,.45)",
      },
    },
  },
  plugins: [],
};
