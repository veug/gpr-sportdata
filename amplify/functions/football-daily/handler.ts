import { env } from '$amplify/env/football-daily';
import { runCollector } from '../../shared/run';

export const handler = async () => runCollector('football', 'daily', env.APISPORTS_KEY);
