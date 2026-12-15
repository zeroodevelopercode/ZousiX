# ZousiX API

## Backend setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Put your private provider key in `AI_API_KEY`. Never commit `.env`.
4. Run `npm install` then `npm start`.

The API listens on port 3001 by default. Deploy this backend to a server with HTTPS, then set the frontend build variable `VITE_API_URL` to the backend origin.

## Endpoints

- `GET /health`
- `GET /api/config`
- `POST /api/test`
- `POST /api/chat`

The server assumes an OpenAI-compatible `/chat/completions` endpoint. The provider's actual compatibility has not yet been verified. The API applies a 20-request-per-minute limit per client IP.

## Provider configuration

- Base URL: `https://bansos.gratis/v1`
- Default model: `claude-opus-5.5`
- Available models are listed in `server/index.js`.
