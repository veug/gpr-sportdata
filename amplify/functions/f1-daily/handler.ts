import { env } from '$amplify/env/f1-daily';
import { runCollector } from '../../shared/run';

export const handler = async () => runCollector('f1', 'daily', env.APISPORTS_KEY);
