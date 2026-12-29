import * as b from './brushwork.js';
const W = 'titanium';
// Each scene is a finished painting built up in named stages. Stage text doubles as the guided-painting instruction.
const st = (name, text, cmds) => ({ name, text, cmds });
export const scenes = {
  mountainLake: { aspect: 4 / 3, stages: [
    st('sky','',[...b.wash([[0,{[W]:3,cobalt:2,ultramarine:.6}],[.25,{[W]:6,cobalt:1.2}],[.5,{[W]:10,ochre:.6,warmred:.12}]],{size:.11}),...b.soften(0,.5)]),
    st('cloud','',[...b.cloud(.3,.17,.42,{light:{[W]:12,ochre:.2},shade:{[W]:7,ultramarine:.6,burntsienna:.3}}),...b.cloud(.8,.12,.3,{light:{[W]:12,ochre:.2},shade:{[W]:7,ultramarine:.6,burntsienna:.3},seed:4,size:.035})]),
    st('far','',b.mountain([[-.05,.46],[.08,.38],[.2,.42],[.36,.3],[.5,.4],[.68,.28],[.82,.4],[.94,.33],[1.05,.42]],.55,{body:[[0,{[W]:4,ultramarine:1,burntsienna:.3}],[1,{[W]:8,ultramarine:.8,ochre:.4}]]})),
    st('near','',b.mountain([[.1,.55],[.28,.36],[.4,.24],[.47,.17],[.56,.28],[.66,.36],[.9,.55]],.57,{body:[[0,{ultramarine:2,burntsienna:1,[W]:1}],[1,{ultramarine:1,burntsienna:.6,[W]:4}]],light:{[W]:10,ochre:.3},side:-1})),
    st('water','',[...b.wash([[.58,{[W]:6,cobalt:1,ochre:.4}],[.8,{[W]:3,cobalt:1.4,ultramarine:.4}],[1,{ultramarine:1,cobalt:1,[W]:1,viridian:.3}]],{size:.07}),...b.ripples(.25,.75,.6,.82,[{ultramarine:1.4,burntsienna:.7,[W]:2.2}],{n:34,size:.014}),...b.soften(.58,.85,{p:.3}),...b.ripples(.05,.95,.6,.98,[{[W]:8,ochre:.2},{[W]:5,cobalt:.7}],{n:30,size:.008,p:.3})]),
    st('trees','',[.03,.09,.15,.2,.83,.89,.96].flatMap((x,i)=>b.conifer(x,.62+.02*(i%3),.24+.1*((i*7)%4)/4,{dark:{sap:2,ultramarine:.8,burntumber:.6},light:{sap:2,cadyellow:1.4,[W]:.5},seed:i+3}))),
    st('shore','',[...b.fill({...b.polygon([[-.02,.62],[.24,.62],[.34,.68],[.1,.76],[-.02,.8]]),mix:()=>({sap:2,ochre:1,burntumber:.6}),size:.03}),...b.grass(-.02,.3,.68,.8,[{sap:2,cadyellow:1.4},{sap:2,burntumber:.5},{ochre:2,[W]:1}],{n:50,h:.05})])
  ]}
};
