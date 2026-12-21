// A null action means there is no previous in-app screen.
export function backAction(s){
 if(s.tab==='plan'){
  if(s.showPick)return 'picker';
  if(s.mapRoute)return 'mapRoute';
  if(s.mapStop)return 'mapStop';
  if(s.vivaPin)return 'pin';
  if(s.focusedLeg!=null)return 'routeMap';
  if(s.details)return 'steps';
 }
 if(s.tab==='saved'&&s.openedBus)return 'savedBus';
 if(s.tab!=='near')return 'tab';
 if(s.arrivalBus||s.busChoices?.length)return 'arrivalBus';
 if(s.arrivalMode==='surface'){
  if(s.ride)return 'ride';
  if(s.searching)return 'search';
  if(s.hasStopHistory)return 'previousStop';
  if(s.surfaceTab)return 'surfaceTab';
  if(s.vivaArrival&&!s.surfaceFromNearby)return 'viva';
  return 'surface';
 }
 if(s.selectedRail)return 'line';
 if(s.nearbyMode)return s.nearbyFromStop?'nearbyToStop':'nearby';
 return s.hasTabHistory?'tab':null;
}
