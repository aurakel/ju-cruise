// P11d: rate-limited adaptive resolution using wall-clock frame time, not physics dt.
export function qualityDecision(current,scale,fps,state,mobile=false){
 if(fps<(mobile?29:45)){state.slow++;state.fast=0;}else if(fps>58){state.fast++;state.slow=0;}else{state.slow=state.fast=0;}
 if(state.slow>=2){state.slow=0;if(scale>(mobile?.86:.76))return {quality:current,scale:Math.max(mobile?.85:.75,scale-.12)};if(current!=='niedrig')return {quality:current==='hoch'?'mittel':'niedrig',scale:1};}
 // Recover resolution slowly; avoid oscillating between geometry/lighting budgets.
 if(state.fast>=5){state.fast=0;if(scale<.99)return {quality:current,scale:Math.min(1,scale+.08)};}
 return null;
}
