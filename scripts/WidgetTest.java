import ca.torontonext.transit.mapspreview.ArrivalWidgetFeed;
import java.util.*;
import java.io.*;
class WidgetTest {
 static byte[] v(long x){var b=new ByteArrayOutputStream(); while(x>=128){b.write((int)x|128);x>>>=7;}b.write((int)x);return b.toByteArray();}
 static byte[] cat(byte[]... a){var b=new ByteArrayOutputStream();for(var x:a)b.writeBytes(x);return b.toByteArray();}
 static byte[] n(int k,long x){return cat(v(k*8),v(x));}
 static byte[] w(int k,byte[] x){return cat(v(k*8+2),v(x.length),x);}
 static byte[] s(int k,String x){return w(k,x.getBytes(java.nio.charset.StandardCharsets.UTF_8));}
 static byte[] stop(String id,long t,int rel){return w(2,cat(s(4,id),w(3,n(2,t)),n(5,rel)));}
 static byte[] trip(String route,int direction,long time,String last,int status,int stopStatus){
  return w(2,w(3,cat(w(1,cat(s(1,"trip"),s(5,route),n(6,direction),n(4,status))),stop("A",time,stopStatus),stop("B",time+60,0),stop(last,time+120,0))));
 }
 static void expect(List<Long> actual,Long... values){if (!actual.equals(List.of(values)))throw new AssertionError(actual);}
 public static void main(String[] args){
  long now=1797820000L;
  byte[] header=w(1,n(3,now));
  var sel=new ArrivalWidgetFeed.Selection("601","A","0",List.of("A","B","C","Z"),List.of());
  byte[] rows=cat(trip("601",0,now+300,"Z",0,0),trip("601",0,now+10,"Z",0,0),trip("601",0,now+120,"Z",0,0),trip("601",0,now+240,"Z",0,0),trip("601",1,now+5,"Z",0,0),trip("601",0,now+4,"X",0,0),trip("601",0,now+3,"Z",3,0),trip("602",0,now+2,"Z",0,0),trip("601",0,now+1,"Z",0,1),trip("601",0,now-1,"Z",0,0));
  var parser=ArrivalWidgetFeed.INSTANCE;
  var blended=parser.slots(List.of(now+300),List.of(now-1,now+301,now+900),now);
  if(blended.size()!=2 || blended.get(0).getScheduled() || !blended.get(1).getScheduled() || blended.get(1).getAt()!=now+900)throw new AssertionError(blended);
  var genuine=parser.slots(List.of(now+300,now+900),List.of(now+430),now);
  if(genuine.size()!=2 || genuine.get(1).getScheduled())throw new AssertionError(genuine);
  if(!parser.slots(List.of(),List.of(now-5,now+12000),now).isEmpty())throw new AssertionError("invalid scheduled times");
  System.out.println("PASS: two slots prefer live; scheduled fallback is flagged and excludes the same imminent run.");
  expect(parser.times(cat(header,rows),sel,now),now+10,now+120,now+240);
  try{parser.times(cat(w(1,n(3,now-151)),rows),sel,now);throw new AssertionError("Accepted stale");}catch(IllegalArgumentException ok){}
  var p=new ArrivalWidgetFeed.Pattern("0",List.of("A","B","C","Z"));
  var q=new ArrivalWidgetFeed.Pattern("0",List.of("A","B","C","X"));
  var clear=new ArrivalWidgetFeed.Selection("60","A","0",List.of("A","B","C","Z"),List.of(p));
  var ambiguous=new ArrivalWidgetFeed.Selection("60","A","0",List.of("A","B","C","Z"),List.of(p,q));
  byte[] partial=cat(header,trip("60",0,now+90,"C",0,0));
  expect(parser.times(partial,clear,now),now+90);
  expect(parser.times(partial,ambiguous,now));
  try{parser.times(cat(header,new byte[]{18,127}),sel,now);throw new AssertionError("Accepted invalid length");}catch(IllegalArgumentException ok){}
  System.out.println("PASS: three sorted arrivals, exact route/stop/direction/branch, no cancelled/skipped/past/stale data, TTC partial branch and malformed-feed guards.");
 }
}