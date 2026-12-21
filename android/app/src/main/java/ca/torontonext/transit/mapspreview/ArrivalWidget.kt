package ca.torontonext.transit.mapspreview

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Build
import android.util.SizeF
import android.util.TypedValue
import android.graphics.Color
import java.util.concurrent.ConcurrentHashMap
import android.os.SystemClock
import android.util.Log
import android.text.SpannableString
import android.text.Spanned
import android.text.style.StyleSpan
import android.graphics.Typeface
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.URL
import java.util.Date
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.HttpsURLConnection

private const val MAX_BUSES = 3
private const val REFRESH = "ca.torontonext.transit.mapspreview.REFRESH_ARRIVALS"
private fun prefs(c: Context) = c.getSharedPreferences("arrival_widgets", Context.MODE_PRIVATE)
private fun widgets(c: Context) = AppWidgetManager.getInstance(c).getAppWidgetIds(ComponentName(c, ArrivalWidget::class.java))
private fun JSONObject.text(k: String) = optString(k).trim().take(100)
private fun JSONArray?.ids(cap: Int) = if (this == null) emptyList() else (0 until length().coerceAtMost(cap)).map { optString(it).take(64) }

internal enum class WidgetTheme(val label: String, val background: Int, val light: Boolean = false) {
    BLUE("Blue", R.drawable.arrival_widget_background),
    TEAL("Teal", R.drawable.widget_teal),
    VIOLET("Violet", R.drawable.widget_violet),
    GREEN("Green", R.drawable.widget_green),
    SLATE("Slate", R.drawable.widget_slate),
    LIGHT("Light", R.drawable.widget_light, true);

