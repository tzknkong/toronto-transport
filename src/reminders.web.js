// Preview adapter only. iOS/Android always use reminders.js with native APIs.
let current=null;
export async function setReminder(stop,expected,source){
 if(!Number.isFinite(expected)||expected<=Date.now())throw Error('This arrival time has passed. Check the latest arrivals.');
 current={id:'qa-only',stop,expected,when:Math.max(Date.now()+3000,expected-120000),source,gps:false};
 return current
}
export async function expireReminder(){if(current?.when<=Date.now())current=null;return current}
export async function cancelReminder(){current=null}
export async function enableGeo(){throw Error('GPS permissions aren’t requested in this preview. Test them on an iPhone or Android device.')}
