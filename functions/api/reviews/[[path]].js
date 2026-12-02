// Cloudflare Pages Functions: /api/reviews* 요청을 후기 API로 넘긴다. 설명은 server/reviews.mjs 맨 위에.
import { handle } from '../../../server/reviews.mjs';

export const onRequest = ({ request, env }) => handle(request, env);
