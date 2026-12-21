
import {useEffect,useMemo,useState} from 'react';
import {AppState} from 'react-native';
import {busPositions,busStopPredictions} from './feeds';
import {agencyOf,stopIDOf} from './busDetail';
export function useBusBoards(records,registerRefresh,withPositions=false){
 const signature=records.map(r=>agencyOf(r)+':'+stopIDOf(r)).sort().join('|');
 const ids=useMemo(()=>({
  TTC:[...new Set(signature.split('|').filter(x=>x.startsWith('TTC:')).map(x=>x.slice(4)))],
  YRT:[...new Set(signature.split('|').filter(x=>x.startsWith('YRT:')).map(x=>x.slice(4)))],
 }),[signature]);
 const [state,setState]=useState(null),[ms,setMs]=useState(Date.now);
 useEffect(()=>{
  if(!signature)return;
  let alive=true,job;
  function tick(force=false){
   if(AppState.currentState==='inactive'||AppState.currentState==='background')return;
   if(job)return job;
   setMs(Date.now());
   job=Promise.all(Object.entries(ids).filter(([,keys])=>keys.length).map(async ([agency,keys])=>{
    const [board,positions]=await Promise.allSettled([busStopPredictions(agency,keys,force),withPositions?busPositions(agency,force):null]);
    if(alive){setState(x=>({...x,[agency]:{signature,board:board.value??null,positions:positions.value??null}}));setMs(Date.now())}
   })).finally(()=>{job=null});
   return job;
  }
  tick();const poll=setInterval(tick,25000),clock=setInterval(()=>{if(AppState.currentState==='active')setMs(Date.now())},10000);
  const sub=AppState.addEventListener('change',x=>{if(x==='active')tick()});
  const remove=registerRefresh?.(tick);
  return ()=>{alive=false;clearInterval(poll);clearInterval(clock);sub.remove();remove?.()};
 },[ids,signature,registerRefresh,withPositions]);
 return {ms,TTC:state?.TTC?.signature===signature?state.TTC:null,YRT:state?.YRT?.signature===signature?state.YRT:null};
}

