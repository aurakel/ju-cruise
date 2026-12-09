// P11: fictional, compressed Zurich-inspired geography. +x west, +z north.
export const WORLD_EXT=2600, DRIVE_BOUND=2500, TILE=325;
export const enabled=()=>typeof location==='undefined'||new URLSearchParams(location.search).get('p11')!=='off';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function outerHeight(x,z,old){const m=Math.max(Math.abs(x),Math.abs(z));const hills=5+7*Math.sin(x*.004)*Math.cos(z*.005)+4*Math.sin(x*.012+z*.006)+2*Math.cos(z*.019-x*.008)+92*Math.exp(-((x-1840)**2/150000+(z-240)**2/550000))+68*Math.exp(-((x+1830)**2/110000+(z-1000)**2/390000))+95*Math.exp(-((x-800)**2/280000+(z-2150)**2/95000));return old*(1-smooth(1080,1420,m))+hills*smooth(1080,1420,m)+50*smooth(2420,2600,m);}
export function lakeExtension(x,z,old){const t=smooth(-1150,-1550,x),u=Math.max(0,-x-1150);const north=-650-u*.70+24*Math.sin(x/170),south=north-410-35*Math.sin(x/210);return old*(1-t)+Math.max(z-north,south-z)*t;}
export const SIHL=[ [1520,-2480],[1370,-2190],[1180,-1960],[1160,-1650],[1700,-1300],[1660,-1020],[1810,-700],[1990,-360],[2070,10],[2250,340],[2350,650],[2380,1150],[2200,1550],[1830,1830],[1390,1980],[1120,2030]];
export const riverTail=[[480,1280],[530,1470],[675,1650],[850,1820],[1120,2030],[1450,2250],[1650,2600]];
// Roads attach to exact points of existing roads; no real-world map data copied.
export const NEW_ROADS=[
 ['p11_nord',[ [250,1075],[280,1280],[190,1490],[0,1650],[-180,1760],[-380,1820]],{w:14}],
 ['p11_oerlikon',[[-380,1820],[-380,1500],[-100,1500],[190,1490]],{w:12,city:true}],
 ['p11_oerlikon_n',[[-380,1820],[-100,1820],[180,1820]],{w:12,city:true,smooth:false}],
 ['p11_oerlikon_m',[[-380,1660],[-100,1660],[180,1660]],{w:11,city:true,smooth:false}],
 ['p11_oerlikon_cross',[[-100,1500],[-100,1660],[-100,1820]],{w:10,city:true,smooth:false}],
 ['p11_oerlikon_e',[[180,1500],[180,1660],[180,1820]],{w:11,city:true,smooth:false}],
 ['p11_flughafen',[[-380,1820],[-570,2020],[-830,2120],[-1090,2150]],{w:15}],
 ['p11_glatt',[[-830,2120],[-1120,1800],[-1390,1520],[-1510,1160],[-1400,830],[-950,560]],{w:13}],
 ['p11_dubendorf',[[-1510,1160],[-1810,1160],[-1930,920],[-1800,760],[-1400,830]],{w:11,city:true}],
 ['p11_zuerichberg',[[-950,560],[-1200,420],[-1510,450],[-1770,300],[-1900,0],[-1720,-240],[-1480,-350],[-1222,-668]],{w:12}],
 ['p11_seestrasse',[[-1222,-668],[-1450,-730],[-1700,-905],[-1970,-1110],[-2240,-1310],[-2390,-1500]],{w:12}],
 ['p11_goldkueste',[[-1700,-905],[-1800,-760],[-2060,-830],[-2240,-1000],[-2240,-1310]],{w:9,city:true}],
 ['p11_west',[[1000,420],[1250,550],[1530,560],[1730,490],[1940,470],[2170,620]],{w:15}],
 ['p11_altstetten',[[1530,560],[1530,850],[1800,850],[2070,850],[2170,620]],{w:12,city:true}],
 ['p11_altstetten_s',[[1530,680],[1800,680],[2130,680]],{w:11,city:true,smooth:false}],
 ['p11_altstetten_m',[[1800,480],[1800,680],[1800,850]],{w:11,city:true,smooth:false}],
 ['p11_industrie',[[2070,850],[2160,1050],[2160,1270],[1860,1270],[1800,850]],{w:13,city:true}],
 ['p11_nordring',[[2170,620],[2330,1000],[2220,1530],[1870,1850],[1420,1950],[1050,1850],[650,1770],[180,1820]],{w:22}],
 ['p11_sihl',[[1080,-120],[1320,-260],[1420,-570],[1540,-890],[1440,-1230],[1220,-1480],[900,-1730],[670,-2040]],{w:13}],
 ['p11_uetliberg',[[1420,-570],[1660,-640],[1890,-500],[1980,-240],[1760,-70],[1640,130],[1940,470]],{w:10}],
 ['p11_sued',[[-250,-1150],[60,-1400],[360,-1570],[650,-1570],[900,-1730]],{w:12}],
 ['p11_adliswil',[[650,-1570],[650,-1340],[950,-1320],[1220,-1480]],{w:10,city:true}],
 ['p11_albis',[[670,-2040],[1000,-2240],[1400,-2260],[1810,-2110],[2000,-1800],[1850,-1470],[1440,-1230]],{w:11}],
 ['p11_see_sued',[[60,-1400],[-220,-1590],[-490,-1870],[-850,-2100],[-1300,-2250],[-1760,-2310],[-2180,-2280]],{w:12}],
 ['p11_airport_access',[[-1090,2150],[-1090,2250],[-1090,2330]],{w:12,smooth:false}],
 ['p11_runway',[[-1510,2330],[-670,2330]],{w:30,kind:'runway',posts:false,smooth:false}],
 ['p11_bahn',[[573,1222],[600,1400],[420,1570],[310,1840],[0,2030],[-500,2140],[-1090,2150]],{w:7,kind:'rail',posts:false}]
];
export const DISTRICTS=[
 {name:'Nordstadt',x:-100,z:1660,rx:345,rz:210,style:'neu',id:'nordstadt',road:'p11_oerlikon_m'},
 {name:'Glatt-Dorf',x:-1700,z:980,rx:240,rz:235,style:'dorf',id:'glattdorf',road:'p11_dubendorf'},
 {name:'Goldküste',x:-2060,z:-950,rx:260,rz:220,style:'villa',id:'goldkueste',road:'p11_goldkueste'},
 {name:'Weststadt',x:1810,z:690,rx:360,rz:230,style:'block',id:'weststadt',road:'p11_altstetten_s'},
 {name:'Logistikpark',x:2010,z:1110,rx:220,rz:220,style:'ind',id:'logistikpark',road:'p11_industrie'},
 {name:'Sihltal',x:890,z:-1430,rx:270,rz:170,style:'haus',id:'sihltal',road:'p11_adliswil'}
];
export function districtStyle(x,z){return DISTRICTS.find(d=>Math.abs(x-d.x)<d.rx&&Math.abs(z-d.z)<d.rz)?.style??null;}
