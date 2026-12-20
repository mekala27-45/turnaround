import {sample,compare} from './engine.mjs';
import {study} from './study.mjs';
const rows=sample(), gates=4, clearance=5, trials=200, seed=1926;
const report={source:'Synthetic morning schedule',gates,clearance,seed,trials,
  delayMinutes:[0,5,15,30,45],probabilities:[.45,.25,.15,.10,.05],
  inputs:rows,scenarios:compare(rows,gates,clearance),sensitivity:study(rows,gates,clearance,trials,seed)};
console.log(JSON.stringify(report,null,2));
