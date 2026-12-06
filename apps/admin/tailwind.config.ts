import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#090A0C',
        charcoal: {
          950: '#0D0F12',
          900: '#101317',
          850: '#13161A',
          800: '#191D22',
        },
        gold: {
          DEFAULT: '#C6A15B',
          light: '#E0C184',
          muted: '#9B7A40',
        },
        ink: {
          primary: '#F4F1EA',
          secondary: '#A0A5AD',
          muted: '#707782',
        },
        line: {
          subtle: '#252A30',
          highlight: '#37332A',
        },
      },
    },
  },
  plugins: [],
};

export default config;
