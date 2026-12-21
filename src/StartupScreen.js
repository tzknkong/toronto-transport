import React from 'react';
import {ActivityIndicator,Pressable,StatusBar,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Svg,{Path,Rect} from 'react-native-svg';

const ink='#123b78',sky='#a9d5ff';

export default function StartupScreen({failed,onRetry}){
 return <SafeAreaView style={styles.screen} testID="startup-screen">
  <StatusBar barStyle="light-content" backgroundColor={ink}/>
  <View style={styles.center}>
   <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    <Svg width={92} height={92} viewBox="0 0 92 92">
     <Rect width={92} height={92} rx={24} fill={sky}/>
     <Path d="M24 27H68V37H51V65H41V37H24Z" fill={ink}/>
    </Svg>
   </View>
   <View style={styles.caption}>
    <Text accessibilityRole="header" style={styles.title}>Toronto Transport</Text>
    {failed
     ? <><Text accessibilityLiveRegion="polite" style={styles.hint}>Transit data couldn’t load.</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></>
     : <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityLabel="Loading transit data" accessibilityState={{busy:true}}>
      <ActivityIndicator size="small" color={sky} accessible={false}/>
      <Text accessible={false} style={styles.hint}>Loading…</Text>
     </View>}
   </View>
  </View>
 </SafeAreaView>
}

const styles=StyleSheet.create({
 screen:{flex:1,backgroundColor:ink},
 center:{flex:1,justifyContent:'center',alignItems:'center',paddingHorizontal:24},
 caption:{alignItems:'center',gap:12,marginTop:18},
 title:{fontSize:32,fontWeight:'800',letterSpacing:-.7,color:'#fff',textAlign:'center'},
 loading:{flexDirection:'row',alignItems:'center',gap:9},
 hint:{fontSize:15,fontWeight:'500',color:'#d6e8ff',textAlign:'center'},
 retry:{minHeight:48,borderRadius:12,paddingHorizontal:20,justifyContent:'center',backgroundColor:sky},
 retryText:{color:ink,fontWeight:'800',fontSize:15},
});
