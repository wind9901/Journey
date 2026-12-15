/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', ink: 'var(--ink)', mute: 'var(--mute)', line: 'var(--line)', soft: 'var(--soft)', card: 'var(--card)', accent: 'var(--accent)',
        primary: { DEFAULT: 'var(--primary)', fg: 'var(--primary-fg)' },
        ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', info: 'var(--info)', off: 'var(--off)',
        c1: 'var(--c-transport)', c2: 'var(--c-hotel)', c3: 'var(--c-meal)', c4: 'var(--c-sight)',
      },
      fontFamily: {
        serif: ['"Shippori Mincho"', '"Noto Serif TC"', '"Hiragino Mincho ProN"', 'serif'],
        sans: ['"Noto Sans TC"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { lg: '10px', md: '7px', sm: '5px' },
    },
  },
}