    val ink get() = if (light) Color.rgb(16,40,68) else Color.WHITE
    val supporting get() = if (light) Color.rgb(44,68,92) else Color.rgb(236,244,255)
}
internal object WidgetChoices {
    fun theme(c: Context, id: Int) = WidgetTheme.values().firstOrNull { it.name == prefs(c).getString("theme-$id", null) } ?: WidgetTheme.BLUE
    fun write(c: Context, json: String) {
        require(json.length <= 500_000)
        val array = JSONArray(json)
        require(array.length() <= 30)
        prefs(c).edit().putString("choices", json).apply()
        val ids = widgets(c)
        if (ids.isNotEmpty()) c.sendBroadcast(Intent(c, ArrivalWidget::class.java)
            .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
    }
    fun read(c: Context): List<JSONObject> {
        val a = JSONArray(prefs(c).getString("choices", "[]") ?: "[]")
        return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
    }
    fun selected(c: Context, id: Int): List<JSONObject> = runCatching {
        val raw = prefs(c).getString("choice-$id", null) ?: return emptyList()
        if (raw.startsWith("{")) listOf(JSONObject(raw))
        else JSONArray(raw).let { a -> (0 until a.length().coerceAtMost(MAX_BUSES)).mapNotNull { a.optJSONObject(it) } }
    }.getOrDefault(emptyList())

    fun key(value: JSONObject) = listOf("agency", "route", "stop", "direction", "destination").map { value.text(it) }
    fun set(c: Context, id: Int, values: List<JSONObject>, theme: WidgetTheme) {
        require(values.size in 1..MAX_BUSES && values.distinctBy(::key).size == values.size)
        val payload = JSONArray(values).toString()
        check(prefs(c).edit().putString("choice-$id", payload).putString("theme-$id", theme.name).commit())
    }
}

class ArrivalWidgetPicker : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val result = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
        setResult(RESULT_CANCELED, result)
        if (id !in widgets(this)) { finish(); return }
        val choices = runCatching { WidgetChoices.read(this).distinctBy(WidgetChoices::key) }.getOrDefault(emptyList())
        val dialog = AlertDialog.Builder(this)
        if (choices.isEmpty()) {
            dialog.setTitle("No saved buses").setMessage("Star a bus at your stop in Toronto Transport, then try again.")
                .setPositiveButton("OK") { _, _ -> finish() }.setOnCancelListener { finish() }.show()
            return
        }
        val old = WidgetChoices.selected(this, id).map(WidgetChoices::key).toSet()
        val checked = BooleanArray(choices.size) { WidgetChoices.key(choices[it]) in old }
        val labels = choices.map { choice ->
            val route = choice.text("name")
            SpannableString("$route  ·  ${choice.text("destination")}\n${choice.text("stopName")}").apply {
                setSpan(StyleSpan(Typeface.BOLD), 0, route.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
        }.toTypedArray<CharSequence>()
        var theme = WidgetChoices.theme(this, id)
        val picker = dialog.setTitle("Pick up to $MAX_BUSES buses")
            .setMultiChoiceItems(labels, checked) { d, which, on ->
                val pick = d as AlertDialog
                if (on && checked.indices.count { it != which && checked[it] } >= MAX_BUSES) {
                    checked[which] = false
                    pick.listView.setItemChecked(which, false)
                    android.widget.Toast.makeText(this, "Pick up to $MAX_BUSES buses", android.widget.Toast.LENGTH_SHORT).show()
                } else checked[which] = on
                pick.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = checked.any { it }
            }.setNeutralButton("Color", null).setPositiveButton("Save") { _, _ ->
                if (id in widgets(this)) runCatching {
                    val selection = choices.filterIndexed { i, _ -> checked[i] }
                    WidgetChoices.set(this, id, selection, theme)
                    ArrivalWidget.show(this, id, selection.map { ArrivalWidget.Row(it, emptyList()) })
                    sendBroadcast(Intent(this, ArrivalWidget::class.java).setAction(REFRESH).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
                    setResult(RESULT_OK, result)
                }
                finish()
            }.setNegativeButton("Cancel") { _, _ -> finish() }
            .setOnCancelListener { finish() }.show()
        picker.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = checked.any { it }
        val colorButton = picker.getButton(AlertDialog.BUTTON_NEUTRAL)
        colorButton.text = "Color: ${theme.label}"
        colorButton.setOnClickListener {
            val palette = WidgetTheme.values()
            AlertDialog.Builder(this).setTitle("Widget color")
                .setSingleChoiceItems(palette.map { it.label }.toTypedArray(), palette.indexOf(theme)) { colors, which ->
                    theme = palette[which]
                    colorButton.text = "Color: ${theme.label}"
                    colors.dismiss()
                }.setNegativeButton("Cancel", null).show()
        }
    }
}

class ArrivalWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, manager: AppWidgetManager, ids: IntArray) = refresh(c, ids)
    override fun onAppWidgetOptionsChanged(c: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        val choices = WidgetChoices.selected(c, id)
        val now = System.currentTimeMillis()/1000
        if (choices.isNotEmpty()) {
            val prior = cache[id]?.takeIf { now-it.first < 150 && it.second.map { r -> WidgetChoices.key(r.choice) } == choices.map(WidgetChoices::key) }
            val rows = prior?.second?.map { it.copy(times=it.times.filter { slot -> slot.at >= now }) }
            show(c, id, rows ?: choices.map { Row(it, emptyList()) })
        }
        refresh(c, intArrayOf(id))
    }
    override fun onDeleted(c: Context, ids: IntArray) {
        val edit = prefs(c).edit()
        ids.forEach { edit.remove("choice-$it").remove("theme-$it"); cache.remove(it) }
        edit.apply()
    }

