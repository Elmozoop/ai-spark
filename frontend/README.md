# Satya KYC frontend

Next.js 16, React 19 and Tailwind CSS 4. Setup is described in the [main README](../README.md).

- `src/lib/api.ts` holds the API client. Its types mirror `backend/execution/models.py`, so change both together.
- `src/lib/display.ts` holds shared labels and verdict colours.
- Set `NEXT_PUBLIC_API_URL` in `.env.local` when the backend is not on `http://localhost:8000`.
