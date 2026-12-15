// Sistema de diseño del portal, tomado de SolPlan Suit (pantalla Ajustes Globales).
//   - slate / gray → una sola escala neutra fría.
//   - primary y accent → canales RGB de src/index.css, distintos por portal
//     (ISSA por defecto, FIA cuando <html data-portal="fia">).
//   - blue / indigo → apuntan a primary: la acción siempre lleva el color del portal.
const neutral = {
    50: '#F6F8FA',
    100: '#EEF1F4',
    200: '#E2E7EC',
    300: '#CDD5DD',
    400: '#9AA6B2',
    500: '#697785',
    600: '#4F5C69',
    700: '#3B4753',
    800: '#27323D',
    900: '#16202A',
    950: '#0C141C',
}

const channel = (name) => `rgb(var(--color-${name}) / <alpha-value>)`

const primary = {
    50: channel('primary-50'),
    100: channel('primary-100'),
    200: channel('primary-200'),
    300: channel('primary-300'),
    400: channel('primary-400'),
    500: channel('primary-500'),
    600: channel('primary'),
    700: channel('primary-700'),
    800: channel('primary-800'),
    900: channel('primary-900'),
}

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                slate: neutral,
                gray: neutral,
                blue: primary,
                indigo: primary,
                primary: {
                    ...primary,
                    DEFAULT: channel('primary'),
                    light: channel('primary-500'),
                    dark: channel('primary-700'),
                },
                // Marca: líneas, glifos y la barra superior. Para texto sobre blanco
                // usar accent-text (el verde de FIA no se lee sobre fondo claro).
                accent: {
                    DEFAULT: channel('accent'),
                    soft: channel('accent-soft'),
                    bright: channel('accent-bright'),
                    text: channel('accent-text'),
                },
                // Tinta de la barra superior y del panel de marca del login.
                shell: {
                    DEFAULT: '#0D1B26',
                    raised: '#152836',
                },
            },
            fontFamily: {
                sans: ['"IBM Plex Sans"', '"Segoe UI"', 'system-ui', 'sans-serif'],
                mono: ['"IBM Plex Mono"', 'ui-monospace', 'Consolas', 'monospace'],
            },
            // Jerarquía más calmada: bold es SemiBold.
            fontWeight: {
                bold: '600',
            },
            boxShadow: {
                // Solo para lo que flota (menús, panel lateral, diálogos).
                lg: '0 12px 16px -4px rgba(12, 20, 28, 0.08), 0 4px 6px -2px rgba(12, 20, 28, 0.04)',
                '2xl': '0 24px 48px -12px rgba(12, 20, 28, 0.22)',
            },
            keyframes: {
                'sp-rise': {
                    '0%': { opacity: '0', transform: 'translateY(8px)' },
                    '100%': { opacity: '1', transform: 'translateY(0)' },
                },
                'sp-pop': {
                    '0%': { opacity: '0', transform: 'translateY(-4px) scale(0.98)' },
                    '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
                },
                'modal-in': {
                    '0%': { opacity: '0', transform: 'scale(0.97) translateY(6px)' },
                    '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
                },
                'toast-in': {
                    '0%': { opacity: '0', transform: 'translateX(16px)' },
                    '100%': { opacity: '1', transform: 'translateX(0)' },
                },
                'drawer-in': {
                    '0%': { opacity: '0', transform: 'translateX(24px)' },
                    '100%': { opacity: '1', transform: 'translateX(0)' },
                },
                'fade-in': {
                    '0%': { opacity: '0' },
                    '100%': { opacity: '1' },
                },
            },
            // `backwards`: al terminar no queda un transform residual (volvería
            // relativos a los hijos `fixed`).
            animation: {
                'sp-rise': 'sp-rise 0.42s cubic-bezier(0.2, 0.7, 0.2, 1) backwards',
                'sp-pop': 'sp-pop 0.14s ease-out backwards',
                'modal-in': 'modal-in 0.16s ease-out backwards',
                'toast-in': 'toast-in 0.18s cubic-bezier(0.2, 0.7, 0.2, 1) backwards',
                'drawer-in': 'drawer-in 0.2s cubic-bezier(0.2, 0.7, 0.2, 1) backwards',
                'fade-in': 'fade-in 0.15s ease-out backwards',
            },
        },
    },
    plugins: [],
}
