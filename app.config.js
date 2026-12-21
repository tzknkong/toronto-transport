const nativeKey=name=>{
 const key=process.env[name]?.trim();
 if(key&&!/^[A-Za-z0-9_-]{20,120}$/.test(key))throw new Error(name+' must be a Google Maps SDK key.');
 return key;
};
module.exports=({config})=>{
 const android=!!nativeKey('TN_ANDROID_GOOGLE_MAPS_KEY');
 const ios=!!nativeKey('TN_IOS_GOOGLE_MAPS_KEY');
 const preview=process.env.TN_GOOGLE_MAPS_PREVIEW==='1';
 return {
  ...config,
  ...(preview?{scheme:'torontonextmapspreview'}:{}),
  android:{...config.android,...(preview?{package:'ca.torontonext.transit.mapspreview'}:{})},
  ios:{...config.ios,...(preview?{bundleIdentifier:'ca.torontonext.transit.mapspreview'}:{})},
  extra:{...config.extra,googleTrainMap:{
   android,ios,expoGoAndroid:process.env.TN_GOOGLE_MAPS_EXPO_GO_ANDROID==='1',
  }},
  // Do not put the values in the Expo manifest, JS bundle, or plugin arguments.
  plugins:[...config.plugins,'./plugins/withGoogleTrainMap'],
 };
};
