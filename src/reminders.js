import {Platform} from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import * as Tasks from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
const KEY='ttc.dropoff.v1',TASK='toronto-next-dropoff',CHANNEL='ttc-dropoff';
Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
export async function readReminder(){
 const r=JSON.parse(await AsyncStorage.getItem(KEY)||'null');
 if(r&&r.when<=Date.now())return null;
 return r;
}
async function stopGeo(){
 try{if(await Tasks.isAvailableAsync()&&await Location.hasStartedGeofencingAsync(TASK))await Location.stopGeofencingAsync(TASK)}catch{}
}
export async function cancelReminder(){
 let r;
 try{r=JSON.parse(await AsyncStorage.getItem(KEY)||'null')}catch{}
 if(r?.id)await Notifications.cancelScheduledNotificationAsync(r.id);
 await stopGeo();await AsyncStorage.removeItem(KEY);
}
async function ensurePermission(){
 if(Platform.OS==='android')await Notifications.setNotificationChannelAsync(CHANNEL,{name:'Stop reminder',importance:Notifications.AndroidImportance.HIGH,vibrationPattern:[0,230,150,230]});
 let pm=await Notifications.getPermissionsAsync();
 if(!pm.granted&&pm.ios?.status!==Notifications.IosAuthorizationStatus.PROVISIONAL)pm=await Notifications.requestPermissionsAsync();
 if(!pm.granted&&pm.ios?.status!==Notifications.IosAuthorizationStatus.PROVISIONAL)throw new Error('Allow notifications in your phone settings to set a reminder.');
}
export async function setReminder(stop,expected,source){
 if(!Number.isFinite(expected)||expected<=Date.now())throw new Error('This arrival time has passed. Check the latest arrivals.');
 await ensurePermission();await cancelReminder();
 const when=Math.max(Date.now()+3000,expected-120000);
 const r={stop,when,expected,source,gps:false};
 r.id=await Notifications.scheduleNotificationAsync({
  content:{title:'Your stop is coming up: '+stop[2],body:'Your stop is coming up. Listen for the stop announcement.',sound:'default'},
  trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:new Date(when),...(Platform.OS==='android'?{channelId:CHANNEL}:{})}
 });
 await AsyncStorage.setItem(KEY,JSON.stringify(r));
 return r;
}
export async function enableGeo(r){
 if(!r||r.when<=Date.now())throw new Error('This reminder has already expired.');
 if(!await Tasks.isAvailableAsync()||!await Location.isBackgroundLocationAvailableAsync())throw new Error('Background location isn’t available in this build. The timed reminder is still on.');
 const fg=await Location.requestForegroundPermissionsAsync();
 if(!fg.granted)throw new Error('Location wasn’t allowed. The timed reminder is still on.');
 const bg=await Location.requestBackgroundPermissionsAsync();
 if(!bg.granted)throw new Error('Background location wasn’t allowed. The timed reminder is still on.');
 const pos=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
 const meters=Math.hypot((pos.coords.latitude-r.stop[3])*111195,(pos.coords.longitude-r.stop[4])*80600);
 if(meters<480)throw new Error('You’re already near this stop. The timed reminder is still on.');
 const check=await readReminder();
 if(check?.id!==r.id)throw new Error('This reminder was cancelled or expired.');
 const g={...r,gps:true};
 await AsyncStorage.setItem(KEY,JSON.stringify(g));
 try{await Location.startGeofencingAsync(TASK,[{identifier:r.id,latitude:r.stop[3],longitude:r.stop[4],radius:350,notifyOnEnter:true,notifyOnExit:false}]);}
 catch(e){await AsyncStorage.setItem(KEY,JSON.stringify(r));throw e}
 return g;
}
Tasks.defineTask(TASK,async({data,error})=>{
 if(error||data?.eventType!==Location.GeofencingEventType.Enter)return;
 const r=await readReminder();
 if(!r?.gps||data.region?.identifier!==r.id||Date.now()<r.expected-25*60000){if(!r)await stopGeo();return}
 try{
  await Notifications.scheduleNotificationAsync({content:{title:'Your stop is coming up: '+r.stop[2],body:'You’re near your stop. Listen for the stop announcement.',sound:'default'},trigger:Platform.OS==='android'?{channelId:CHANNEL}:null});
  await cancelReminder();
 }catch{}
});
export async function expireReminder(){
 let saved;
 try{saved=JSON.parse(await AsyncStorage.getItem(KEY)||'null')}catch{}
 if(saved&&saved.when<=Date.now()){
  await stopGeo();
  if(JSON.parse(await AsyncStorage.getItem(KEY)||'null')?.id===saved.id)await AsyncStorage.removeItem(KEY);
 }
 return readReminder();
}
