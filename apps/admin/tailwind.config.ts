import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: { brand: { green: '#18683c', ink: '#15271d', lime: '#d8f36a', paper: '#f7f8f3' } },
    },
  },
  plugins: [],
};
export default config;
