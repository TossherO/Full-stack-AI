import * as data from '../starter/js/data.mjs';
import * as replay from '../starter/js/replay.mjs';
import { runContracts } from './contracts.mjs';
runContracts({ ...data, ...replay });
