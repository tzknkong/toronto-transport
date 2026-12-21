import ca.torontonext.transit.mapspreview.WidgetFit;
class WidgetFitTest {
 public static void main(String[] args) {
  var f=WidgetFit.INSTANCE;
  var small=f.forSize(200,108,3,1);
  if(small.getCount()!=3 || small.getShowStop() || !small.getSmallText())throw new AssertionError(small);
  var tall=f.forSize(200,177,3,1);
  if(tall.getCount()!=3 || !tall.getShowStop() || !tall.getStackedTimes())throw new AssertionError(tall);
  var wide=f.forSize(320,177,3,1);
  if(wide.getCount()!=3 || !wide.getShowStop() || wide.getStackedTimes())throw new AssertionError(wide);
  var cramped=f.forSize(200,90,3,1.5f);
  if(cramped.getCount()>=3 || cramped.getCount()<1)throw new AssertionError(cramped);
  System.out.println("PASS: three rows fit compact, narrow tall stacks times, wide shows details, and larger text limits rows safely.");
 }
}