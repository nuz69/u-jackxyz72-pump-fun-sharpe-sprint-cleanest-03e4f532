import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';
import { runBot } from './vendor/makefun-bot.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
