const fs=require('fs');const vm=require('vm');
const [html,data]=[process.argv[2],process.argv[3]].map(p=>fs.readFileSync(p,'utf8'));
const ctx={window:{}};vm.runInNewContext(data,ctx);
const kb=html.match(/const KANJI_BY_GRADE = (\{[\s\S]*?\n    \});/)[1];
const K=eval('('+kb+')');const G=new Map();for(const[g,s]of Object.entries(K))for(const c of s){if(G.has(c))console.log('dup',c,G.get(c),g);else G.set(c,+g);}
console.log('counts',Object.entries(K).map(([g,s])=>g+':'+[...s].length).join(' '));
const RE=/([\u3400-\u9FFF々〆ヶ]+)\{([^{}\n]+)\}/g;
const miss=(s)=>{const r=[];for(const c of s.replace(RE,''))if(/[\u3400-\u9FFF]/.test(c)&&(G.get(c)||7)>1)r.push(c);return r;};
for(const sk of ctx.window.GYM_SKILLS)for(const f of['name','summary','points','drills','mistakes']){const m=miss(sk[f]);if(m.length)console.log(sk.id,f,m.join(''));}
const tb=html.match(/const T = (\{[\s\S]*?\n    \});/)[1];const T=eval('('+tb+')');
for(const[k,v]of Object.entries(T)){const m=miss(v);if(m.length)console.log('T',k,m.join(''));}
// sample conversion
const band={low:[1,2],mid:[3,99],high:[5,99]};
const conv=(s,b)=>s.replace(RE,(_,base,y)=>{let g=0;for(const c of base)if(/[\u3400-\u9FFF]/.test(c))g=Math.max(g,G.get(c)||7);const[p,r]=band[b];return g<=p?base:g<=r?`[${base}|${y}]`:y;});
const s=ctx.window.GYM_SKILLS[0];for(const b of['low','mid','high'])console.log(b,conv(s.name+' / '+s.summary,b));
