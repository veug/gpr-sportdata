import { env } from '$amplify/env/api';
import { S3Store } from '../../shared/lib/store';
import { checkAccess, route, type UrlEvent } from '../../shared/api/route';

export const handler = async (event: UrlEvent) => {
  const denied = checkAccess(event, env.CMS_API_KEY, env.ALLOWED_IPS ?? '');
  if (denied) return denied;
  return route(event, new S3Store(process.env.DATA_BUCKET!), new Date());
};