    override fun onReceive(c: Context, intent: Intent) {
        if (intent.action == REFRESH) {
            val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, -1)
            if (id in widgets(c)) refresh(c, intArrayOf(id))
        } else super.onReceive(c, intent)
    }

    private fun refresh(context: Context, ids: IntArray) {
        val c = context.applicationContext
        val active = widgets(c).toSet()
        val catalog = runCatching { WidgetChoices.read(c).associateBy(WidgetChoices::key) }.getOrDefault(emptyMap())
        val selected = ids.distinct().filter { it in active }.mapNotNull { id ->
            WidgetChoices.selected(c, id).takeIf { it.isNotEmpty() }?.let { id to it }
        }
        if (selected.isEmpty() || !busy.compareAndSet(false, true)) return
        val async = goAsync()
        io.execute {
            try {
                val deadline = SystemClock.elapsedRealtime() + 7300
                val feeds = HashMap<String, ByteArray?>()
                for ((id, choices) in selected) {
                  val rows = choices.map { stored ->
                    val choice = catalog[WidgetChoices.key(stored)] ?: stored
                    val agency = choice.text("agency")
                    if (!feeds.containsKey(agency))
                        feeds[agency] = runCatching { download(agency, deadline) }.getOrNull()
                    val times = runCatching {
                        val raw = feeds[agency] ?: error("Feed unavailable")
                        val patterns = choice.optJSONArray("alternatives")
                        val options = (0 until (patterns?.length() ?: 0).coerceAtMost(60)).mapNotNull { n ->
                            patterns?.optJSONObject(n)?.let { ArrivalWidgetFeed.Pattern(it.text("direction"), it.optJSONArray("stops").ids(250)) }
                        }
                        val selection = ArrivalWidgetFeed.Selection(choice.text("route"), choice.text("stop"), choice.text("direction"), choice.optJSONArray("stops").ids(250), options)
                        ArrivalWidgetFeed.times(raw, selection, System.currentTimeMillis() / 1000)
                    }.getOrNull()
                    val now = System.currentTimeMillis() / 1000
                    val departures = choice.optJSONArray("departures")
                    val schedule = (0 until (departures?.length() ?: 0).coerceAtMost(650)).mapNotNull { i -> departures?.optLong(i) }
                    Row(choice, ArrivalWidgetFeed.slots(times.orEmpty(), schedule, now))
                  }
                  if (id in widgets(c) && WidgetChoices.selected(c, id).map { it.toString() } == choices.map { it.toString() })
                  {
                      cache[id] = System.currentTimeMillis()/1000 to rows
                      show(c, id, rows)
                  }
                }
            } catch (_: Exception) {
                Log.w("ArrivalWidget", "Unable to update widget")
            } finally { busy.set(false); async.finish() }
        }
    }

    internal data class Row(val choice: JSONObject, val times: List<ArrivalWidgetFeed.Slot>)
    companion object {
        private val cache = ConcurrentHashMap<Int, Pair<Long, List<Row>>>()
        private val busy = AtomicBoolean(false)
        private val io = Executors.newSingleThreadExecutor()
        private fun download(agency: String, deadline: Long): ByteArray {
            val url = when (agency) {
                "TTC" -> "https://bustime.ttc.ca/gtfsrt/trips"
                "YRT" -> "https://rtu.york.ca/gtfsrealtime/TripUpdates"
                else -> error("Unknown agency")
            }
            val wait = (deadline-SystemClock.elapsedRealtime()).coerceAtMost(2800).toInt()
            require(wait > 0)
            val connection = URL(url).openConnection() as HttpsURLConnection
            try {
                connection.connectTimeout = wait
                connection.readTimeout = wait
                connection.instanceFollowRedirects = false
                connection.setRequestProperty("Accept", "application/octet-stream")
                check(connection.responseCode == 200)
                return connection.inputStream.use { input ->
                    val out = ByteArrayOutputStream()
                    val data = ByteArray(8192)
                    while (true) {
                        check(SystemClock.elapsedRealtime() < deadline)
                        val n = input.read(data)
                        if (n < 0) break
                        check(out.size() + n <= 4 * 1024 * 1024)
                        out.write(data, 0, n)
                    }
                    out.toByteArray()
                }
            } finally { connection.disconnect() }
        }

        internal fun show(c: Context, id: Int, rows: List<Row>) {
            val manager = AppWidgetManager.getInstance(c)
            val options = manager.getAppWidgetOptions(id)
            if (rows.isEmpty()) return
            if (Build.VERSION.SDK_INT >= 31) {
                @Suppress("DEPRECATION")
                val sizes = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES).orEmpty()
                    .filter { it.width in 120f..2000f && it.height in 50f..2000f }.distinct().take(8)
                if (sizes.isNotEmpty()) {
                    manager.updateAppWidget(id, RemoteViews(sizes.associateWith { render(c, id, rows, it.width, it.height) }))
                    return
                }
            }
            val w = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 252).toFloat()
            val h = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 160).toFloat()
            manager.updateAppWidget(id, render(c, id, rows, w, h))
        }

        private fun render(c: Context, id: Int, rows: List<Row>, w: Float, h: Float): RemoteViews {
            val fit = WidgetFit.forSize(w, h, rows.size, c.resources.configuration.fontScale)
            val theme = WidgetChoices.theme(c, id)
            val time = java.text.SimpleDateFormat("HH:mm", java.util.Locale.CANADA).apply { timeZone = TimeZone.getTimeZone("America/Toronto") }
            val v = RemoteViews(c.packageName, R.layout.arrival_widget)
            v.setInt(R.id.widget_card, "setBackgroundResource", theme.background)
            v.setTextColor(R.id.widget_updated, theme.supporting)
            v.setTextColor(R.id.widget_edit, theme.ink)
            v.setTextColor(R.id.widget_refresh, theme.ink)
            val sizeHint = fit.count < rows.size
            val status = when {
                sizeHint -> "Resize to see all"
                rows.any { row -> row.times.any { it.scheduled } } -> "S = scheduled"
                rows.any { it.times.isNotEmpty() } -> "Updated " + time.format(Date())
                else -> "Bus arrivals"
            }
            v.setTextViewText(R.id.widget_updated, status)
            v.removeAllViews(R.id.widget_rows)
            rows.take(fit.count).forEach { row ->
                val view = RemoteViews(c.packageName, if (fit.stackedTimes) R.layout.arrival_widget_row_stack else R.layout.arrival_widget_row)
                view.setTextColor(R.id.widget_route, theme.ink)
                view.setTextColor(R.id.widget_stop, theme.supporting)
                view.setTextColor(R.id.widget_times, theme.ink)
                view.setTextColor(R.id.widget_more, theme.supporting)
                if (fit.smallText) {
                    view.setTextViewTextSize(R.id.widget_route, TypedValue.COMPLEX_UNIT_SP, 12f)
                    view.setTextViewTextSize(R.id.widget_times, TypedValue.COMPLEX_UNIT_SP, 13f)
                    view.setTextViewTextSize(R.id.widget_more, TypedValue.COMPLEX_UNIT_SP, 12f)
                }
                val keys = row.times.map { time.format(Date(it.at*1000)) + if (it.scheduled) " S" else "" }
                val label = row.choice.text("name") + "  ·  " + row.choice.text("destination")
                view.setTextViewText(R.id.widget_route, label)
                view.setTextViewText(R.id.widget_stop, row.choice.text("stopName"))
                view.setViewVisibility(R.id.widget_stop, if (fit.showStop) View.VISIBLE else View.GONE)
                view.setTextViewText(R.id.widget_times, keys.getOrNull(0) ?: "—")
                view.setTextViewText(R.id.widget_more, keys.getOrNull(1) ?: "—")
                view.setContentDescription(R.id.widget_route, "$label at ${row.choice.text("stopName")}")
                view.setContentDescription(R.id.widget_times, keys.getOrNull(0) ?: "No first arrival")
                view.setContentDescription(R.id.widget_more, keys.getOrNull(1) ?: "No second arrival")
                v.addView(R.id.widget_rows, view)
            }
            val refresh = Intent(c, ArrivalWidget::class.java).setAction(REFRESH).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            val tap = PendingIntent.getBroadcast(c, id, refresh, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val picker = Intent(c, ArrivalWidgetPicker::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            val edit = PendingIntent.getActivity(c, id, picker, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            v.setOnClickPendingIntent(R.id.widget_refresh, tap)
            v.setOnClickPendingIntent(R.id.widget_edit, edit)
            return v
        }
    }
}
