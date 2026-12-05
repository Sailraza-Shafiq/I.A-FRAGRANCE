import {handleApiRequest} from '../../server/apiRouter.ts';

export default async function handler(request: Request): Promise<Response> {
  return handleApiRequest(request);
}
