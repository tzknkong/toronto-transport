
import {useEffect,useMemo,useState} from 'react';
import {AppState} from 'react-native';
import {startFeedCycle} from './feedCycle.mjs';
import {busPositions,busStopPredictions} from './feeds';
import {agencyOf,stopIDOf} from './busDetail';
export function useBusBoards(records,registerRefresh,withPositions=false){
 const signature=useMemo(()=>[...new Set(records.map(r=>agencyOf(r)+':'+stopIDOf(r)))].sort().join('|'),[records]);
 const ids=useMemo(()=>({
  TTC:[...new Set(signature.split('|').filter(x=>x.startsWith('TTC:')).map(x=>x.slice(4)))],
  YRT:[...new Set(signature.split('|').filter(x=>x.startsWith('YRT:')).map(x=>x.slice(4)))],
 }),[signature]);
 const [state,setState]=useState(null),[ms,setMs]=useState(Date.now);
 useEffect(()=>{
  if(!signature)return;
  return startFeedCycle({app:AppState,poll:25000,heartbeat:10000,clock:setMs,register:registerRefresh,
   load:async (force,publish)=>{await Promise.all(Object.entries(ids).filter(([,keys])=>keys.length).map(async ([agency,keys])=>{
    const [board,positions]=await Promise.allSettled([busStopPredictions(agency,keys,force),withPositions?busPositions(agency,force):null]);
    publish([agency,{signature,board:board.value??null,positions:positions.value??null}]);
   }))},
   commit:([agency,next],ms)=>{setState(prev=>({...prev,[agency]:next}));setMs(ms)}
  });
  },[ids,signature,registerRefresh,withPositions]);
 return {ms,TTC:state?.TTC?.signature===signature?state.TTC:null,YRT:state?.YRT?.signature===signature?state.YRT:null};
}

