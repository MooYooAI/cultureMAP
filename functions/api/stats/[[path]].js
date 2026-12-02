// /api/stats* : 행사별 조회수·좋아요·후기 수. 설명은 server/reviews.mjs.
import { handle } from '../../../server/reviews.mjs';

export const onRequest = ({ request, env }) => handle(request, env);
