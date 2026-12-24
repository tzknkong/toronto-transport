import React,{memo,useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Polyline,Path,Text as DrawText} from 'react-native-svg';
import {directionPreview,directionLabels} from './directionPreview';

const MiniRoute=memo(function MiniRoute({shape}){
 if(!shape)return <View style={S.tile}><Text style={S.missing}>Route preview unavailable</Text></View>;
 return <View style={S.tile} accessible={false} importantForAccessibility="no-hide-descendants">
  <Svg width="100%" height="100%" viewBox="0 0 120 96">
   <Path d="M12 24H108 M12 48H108 M12 72H108 M36 10V86 M60 10V86 M84 10V86" stroke="#dce5ed" strokeWidth="1" strokeDasharray="2 4"/>
   <DrawText x="13" y="14" fontSize="10" fill="#4c6075" fontWeight="bold" textAnchor="middle">N</DrawText>
   <Path d="M13 18 L9 25 L17 25 Z" fill="#4c6075"/>
   <Polyline points={shape.points} fill="none" stroke="#fff" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round"/>
   <Polyline points={shape.points} fill="none" stroke="#185ab8" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round"/>
   <Circle cx={shape.start[0]} cy={shape.start[1]} r="4" fill="#fff" stroke="#185ab8" strokeWidth="2"/>
   <Circle cx={shape.end[0]} cy={shape.end[1]} r="5.5" fill="#185ab8" stroke="#fff" strokeWidth="2"/>
   <Path d="M-6 -6 L7 0 L-6 6 L-3 0 Z" transform={'translate('+shape.arrow.join(' ')+') rotate('+shape.angle+')'} fill="#185ab8" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round"/>
  </Svg>
 </View>
});
export default function DirectionChoice({option,onPress,action}){
 const shape=useMemo(()=>directionPreview(option),[option]);
 const {title,dest,start,number}=directionLabels(option);
 return <View style={S.row}>
  <Pressable accessibilityRole="button" accessibilityLabel={[number&&'Route '+number,title,'To '+dest].filter(Boolean).join(', ')} onPress={onPress} style={({pressed})=>[S.main,pressed&&S.pressed]}>
   <MiniRoute shape={shape}/>
   <View style={S.info}>
    <View style={S.directionRow}>{!!number&&<Text style={S.number}>{number}</Text>}<Text style={S.direction}>{title}</Text></View>
    <Text style={S.destination}>{dest}</Text>
    {!!start&&<Text style={S.origin}>From {start}</Text>}
   </View>
   <Text accessible={false} style={S.chevron}>{'\u203a'}</Text>
  </Pressable>
  <View style={S.action}>{action}</View>
 </View>;
}
const S=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',backgroundColor:'#fff',borderColor:'#d6e3f0',borderWidth:1,borderRadius:14,marginTop:10,padding:9,gap:4},
 main:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10,minHeight:92},pressed:{opacity:.65},
 tile:{width:100,height:82,borderRadius:10,backgroundColor:'#eef4f9',overflow:'hidden',alignItems:'center',justifyContent:'center'},
 missing:{color:'#435a72',fontSize:10,textAlign:'center',padding:4},info:{flex:1,minWidth:0,gap:3},
 directionRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:5},
 number:{backgroundColor:'#e4eefb',color:'#174e9e',fontSize:12,fontWeight:'800',paddingHorizontal:6,paddingVertical:2,borderRadius:5},
 direction:{color:'#185ab8',fontWeight:'700',fontSize:12},destination:{fontWeight:'800',color:'#102844',fontSize:18,lineHeight:23},
 origin:{fontSize:12,color:'#435a72',lineHeight:16},chevron:{fontSize:24,color:'#7087a0'},action:{alignItems:'center',justifyContent:'center'}
});
