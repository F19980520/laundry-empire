/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', "monospace"],
        zh: ['"ZCOOL KuaiLe"', "system-ui", "sans-serif"],
      },
      colors: {
        city: {
          bg: "#e5e7eb",
          road: "#4b5563",
          plot: "#d1d5db",
          player: "#22c55e",
          ai1: "#ef4444",
          ai2: "#3b82f6",
        },
      },
      boxShadow: {
        pixel: "3px 3px 0 0 #111827",
        "pixel-sm": "2px 2px 0 0 #111827",
      },
    },
  },
  plugins: [],
};
