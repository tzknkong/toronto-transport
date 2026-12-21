const {AndroidConfig,withAndroidManifest}=require('expo/config-plugins');
const mod=require('react-native-maps/app.plugin.js');
const withMaps=mod.default??mod;
module.exports=config=>{
 const props={
  androidGoogleMapsApiKey:process.env.TN_ANDROID_GOOGLE_MAPS_KEY?.trim(),
  iosGoogleMapsApiKey:process.env.TN_IOS_GOOGLE_MAPS_KEY?.trim(),
 };
 const native=withMaps(config,props);
 return withAndroidManifest(native,c=>{
  const main=AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
  main.$['android:allowBackup']='false';
  main.$['android:usesCleartextTraffic']='false';
  return c;
 });
};
