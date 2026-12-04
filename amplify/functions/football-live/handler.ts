import { env } from '$amplify/env/football-live';
import { runCollector } from '../../shared/run';

export const handler = async () => runCollector('football', 'live', env.APISPORTS_KEY);
