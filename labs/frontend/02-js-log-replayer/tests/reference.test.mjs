import * as data from '../solution/js/data.mjs';
import * as replay from '../solution/js/replay.mjs';
import { runContracts } from './contracts.mjs';
runContracts({ ...data, ...replay });
