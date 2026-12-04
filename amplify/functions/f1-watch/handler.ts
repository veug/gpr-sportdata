import { env } from '$amplify/env/f1-watch';
import { runCollector } from '../../shared/run';

export const handler = async () => runCollector('f1', 'watch', env.APISPORTS_KEY);
