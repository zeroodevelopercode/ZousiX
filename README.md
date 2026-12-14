# ZousiX

An AI workspace starter built with React and Vite.

## Stack

- React 19
- Vite 6
- Plain CSS

## Getting started

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Current status

This repository contains the initial frontend shell: responsive workspace layout, starter prompts, local message rendering, and a composer. It does **not** connect to an AI model yet.

The next layer should add a server-side API endpoint and provider adapter. Keep provider credentials on the server; never expose API keys in browser code or Vite environment variables prefixed with `VITE_`.
