// 후기 사진(/api/photos/<key>)을 KV에서 꺼내 보여 준다.
import { handle } from '../../../server/reviews.mjs';

export const onRequestGet = ({ request, env }) => handle(request, env);
