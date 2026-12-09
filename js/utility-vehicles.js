import {articulate} from './vehicle-physics.js';
// P12: vehicle recipes, arcade dimensions and functional equipment states.
const make=(id,name,L,W,H,rw,wb,price,spd,acc,turn,off,tool,desc,extra={})=>({id,name,price,spd,acc,turn,grip:9,off,desc,tool,spec:{utility:id,L,W,H,rw,tw:Math.min(.46,rw*.65),wb,ax:0,cl:.28,nose:.85,tail:1.02,belt:1.2,deck:1.1,...extra}});
export const UTILITY=[
 make('lastwagen','Sattelzugmaschine',6.1,2.48,3.5,.51,3.55,0,18,8,1.15,.12,'trailer','Kraftvolle Zugmaschine. Mit E einen Sattelauflieger an- oder abkuppeln.',{tandem:true}),
 make('stadtbus','Stadtbus',10.8,2.48,3.15,.49,6.2,0,15,6,1.02,.02,'doors','Ein grosser Stadtbus. Mit E die Türen öffnen und schliessen.'),
 make('traktor','Traktor',4.8,2.3,2.9,.63,2.75,0,10,6,1.65,.95,'trailer','Ein Geländekünstler. Mit E den landwirtschaftlichen Anhänger ankuppeln.'),
 make('abschlepper','Abschleppwagen',6.9,2.4,2.85,.47,4.05,0,19,9,1.25,.25,'ramp','Mit E die Ladefläche absenken und wieder hochfahren.'),
 make('feuerwehr','Feuerwehr',7.7,2.48,3.3,.51,4.5,0,20,10,1.2,.22,'ladder','Blaulicht mit H, Drehleiter mit E ausfahren.',{tandem:true,emergency:true}),
 make('rettung','Rettungswagen',5.8,2.25,2.8,.42,3.65,0,24,12,1.65,.1,'rearDoors','Blaulicht mit H, Hecktüren mit E öffnen.',{emergency:true}),
 make('muldenkipper','Muldenkipper',7.2,2.48,3.15,.53,4.2,0,17,8,1.15,.55,'tipper','Mit E die Mulde kippen. Ideal fürs Kieswerk.',{tandem:true}),
 make('radlader','Radlader',5.7,2.5,2.95,.64,2.8,0,9,7,1.45,.9,'bucket','Mit E die Schaufel anheben oder absenken.'),
 make('bagger','Mobilbagger',6.4,2.48,3.05,.53,3.2,0,9,6,1.35,.8,'boom','Mit E den Baggerarm heben und senken.')
];
export const utilityOf=id=>UTILITY.find(v=>v.id===id);
export const utilitySpec=id=>utilityOf(id)?.spec;
export const equipmentLabel={trailer:['Anhänger ankuppeln','Anhänger abkuppeln'],doors:['Türen öffnen','Türen schliessen'],rearDoors:['Hecktüren öffnen','Hecktüren schliessen'],ramp:['Rampe absenken','Rampe anheben'],ladder:['Leiter ausfahren','Leiter einfahren'],tipper:['Mulde kippen','Mulde absenken'],bucket:['Schaufel heben','Schaufel senken'],boom:['Arm heben','Arm senken']};
export const trailerSpec=id=>id==='traktor'?{length:4.5,width:2.1,height:1.8,hitch:-2.55,axle:2.8}:{length:8.4,width:2.42,height:3.3,hitch:-1.25,axle:5.9};
export function stepEquipment(state,dt,speed,steer,motion=null){
 const t=Math.min(1,Math.max(0,dt)*1.8);state.amount+=(Number(state.open)-state.amount)*t;
 if(state.tool==='trailer'&&state.open){const a=state.angle||0;state.angle=motion?articulate(a,speed,motion.yawRate,state.trailer.hitch,state.axle,Math.max(0,dt)):Math.max(-.85,Math.min(.85,a+(-speed*Math.sin(a)/state.axle-steer*speed*.10)*Math.max(0,dt)));}else state.angle=0;
 return state;
}
// Conservative circle chain for long bodies; retain original collision for passenger cars.
export function bodyProbes(length,width){const r=width*.47,span=Math.max(0,length/2-r),n=Math.max(1,Math.ceil(2*span/(r*1.4)));return Array.from({length:n+1},(_,i)=>({offset:-span+2*span*i/n,r}));}
export function trailerProbes(spec,angle){return bodyProbes(spec.length,spec.width).map(p=>{const d=spec.length/2-p.offset;return {x:-Math.sin(angle)*d,z:spec.hitch-Math.cos(angle)*d,r:p.r};});}
