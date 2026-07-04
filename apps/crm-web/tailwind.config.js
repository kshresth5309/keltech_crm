export default {
    content: ["./index.html", "./src/**/*.{ts,tsx}"],
    theme: {
        extend: {
            colors: {
                ink: "#17233a",
                "ink-soft": "#53627a",
                line: "#d9e1ec",
                panel: "#ffffff",
                navy: "#0b223e",
                "navy-deep": "#07192d",
                accent: "#1f6feb",
                success: "#128341",
                warning: "#b7791f",
                danger: "#c9343c",
            },
            boxShadow: {
                panel: "0 10px 30px rgba(18, 38, 63, 0.08)",
            },
            fontFamily: {
                sans: [
                    "Inter",
                    "ui-sans-serif",
                    "system-ui",
                    "-apple-system",
                    "BlinkMacSystemFont",
                    "Segoe UI",
                    "sans-serif",
                ],
            },
        },
    },
    plugins: [],
};
