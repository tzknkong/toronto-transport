
import React,{useState} from 'react';
import {StyleSheet,View} from 'react-native';
import TripSheetHandle from './TripSheetHandle';
export default function MapArrivalSheet({summary,children,label='stop information',expanded,onChange}){
 const [open,setOpen]=useState(false);
 const active=expanded??open;
 return <View style={S.sheet} accessibilityLabel="Stop arrivals at bottom of map">
  {children!=null&&<TripSheetHandle label={label} expanded={active} onChange={onChange??setOpen}/>}
  <View style={S.summary}>{summary}</View>
  {children!=null&&active&&<View style={S.details}>{children}</View>}
 </View>;
}
const S=StyleSheet.create({
 sheet:{backgroundColor:'#fff',borderRadius:18,borderWidth:1,borderColor:'#d6e3f0',overflow:'hidden'},
 summary:{paddingHorizontal:13,paddingVertical:10},details:{paddingHorizontal:13,paddingBottom:10},
});

