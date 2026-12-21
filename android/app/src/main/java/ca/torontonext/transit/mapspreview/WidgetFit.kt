package ca.torontonext.transit.mapspreview

internal object WidgetFit {
    data class Layout(val count: Int, val showStop: Boolean, val stackedTimes: Boolean, val smallText: Boolean)
    fun forSize(width: Float, height: Float, rows: Int, fontScale: Float): Layout {
        val reading = fontScale.coerceAtLeast(1f)
        // Whole rows only: header, container padding and one readable line per bus.
        val usable = (height-40f).coerceAtLeast(0f)
        val count = (usable / (19f * reading)).toInt().coerceIn(1,rows.coerceAtLeast(1))
        val detail = usable / count >= 40f * reading
        // In a narrow, tall widget put both arrivals in one column.
        return Layout(minOf(rows,count), detail && width >= 176, detail && width < 235 * reading, width < 235 * reading || !detail)
    }
}
