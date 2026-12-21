const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {transformSync}=require('@babel/core');
(async()=>{
 const geo=await import('../src/googleRailGeometry.mjs');
 assert.equal(geo.mapCoordinate([NaN,-79.4]),null);
 assert.equal(geo.mapCoordinate([43.7,-192]),null);
 assert.deepEqual(geo.mapCoordinate([43.7,-79.4]),{latitude:43.7,longitude:-79.4});
 const path=[[43.637,-79.536],[43.665,-79.412],[43.733,-79.263]];
 const stations=[['K','1','Kipling Station',...path[0]],['B','2','Bathurst Station',...path[1]],['E','3','Kennedy Station',...path[2]]];
 const line={id:'2',color:'#16814d',shape:path},dir={stops:stations};
 const geometry=geo.routeGeometry(line,dir);
 assert.equal(geometry.stations.length,3);
 assert.deepEqual(geometry.initialRegion,{latitude:43.665,longitude:-79.412,latitudeDelta:.14,longitudeDelta:.32});
 const delegate=fs.readFileSync('ios/app/AppDelegate.swift','utf8');
 const iosPlugin=require('react-native-maps/plugin/build/ios');
 const fake='A_valid_test_value_not_a_real_key';
 const updated=iosPlugin.addGoogleMapsAppDelegateInit(iosPlugin.addGoogleMapsAppDelegateImport(delegate).contents,fake).contents;
 assert.ok(updated.indexOf('GMSServices.provideAPIKey')<updated.indexOf('return super.application'));
 assert.match(updated,/import GoogleMaps/);
 const pods=fs.readFileSync('ios/Podfile','utf8');
 assert.match(iosPlugin.addMapsCocoapods(pods,true).contents,/react-native-maps\/Google/);
 const config=require('../app.config.js')({config:require('../app.json').expo});
 assert.ok(config.plugins.includes('./plugins/withGoogleTrainMap'));
 const impl=transformSync(fs.readFileSync('src/GoogleTrainMap.native.js','utf8'),{
  configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']
 }).code;
 const el=tag=>({children})=>React.createElement(tag,null,children);
 const observed=[];
 const native={Platform:{OS:'android'},Text:el('span'),View:el('div'),Pressable:el('button'),StyleSheet:{create:o=>o,absoluteFillObject:{}}};
 const constants={executionEnvironment:'standalone',expoConfig:{extra:{googleTrainMap:{android:true,ios:false,expoGoAndroid:false}}}};
 const imports={
  react:React,'react-native':native,'expo-constants':constants,
  'react-native-maps':{__esModule:true,default:p=>{observed.push(p);return React.createElement('div',null,p.children)},
   Marker:({title})=>React.createElement('span',null,title),Polyline:()=>null,PROVIDER_GOOGLE:'google'},
  './rail':{railPoint:()=>path[1],stationTitle:s=>s[2]},'./googleRailGeometry.mjs':geo
 };
 const m={exports:{}};
 vm.runInNewContext(impl,{module:m,exports:m.exports,require:id=>imports[id]});
 assert.ok(m.exports.googleTrainMapEnabled());
 native.Platform.OS='ios';
 assert.equal(m.exports.googleTrainMapEnabled(),false);
 native.Platform.OS='android';constants.executionEnvironment='storeClient';
 assert.equal(m.exports.googleTrainMapEnabled(),false);
 constants.expoConfig.extra.googleTrainMap.expoGoAndroid=true;
 assert.ok(m.exports.googleTrainMapEnabled());
 const render=marker=>renderToStaticMarkup(React.createElement(m.exports.default,{line,dir,index:1,marker,onPick:()=>{}}));
 const first=render({kind:'estimate',prev:stations[0],next:stations[1]});
 assert.match(first,/Estimated train/);
 assert.match(first,/Kennedy Station/);
 assert.doesNotMatch(render(null),/Estimated train/);
 assert.equal(observed[0].provider,'google');
 assert.equal(observed[0].showsUserLocation,false);
 assert.equal(observed[0].showsMyLocationButton,false);
 console.log('PASS: Line 2 coordinates and overlays, opt-in, no user location layer, and iOS native plugin insertion.');
})().catch(e=>{console.error(e);process.exitCode=1});
