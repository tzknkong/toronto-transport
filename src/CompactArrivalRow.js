import React,{memo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
export default memo(function CompactArrivalRow({route,name,destination,stop,times=[],tag,showTimes=true,color='#194c37',contrast='#fff',onPress,accessibilityLabel,actions}){
 const info=<><View style={[S.badge,{backgroundColor:color}]}><Text numberOfLines={1} style={[S.tag,{color:contrast}]}>{route}</Text></View>
  <View style={S.info}>
   {!!name&&<Text style={S.name} numberOfLines={1}>{name}</Text>}
   {!!destination&&<Text style={S.headsign} numberOfLines={2}>{destination}</Text>}
   {!!stop&&<Text style={S.stop} numberOfLines={1}>{stop}</Text>}
  </View></>;
 return <View style={S.row}>
  {onPress?<Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}
   style={({pressed})=>[S.main,pressed&&S.pressed]}>{info}</Pressable>:<View style={S.main}>{info}</View>}
  {actions}
  {showTimes&&<View style={S.times}>
   {[0,1,2].map((k)=>{const a=times[k],label=a?(a.label??(a.minutes?a.minutes+' min':'Due')):'\u2014';
    return <Text key={k} accessibilityLabel={a?label+(a.live?', live prediction':', scheduled'):'No arrival time'}
     style={[S.time,k===0&&S.first]}>{label}</Text>;
   })}
   {!!tag&&<Text style={S.note} numberOfLines={1}>{tag}</Text>}
  </View>}
 </View>;
});
const S=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:7,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:'#d6e3f0',paddingVertical:6},
 main:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:8,minHeight:50},pressed:{opacity:.63},
 info:{flex:1,minWidth:0,gap:1},badge:{minWidth:32,maxWidth:64,justifyContent:'center',paddingHorizontal:5,minHeight:30,borderRadius:8},
 tag:{textAlign:'center',fontSize:15,fontWeight:'850'},name:{fontSize:14,fontWeight:'800',color:'#102844'},
 headsign:{fontSize:13,fontWeight:'700',color:'#233f61'},stop:{fontSize:12,color:'#435a72',fontWeight:'600'},
 times:{minWidth:57,alignItems:'flex-end',gap:1},time:{color:'#435a72',fontSize:13,fontWeight:'650',fontVariant:['tabular-nums']},
 first:{color:'#174e9e',fontSize:19,fontWeight:'900'},note:{color:'#435a72',fontSize:10},
});
