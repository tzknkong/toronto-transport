import React from 'react';
import {Pressable,StyleSheet,Text} from 'react-native';

export default function FavoriteStar({saved=false,busy=false,disabled=false,onPress,accessibilityLabel,style}){
 const locked=disabled||busy;
 return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
  accessibilityState={{selected:!!saved,disabled:locked,busy}} disabled={locked} onPress={onPress}
  style={({pressed})=>[S.target,saved&&S.saved,pressed&&S.pressed,locked&&S.disabled,style]}>
   <Text accessible={false} importantForAccessibility="no" style={[S.glyph,saved&&S.filled]}>{saved?'\u2605':'\u2606'}</Text>
 </Pressable>;
}
const S=StyleSheet.create({
 target:{width:44,minHeight:44,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'#edf6ef'},
 saved:{backgroundColor:'#fff3d4'},pressed:{opacity:.66},disabled:{opacity:.5},
 glyph:{color:'#235c43',fontSize:26,lineHeight:32,textAlign:'center',includeFontPadding:false},
 filled:{color:'#815000'},
});
