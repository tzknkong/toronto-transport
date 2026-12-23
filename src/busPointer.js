import {busPointerSide} from './busPointerSide.mjs';
const pointer={
 east:{image:require('./map-icons/bus-east.png'),width:52,height:42,anchor:{x:1/52,y:.5}},
 west:{image:require('./map-icons/bus-west.png'),width:52,height:42,anchor:{x:51/52,y:.5}},
 north:{image:require('./map-icons/bus-north.png'),width:42,height:52,anchor:{x:.5,y:51/52}},
 south:{image:require('./map-icons/bus-south.png'),width:42,height:52,anchor:{x:.5,y:1/52}}
};
export const busPointer=(point,route)=>pointer[busPointerSide(point,route)];
