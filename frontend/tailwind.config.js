/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        parchment: '#faf8f5',
        'soft-paper': '#fdfbfa',
        rail: '#f4f1ea',
        'warm-mist': '#d1d1cd',
        ash: '#92918b',
        graphite: '#72706b',
        ink: '#27251e',
        'pure-black': '#000000',
        'deep-teal': '#016a71',
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(0, 0, 0, 0.08)',
      },
    },
  },
  plugins: [],
};
