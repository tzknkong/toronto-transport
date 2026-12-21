import React,{useEffect,useState} from 'react';
import {AppState,Keyboard,Linking,Pressable,StyleSheet,Text,View} from 'react-native';
import {SvgXml} from 'react-native-svg';
import SPONSOR_ARTWORK from './ninoxSponsorArtwork';

export const SPONSOR = Object.freeze({name:'Ninox Leathercraft',href:'https://ninoxleathercraft.com/'});
const ARTWORK=SPONSOR_ARTWORK;

export function sponsorPlacement(eligible,dismissed,keyboardOpen){
 if(!eligible||keyboardOpen)return null;
 return dismissed?'footer':'pinned';
}

export function useSponsorPlacement(eligible){
 const [dismissed,setDismissed]=useState(false);
 const [keyboardOpen,setKeyboardOpen]=useState(()=>Keyboard.isVisible?.()??false);
 useEffect(()=>{
  let backgrounded=AppState.currentState==='background';
  const lifecycle=AppState.addEventListener('change',next=>{
   if(next==='background')backgrounded=true;
   if(next==='active'&&backgrounded){backgrounded=false;setDismissed(false);}
  });
  const show=Keyboard.addListener('keyboardDidShow',()=>setKeyboardOpen(true));
  const hide=Keyboard.addListener('keyboardDidHide',()=>setKeyboardOpen(false));
  return ()=>{lifecycle.remove();show.remove();hide.remove()};
 },[]);
 return {
  placement:sponsorPlacement(eligible,dismissed,keyboardOpen),
  dismiss:()=>setDismissed(true),
 };
}

export default function SponsorBanner({onDismiss}={}){
 const [unavailable,setUnavailable]=useState(false);
 const open=async()=>{
  try{await Linking.openURL(SPONSOR.href);setUnavailable(false);}
  catch{setUnavailable(true);}
 };
 return <View style={[styles.wrap,onDismiss&&styles.pinned]}>
  <View style={styles.row}>
   <Pressable accessibilityRole="link" accessibilityLabel={'Advertisement: '+SPONSOR.name}
    accessibilityHint="Opens the shop in your browser" onPress={open}
    style={({pressed})=>[styles.link,pressed&&styles.pressed]}>
    <SvgXml accessible={false} width="100%" height={32} xml={ARTWORK}/>
   </Pressable>
   {onDismiss&&<Pressable accessibilityRole="button" accessibilityLabel="Unpin advertisement"
    accessibilityHint="Moves the ad to the end of the page until you reopen the app" onPress={onDismiss}
    style={({pressed})=>[styles.close,pressed&&styles.pressed]}>
    <Text style={styles.closeText}>×</Text>
   </Pressable>}
  </View>
  {unavailable&&<Text accessibilityLiveRegion="polite" style={styles.status}>Couldn’t open the shop.</Text>}
 </View>;
}

const styles=StyleSheet.create({
 wrap:{marginTop:10,marginBottom:4},
 pinned:{marginTop:4,marginBottom:4,marginHorizontal:12},
 row:{minHeight:36,flexDirection:'row',alignItems:'center',overflow:'hidden',
  borderRadius:10,justifyContent:'center'},
 link:{flex:1,maxWidth:252,minWidth:0,minHeight:36,alignItems:'stretch',justifyContent:'center'},
 pressed:{backgroundColor:'#F2F2EF'},
 close:{width:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:8,marginLeft:0},
 closeText:{fontSize:20,color:'#1C1D1D'},
 status:{fontSize:12,color:'#322516',marginTop:4},
});