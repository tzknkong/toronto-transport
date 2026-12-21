import React,{useMemo,useRef} from 'react';
import {PanResponder,StyleSheet,View} from 'react-native';

export default function TripSheetHandle({expanded,onChange,onDrag,label='trip results'}){
 const ref=useRef(null);ref.current={expanded,onChange,onDrag};
 const toggle=()=>ref.current.onChange(!ref.current.expanded);
 const pan=useMemo(()=>PanResponder.create({
  onStartShouldSetPanResponder:()=>true,
  onPanResponderGrant:()=>ref.current.onDrag?.(0),
  onPanResponderMove:(_,g)=>{if(Math.abs(g.dy)>5)ref.current.onDrag?.(g.dy)},
  onPanResponderRelease:(_,g)=>{
   const {onChange,onDrag}=ref.current;
   onDrag?.(null);
   if(g.dy< -20||(g.dy< -6&&g.vy< -.5))onChange(true);
   else if(g.dy>20||(g.dy>6&&g.vy>.5))onChange(false);
   else if(Math.abs(g.dy)<6&&Math.abs(g.dx)<9)toggle();
  },
  onPanResponderTerminationRequest:()=>false,
  onPanResponderTerminate:()=>ref.current.onDrag?.(null),
 }),[]);
 return <View {...pan.panHandlers} style={S.header} accessible accessibilityRole="button"
  accessibilityLabel={(expanded?'Collapse ':'Expand ')+label}
  accessibilityHint="Drag up or down, or tap to toggle"
  onAccessibilityTap={toggle} accessibilityActions={[{name:'activate'}]}
  onAccessibilityAction={e=>{if(e.nativeEvent.actionName==='activate')toggle()}}>
  <View pointerEvents="none" style={S.handle}/>
 </View>;
}
const S=StyleSheet.create({
 header:{minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:'#fff',borderTopLeftRadius:18,borderTopRightRadius:18},
 handle:{width:48,height:5,borderRadius:4,backgroundColor:'#849bb4'},
});
