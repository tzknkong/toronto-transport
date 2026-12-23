const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm');
const {transformSync}=require('@babel/core');
const React=require('react');

let slot=0,timerId=0,fail=true,networkAttempt=0;
const state=[],refs=[],effects=[],queue=new Map();
const context={
 backAction:vm.runInNewContext(fs.readFileSync('src/backNavigation.mjs','utf8').replace('export function','function')+'\nbackAction'),
 React,console:{warn(){}},StyleSheet:{create:x=>x},Platform:{OS:'web'},
 useState(initial){
  const key=slot++;
  if(!(key in state))state[key]=typeof initial==='function'?initial():initial;
  return [state[key],v=>{state[key]=typeof v==='function'?v(state[key]):v}];
 },
 useMemo:fn=>fn(),
 useRef(initial){const key=slot++;return refs[key]??(refs[key]={current:initial})},
 AsyncStorage:{},vivaStops:()=>[],createVivaRefresh:()=>()=>Promise.resolve(),useBusBoards:()=>({ms:0}),useSponsorPlacement:()=>({placement:null}),
 useEffect(fn,deps){effects.push({fn,deps})},
 useWindowDimensions:()=>({height:844}),
 toronto:()=>['20261218',0],areas:{finch:[43.78,-79.41,'Finch']},neighbors:()=>[],
 useDate:()=>{if(fail)throw Error('Broken local schedule');return {stops:[]}},
 covers:()=>true,EMPTY_POINT:{name:'',i:null},
 setTimeout:fn=>{const id=++timerId;queue.set(id,fn);return id},
 clearTimeout:id=>queue.delete(id),
 SafeAreaView:'safe-area', StatusBar:'status-bar', ScrollView:'scroll-view',
 View:'view',Text:'text',Pressable:'button',ActivityIndicator:'spinner',
 RailScreen:'rail-screen',Svg:'svg',Rect:'rect',Path:'path',
 stopBoard:()=>{networkAttempt++;throw Error('Unexpected network call')},
};
function load(name){
 const file='src/'+name+'.js';
 const source=fs.readFileSync(file,'utf8').replace(/^import .*$/gm,'').replace(/^export default /gm,'');
 return transformSync(source,{filename:file,babelrc:false,configFile:false,plugins:['@babel/plugin-transform-react-jsx']}).code;
}
const main=vm.runInNewContext('const StartupScreen=(()=>{'+load('StartupScreen')+';return StartupScreen})();\n'+load('TransitApp')+'\nMain',context);
function render(){slot=0;effects.length=0;return main()}
function runFirstLoad(){
 const cleanup=effects[0].fn();
 const id=queue.keys().next().value,callback=queue.get(id);
 assert.equal(typeof callback,'function');
 queue.delete(id);callback();cleanup();
}
function includes(node,match){
 if(node==null||typeof node==='boolean')return false;
 if(match(node))return true;
 if(Array.isArray(node))return node.some(child=>includes(child,match));
 if(typeof node==='object')return includes(node.props?.children,match);
 return false;
}
let tree=render();
assert.equal(tree.type.name,'StartupScreen');
assert.equal(tree.props.failed,false);
assert.ok(includes(tree.type(tree.props),n=>n.props?.accessibilityLabel==='Loading transit data'));
runFirstLoad();
tree=render();
assert.equal(tree.props.failed,true);
assert.ok(includes(tree.type(tree.props),n=>n==='Try again'));
tree.props.onRetry();
tree=render();
assert.equal(tree.props.failed,false);
assert.deepEqual(Array.from(effects[0].deps),['20261218',1]);
fail=false;
runFirstLoad();
tree=render();
assert.equal(tree.type,'safe-area');
assert.ok(includes(tree,n=>n.type==='rail-screen'));
assert.equal(networkAttempt,0);
console.log('PASS: branded loading, failed local data, retry, Arrivals handoff; no network needed for startup.');
